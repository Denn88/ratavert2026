require("dotenv").config();

const REQUIRED_ENV = ["JWT_SECRET", "DEVICE_KEY", "DATABASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
const missingEnv = REQUIRED_ENV.filter((k) => !process.env[k]);
if (missingEnv.length) {
  console.error(`Missing environment variables: ${missingEnv.join(", ")}. Copy .env.example to .env and fill it in.`);
  process.exit(1);
}

const path = require("path");
const http = require("http");
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const uuid = () => require("crypto").randomUUID();
const { WebSocketServer } = require("ws");
const { createClient } = require("@supabase/supabase-js");
const db = require("./db");
const mailer = require("./mailer");
const crypto = require("crypto");

const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET;
const DEVICE_KEY = process.env.DEVICE_KEY;
const TRIGGER_COOLDOWN_MS = (Number(process.env.TRIGGER_COOLDOWN_SECONDS) || 10) * 1000;
const OFFLINE_AFTER_MS = (Number(process.env.DEVICE_OFFLINE_AFTER_SECONDS) || 20) * 1000;
const PHOTO_BUCKET = process.env.SUPABASE_BUCKET || "photos";

process.on("unhandledRejection", (reason) => console.error("[unhandledRejection]", reason));

// Photos live in a private Supabase Storage bucket. Only this server (using the
// secret key) can read or write it.
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const photoBucket = () => supabase.storage.from(PHOTO_BUCKET);

// ── small helpers ───────────────────────────────────────────────────────────
// Any date-like value -> millisecond-precision ISO string, or null if it is not a real date.
function toIso(value) {
  if (value === undefined || value === null || value === "") return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
function toNumberOrNull(value) {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function parseLimit(value, fallback, max) {
  const n = Math.floor(Number(value));
  return Math.min(Number.isFinite(n) && n > 0 ? n : fallback, max);
}
// All of the account's data and photo captures are deleted with it; its device is unassigned.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const app = express();
app.set("trust proxy", 1); // required behind Render's reverse proxy for correct req.protocol/req.ip
const corsOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((s) => s.trim().replace(/\/+$/, ""))
  .filter(Boolean);
app.use(cors({ origin: corsOrigins.length === 0 || corsOrigins.includes("*") ? true : corsOrigins }));
app.use(express.json({ limit: "2mb" }));

// Photos are held in memory just long enough to hand them to Supabase Storage.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

// ── auth middleware ─────────────────────────────────────────────────────────
const requireUser = wrap(async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Missing token" });
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
  const acc = await db.one(
    "SELECT username, role, active, email, email_verified, must_change_password, password_changed_at FROM accounts WHERE username = $1",
    [payload.username]
  );
  if (!acc || !acc.active) return res.status(401).json({ error: "Account not found or deactivated" });
  // A password change or reset signs out every session that was issued before it.
  if (acc.password_changed_at && (payload.pv || 0) < new Date(acc.password_changed_at).getTime()) {
    return res.status(401).json({ error: "Your password was changed. Please sign in again." });
  }
  req.user = { username: acc.username, role: acc.role, email: acc.email, mustChangePassword: !!acc.must_change_password };
  // Accounts holding an administrator-issued temporary password can do nothing
  // except change it (and sign out) until they choose their own password.
  if (acc.must_change_password && !MUST_CHANGE_ALLOWED.has(req.path)) {
    return res.status(403).json({ error: "You must change your temporary password first.", code: "MUST_CHANGE_PASSWORD" });
  }
  next();
});
const MUST_CHANGE_ALLOWED = new Set(["/api/me", "/api/auth/change-password", "/api/me/password", "/api/auth/logout"]);
function requireAdmin(req, res, next) {
  if (req.user.role !== "admin") return res.status(403).json({ error: "Admin access required" });
  next();
}
// Each Pi identifies itself with X-Device-Id (defaults to device 1, so the
// existing Pi keeps working unchanged) and X-Device-Key (the shared key, or the
// device's own device_key).
const requireDevice = wrap(async (req, res, next) => {
  const key = req.headers["x-device-key"];
  const id = parseInt(req.headers["x-device-id"], 10) || 1;
  const d = await db.one("SELECT id, device_key FROM device WHERE id = $1", [id]);
  if (!d) return res.status(401).json({ error: "Unknown device" });
  if (!key || (key !== DEVICE_KEY && key !== d.device_key)) return res.status(401).json({ error: "Invalid device key" });
  req.deviceId = d.id;
  next();
});

// Which device a logged-in user may see. Admin: a chosen device, or null = all.
// User: only the device whose owner is their username (0 = none, sees nothing).
async function userDeviceId(user, requested) {
  if (user.role === "admin") return Number(requested) || null;
  const d = await db.one("SELECT id FROM device WHERE owner = $1 ORDER BY id LIMIT 1", [user.username]);
  return d ? d.id : 0;
}

// ── WebSocket hub ────────────────────────────────────────────────────────────
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws/events" });
// deviceId (optional) limits the event to admins and to that device's owner.
function broadcast(type, payload, deviceId) {
  const msg = JSON.stringify({ type, payload });
  wss.clients.forEach((client) => {
    if (client.readyState !== 1) return;
    if (deviceId != null && client.role !== "admin" && client.deviceId !== deviceId) return;
    client.send(msg);
  });
}
// Sends an event only to the open sessions of one account.
function pushToUser(username, type, payload) {
  const msg = JSON.stringify({ type, payload });
  wss.clients.forEach((client) => {
    if (client.readyState === 1 && client.username === username) client.send(msg);
  });
}
wss.on("connection", async (ws, req) => {
  const url = new URL(req.url, "http://localhost");
  const token = url.searchParams.get("token");
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    ws.close(4001, "unauthorized");
    return;
  }
  ws.role = payload.role;
  ws.username = payload.username;
  try {
    ws.deviceId = await userDeviceId({ username: payload.username, role: payload.role });
  } catch {
    ws.deviceId = 0;
  }
  ws.isAlive = true;
  ws.on("pong", () => (ws.isAlive = true));
});
setInterval(() => {
  wss.clients.forEach((ws) => {
    if (!ws.isAlive) return ws.terminate();
    ws.isAlive = false;
    ws.ping();
  });
}, 15000);

// ── Notifications (stored, delivered live over the WebSocket) ───────────────
function notificationRow(n) {
  return { id: Number(n.id), type: n.type, title: n.title, message: n.message, link: n.link, isRead: !!n.is_read, createdAt: n.created_at };
}
// recipients: array of usernames (duplicates and empty values are ignored).
async function notify(recipients, { type, title, message = "", link = null }) {
  const list = [...new Set((recipients || []).filter(Boolean))];
  for (const r of list) {
    try {
      const row = await db.one(
        `INSERT INTO notifications (recipient, type, title, message, link) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [r, type, title, message, link]
      );
      pushToUser(r, "notification", notificationRow(row));
    } catch (err) {
      console.error("[notify]", err.message);
    }
  }
}
async function adminUsernames() {
  return (await db.many("SELECT username FROM accounts WHERE role = 'admin' AND active = true")).map((r) => r.username);
}
async function deviceOwner(deviceId) {
  const d = await db.one("SELECT owner FROM device WHERE id = $1", [deviceId]);
  return d ? d.owner : null;
}

// ── Activity logs / audit trail (append-only table) ────────────────────────
// Never throws: a logging failure must not break the action being logged.
async function logActivity({ username, role, action, module, description = "", status = "success", ip = null }) {
  try {
    const row = await db.one(
      `INSERT INTO activity_logs (username, role, action, module, description, status, ip_address)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [username || "unknown", role || "guest", action, module, description, status, ip]
    );
    broadcastToAdmins("activity_log", activityRow(row));
    return row;
  } catch (err) {
    console.error("[activity-log]", err.message);
    return null;
  }
}
// Shortcut for actions done by the signed-in user of a request.
const logReq = (req, fields) => logActivity({ username: req.user?.username, role: req.user?.role, ip: req.ip, ...fields });
function activityRow(r) {
  return {
    id: Number(r.id), username: r.username, role: r.role, action: r.action, module: r.module,
    description: r.description, status: r.status, ipAddress: r.ip_address, createdAt: r.created_at,
  };
}
function broadcastToAdmins(type, payload) {
  const msg = JSON.stringify({ type, payload });
  wss.clients.forEach((client) => {
    if (client.readyState === 1 && client.role === "admin") client.send(msg);
  });
}

async function deviceStatusPayload(deviceId = 1) {
  const d = (await db.one("SELECT * FROM device WHERE id = $1", [deviceId])) || {};
  return {
    deviceId: d.id,
    name: d.name || null,
    online: !!d.online,
    ip: d.ip,
    owner: d.owner,
    armed: {
      lights: !!d.armed_lights,
      audio: !!d.armed_audio,
      pepper: !!d.armed_pepper,
      last: !!d.armed_last,
      vibrate: !!d.armed_vibrate,
    },
    last_seen: d.last_seen,
  };
}
async function settingsPayload(deviceId = 1) {
  const s = (await db.one("SELECT * FROM settings WHERE id = 1")) || {};
  const d = (await db.one("SELECT detecting FROM device WHERE id = $1", [deviceId])) || {};
  return { detecting: d.detecting == null ? !!s.detecting : !!d.detecting, detectionInterval: s.detection_interval };
}

const APP_TZ = process.env.APP_TIMEZONE || "Asia/Manila";
const TRIGGER_LABEL = { lights: "Lights", audio: "Ultrasonic", pepper: "Diffuser", last: "Horn", vibrate: "Vibrate" };
function fmtT(iso) {
  return new Date(iso).toLocaleTimeString("en-US", { timeZone: APP_TZ, hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true });
}
function fmtD(iso) {
  return new Date(iso).toLocaleDateString("en-GB", { timeZone: APP_TZ, day: "2-digit", month: "short" });
}
function photoUrlFor(photoPath) {
  if (!photoPath) return null;
  return `/api/photos/${path.basename(photoPath, ".jpg")}`;
}

// Shape a detection row into the "rat detected" log entry the dashboard expects.
// Manual (browser-webcam) test captures share this table but are tagged with
// source='manual' — they never count as a rat detection, just a photo-pipeline test.
function detectionToLogEntry(d) {
  const isManual = d.source === "manual";
  return {
    id: `det-${d.id}`,
    ts: d.timestamp,
    tsStr: fmtT(d.timestamp),
    dateStr: fmtD(d.timestamp),
    type: isManual ? "capture" : null,
    user: isManual ? d.captured_by || "unknown" : "auto-detect",
    status: "ok",
    detail: isManual ? "Manual test capture" : "Rat confirmed",
    isRat: !isManual,
    isLast: false,
    photoId: photoUrlFor(d.photo_path),
    confidence: d.confidence,
  };
}
// Trigger rows are always read with this query so each one carries the photo
// of the detection that caused it (det_photo_path) without a second lookup.
const TRIGGER_SELECT = `SELECT t.*, d.photo_path AS det_photo_path
  FROM trigger_events t LEFT JOIN detections d ON d.id = t.detection_id`;

function triggerToLogEntry(t) {
  const when = t.fired_at || t.created_at;
  return {
    id: `trg-${t.id}`,
    ts: when,
    tsStr: fmtT(when),
    dateStr: fmtD(when),
    type: t.type,
    user: t.requested_by || (t.source === "auto" ? "auto-detect" : "unknown"),
    status: t.status === "ok" ? "ok" : t.status === "fail" ? "fail" : "pending",
    detail: t.detail || (t.source === "auto" ? "Auto-response: rat detected" : "Manual test"),
    isRat: false,
    isLast: !!t.is_last,
    photoId: photoUrlFor(t.det_photo_path),
    confidence: t.confidence,
  };
}

// Builds and stores one point-in-time weekly snapshot into the weekly_reports
// table, covering the 7 days up to "now". This is what backs the admin's
// Device Reports (Weekly tab) — a frozen record, not a live query, so past
// weeks stay stable even as new detections/triggers keep coming in.
async function generateWeeklyReport(deviceId = 1) {
  const now = new Date();
  const sinceIso = new Date(now.getTime() - 7 * 24 * 3600 * 1000).toISOString();
  const nowIso = now.toISOString();

  const device = (await db.one("SELECT * FROM device WHERE id = $1", [deviceId])) || {};
  const detRows = await db.many(
    `SELECT * FROM detections WHERE "timestamp" >= $1 AND source != 'manual' AND device_id = $2 ORDER BY "timestamp" DESC`,
    [sinceIso, deviceId]
  );
  const trgRows = await db.many(`${TRIGGER_SELECT} WHERE t.created_at >= $1 AND t.device_id = $2 ORDER BY t.created_at DESC`, [sinceIso, deviceId]);

  const entries = [...detRows.map(detectionToLogEntry), ...trgRows.map(triggerToLogEntry)].sort(
    (a, b) => new Date(b.ts) - new Date(a.ts)
  );

  const detections_total = detRows.length;
  const detections_escalated = detRows.filter((d) => d.escalated).length;

  const deterrence = {};
  trgRows.forEach((t) => {
    if (!deterrence[t.type]) deterrence[t.type] = { ok: 0, fail: 0 };
    if (t.status === "ok") deterrence[t.type].ok += 1;
    else if (t.status === "fail") deterrence[t.type].fail += 1;
  });

  const id = uuid();
  await db.query(
    `INSERT INTO weekly_reports
       (id, device_owner, device_ip, period_since, period_until, generated_at,
        detections_total, detections_escalated, deterrence_json, entries_json, device_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11)`,
    [
      id,
      device.owner || null,
      device.ip || null,
      sinceIso,
      nowIso,
      nowIso,
      detections_total,
      detections_escalated,
      JSON.stringify(deterrence),
      JSON.stringify(entries),
      deviceId,
    ]
  );
  return id;
}

// ══════════════════════════════════════ AUTH ══════════════════════════════════
const VERIFY_CODE_MINUTES = Number(process.env.VERIFY_CODE_MINUTES) || 15;
const RESET_CODE_MINUTES = Number(process.env.RESET_CODE_MINUTES) || 15;
const TEMP_PASSWORD_HOURS = Number(process.env.TEMP_PASSWORD_HOURS) || 72;
const CODE_MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;

const normEmail = (e) => String(e || "").trim().toLowerCase();
function passwordProblem(pw) {
  const p = String(pw || "");
  if (p.length < 8) return "Password must be at least 8 characters.";
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return "Password must contain both letters and numbers.";
  return null;
}
function signToken(acc) {
  // pv = password version; tokens from before the latest password change are rejected.
  const pv = acc.password_changed_at ? new Date(acc.password_changed_at).getTime() : 0;
  return jwt.sign({ username: acc.username, role: acc.role, pv }, JWT_SECRET, { expiresIn: "12h" });
}
function publicUser(acc) {
  return { username: acc.username, role: acc.role, email: acc.email || null, mustChangePassword: !!acc.must_change_password };
}
// Readable temporary password: no look-alike characters, always letters + digits.
function generateTempPassword() {
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz";
  const digits = "23456789";
  const all = letters + digits;
  let out = letters[crypto.randomInt(letters.length)] + digits[crypto.randomInt(digits.length)];
  while (out.length < 10) out += all[crypto.randomInt(all.length)];
  return out.split("").sort(() => crypto.randomInt(3) - 1).join("");
}
const hashCode = (code) => crypto.createHash("sha256").update(`${JWT_SECRET}:${code}`).digest("hex");

// Creates a fresh 6-digit code; every older unused code for the same purpose stops working.
async function issueCode(username, purpose, minutes) {
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
  await db.query("UPDATE email_tokens SET used_at = now() WHERE username = $1 AND purpose = $2 AND used_at IS NULL", [username, purpose]);
  await db.query("INSERT INTO email_tokens (username, purpose, code_hash, expires_at) VALUES ($1,$2,$3,$4)", [
    username,
    purpose,
    hashCode(code),
    new Date(Date.now() + minutes * 60000).toISOString(),
  ]);
  return code;
}
// Checks a code; a correct code is consumed so it can never be used again.
async function consumeCode(username, purpose, code) {
  const t = await db.one(
    "SELECT * FROM email_tokens WHERE username = $1 AND purpose = $2 AND used_at IS NULL ORDER BY created_at DESC LIMIT 1",
    [username, purpose]
  );
  if (!t) return "No active code. Request a new one.";
  if (new Date(t.expires_at) < new Date()) return "This code has expired. Request a new one.";
  if (t.attempts >= CODE_MAX_ATTEMPTS) return "Too many wrong attempts. Request a new code.";
  if (hashCode(String(code || "").trim()) !== t.code_hash) {
    await db.query("UPDATE email_tokens SET attempts = attempts + 1 WHERE id = $1", [t.id]);
    return "The code is incorrect.";
  }
  const r = await db.query("UPDATE email_tokens SET used_at = now() WHERE id = $1 AND used_at IS NULL", [t.id]);
  if (r.rowCount !== 1) return "This code was already used.";
  return null;
}
async function recentlySent(username, purpose) {
  const t = await db.one("SELECT created_at FROM email_tokens WHERE username = $1 AND purpose = $2 ORDER BY created_at DESC LIMIT 1", [username, purpose]);
  return t && Date.now() - new Date(t.created_at).getTime() < RESEND_COOLDOWN_MS;
}
async function sendVerification(acc) {
  const code = await issueCode(acc.username, "verify", VERIFY_CODE_MINUTES);
  await mailer.send("verifyEmail", acc.email, { username: acc.username, code, minutes: VERIFY_CODE_MINUTES });
}

app.post(
  "/api/auth/login",
  wrap(async (req, res) => {
    const { username, password } = req.body || {};
    if (!username || !password) return res.status(400).json({ error: "Username and password required" });
    const id = String(username).trim().toLowerCase();
    // Sign in with either the username or the account's email address.
    const acc = await db.one("SELECT * FROM accounts WHERE username = $1 OR lower(email) = $1 LIMIT 1", [id]);
    const fail = (status, error, extra = {}) => {
      logActivity({ username: acc ? acc.username : id, role: acc ? acc.role : "guest", action: "Login", module: "Authentication", description: error, status: "failed", ip: req.ip });
      return res.status(status).json({ error, ...extra });
    };
    if (!acc) return fail(401, "Invalid credentials");
    if (!acc.active) return fail(403, "This account has been deactivated. Contact an administrator.");
    if (!(await bcrypt.compare(String(password), acc.password_hash))) return fail(401, "Invalid credentials");
    if (!acc.email_verified) {
      return fail(403, "Your email address is not verified yet. Enter the code we sent to your email.", { code: "EMAIL_NOT_VERIFIED", email: acc.email });
    }
    if (acc.must_change_password && acc.temp_password_expires_at && new Date(acc.temp_password_expires_at) < new Date()) {
      return fail(403, "Your temporary password has expired. Use Forgot password, or ask the administrator to send a new one.");
    }
    await db.query("UPDATE accounts SET last_login_at = now() WHERE username = $1", [acc.username]);
    logActivity({ username: acc.username, role: acc.role, action: "Login", module: "Authentication", description: "Signed in", ip: req.ip });
    res.json({ token: signToken(acc), user: publicUser(acc) });
  })
);

app.post("/api/auth/logout", requireUser, (req, res) => {
  logReq(req, { action: "Logout", module: "Authentication", description: "Signed out" });
  res.json({ ok: true });
});

app.get("/api/me", requireUser, (req, res) =>
  res.json({ user: { username: req.user.username, role: req.user.role, email: req.user.email || null, mustChangePassword: req.user.mustChangePassword } })
);

// ── Self-registration with email verification ───────────────────────────────
app.post(
  "/api/auth/register",
  wrap(async (req, res) => {
    // Devices are linked by an administrator only (Admin Panel → Link device), so a
    // leaked device code can never be used to claim someone else's unit.
    const { username, email, password } = req.body || {};
    const u = String(username || "").trim().toLowerCase();
    const e = normEmail(email);
    if (!USERNAME_RE.test(u)) return res.status(400).json({ error: "Username must be 3–32 characters: letters, numbers, dot, dash or underscore." });
    if (!EMAIL_RE.test(e)) return res.status(400).json({ error: "Enter a valid email address." });
    const pwErr = passwordProblem(password);
    if (pwErr) return res.status(400).json({ error: pwErr });
    if (await db.one("SELECT 1 FROM accounts WHERE username = $1", [u])) return res.status(409).json({ error: "That username is already taken." });
    if (await db.one("SELECT 1 FROM accounts WHERE lower(email) = $1", [e])) return res.status(409).json({ error: "That email address is already registered." });

    let stale = [];
    await db.tx(async (client) => {
      stale = await purgeAccountData(client, u);
    });
    removePhotos(stale).catch(() => {});
    const acc = await db.one(
      `INSERT INTO accounts (username, password_hash, role, active, created_at, email, email_verified)
       VALUES ($1,$2,'user',true,now(),$3,false) ON CONFLICT DO NOTHING RETURNING *`,
      [u, await bcrypt.hash(String(password), 10), e]
    );
    if (!acc) return res.status(409).json({ error: "That username or email is already registered." });

    let emailSent = true;
    try {
      await sendVerification(acc);
    } catch (err) {
      emailSent = false;
      console.error("[mail]", err.message);
    }
    logActivity({ username: u, role: "user", action: "Register", module: "Accounts", description: `Registered with ${e}`, ip: req.ip });
    notify(await adminUsernames(), { type: "account", title: "New user registered", message: `${u} (${e}) created an account and is verifying their email. Link their device from the Admin Panel.`, link: "admin" });
    broadcast("accounts_changed", {});
    res.status(201).json({ ok: true, email: e, emailSent });
  })
);

app.post(
  "/api/auth/verify-email",
  wrap(async (req, res) => {
    const e = normEmail(req.body && req.body.email);
    const acc = await db.one("SELECT * FROM accounts WHERE lower(email) = $1", [e]);
    if (!acc) return res.status(400).json({ error: "The code is incorrect." });
    if (acc.email_verified) return res.status(400).json({ error: "This email is already verified. You can sign in." });
    const problem = await consumeCode(acc.username, "verify", req.body && req.body.code);
    if (problem) {
      logActivity({ username: acc.username, role: acc.role, action: "Verify email", module: "Authentication", description: problem, status: "failed", ip: req.ip });
      return res.status(400).json({ error: problem });
    }
    await db.query("UPDATE accounts SET email_verified = true, last_login_at = now() WHERE username = $1", [acc.username]);
    logActivity({ username: acc.username, role: acc.role, action: "Verify email", module: "Authentication", description: `Verified ${e}`, ip: req.ip });
    notify([acc.username], { type: "account", title: "Welcome to RatAvert", message: "Your email is verified and your account is active.", link: "dashboard" });
    notify(await adminUsernames(), { type: "account", title: "User verified", message: `${acc.username} verified their email address.`, link: "admin" });
    broadcast("accounts_changed", {});
    res.json({ token: signToken(acc), user: publicUser({ ...acc, email_verified: true }) });
  })
);

app.post(
  "/api/auth/resend-verification",
  wrap(async (req, res) => {
    const e = normEmail(req.body && req.body.email);
    const acc = await db.one("SELECT * FROM accounts WHERE lower(email) = $1 AND email_verified = false", [e]);
    if (acc) {
      if (await recentlySent(acc.username, "verify")) return res.status(429).json({ error: "Please wait a minute before requesting another code." });
      try {
        await sendVerification(acc);
      } catch (err) {
        console.error("[mail]", err.message);
        return res.status(502).json({ error: "The email could not be sent. Try again in a few minutes." });
      }
      logActivity({ username: acc.username, role: acc.role, action: "Resend verification", module: "Authentication", description: `New code sent to ${e}`, ip: req.ip });
    }
    res.json({ ok: true });
  })
);

// ── Forgot / reset password ─────────────────────────────────────────────────
app.post(
  "/api/auth/forgot-password",
  wrap(async (req, res) => {
    const e = normEmail(req.body && req.body.email);
    if (!EMAIL_RE.test(e)) return res.status(400).json({ error: "Enter a valid email address." });
    const acc = await db.one("SELECT * FROM accounts WHERE lower(email) = $1 AND active = true", [e]);
    // Same answer whether or not the email exists, so accounts cannot be discovered.
    if (acc) {
      if (await recentlySent(acc.username, "reset")) return res.status(429).json({ error: "Please wait a minute before requesting another code." });
      const code = await issueCode(acc.username, "reset", RESET_CODE_MINUTES);
      try {
        await mailer.send("resetPassword", acc.email, { username: acc.username, code, minutes: RESET_CODE_MINUTES });
      } catch (err) {
        console.error("[mail]", err.message);
        return res.status(502).json({ error: "The email could not be sent. Try again in a few minutes." });
      }
      logActivity({ username: acc.username, role: acc.role, action: "Forgot password", module: "Authentication", description: `Reset code sent to ${e}`, ip: req.ip });
    } else {
      logActivity({ username: e, role: "guest", action: "Forgot password", module: "Authentication", description: "Reset requested for an unknown email", status: "failed", ip: req.ip });
    }
    res.json({ ok: true, message: "If that email belongs to an account, a reset code has been sent." });
  })
);

app.post(
  "/api/auth/reset-password",
  wrap(async (req, res) => {
    const { email, code, newPassword } = req.body || {};
    const e = normEmail(email);
    const pwErr = passwordProblem(newPassword);
    if (pwErr) return res.status(400).json({ error: pwErr });
    const acc = await db.one("SELECT * FROM accounts WHERE lower(email) = $1 AND active = true", [e]);
    if (!acc) return res.status(400).json({ error: "The code is incorrect." });
    const problem = await consumeCode(acc.username, "reset", code);
    if (problem) {
      logActivity({ username: acc.username, role: acc.role, action: "Reset password", module: "Authentication", description: problem, status: "failed", ip: req.ip });
      return res.status(400).json({ error: problem });
    }
    // A reset also completes any pending temporary-password change and proves the email works.
    await db.query(
      `UPDATE accounts SET password_hash = $1, must_change_password = false, temp_password_expires_at = NULL,
              email_verified = true, password_changed_at = now() WHERE username = $2`,
      [await bcrypt.hash(String(newPassword), 10), acc.username]
    );
    logActivity({ username: acc.username, role: acc.role, action: "Reset password", module: "Authentication", description: "Password reset with an emailed code", ip: req.ip });
    notify([acc.username], { type: "security", title: "Password reset", message: "Your password was reset using an emailed code.", link: "settings" });
    mailer.send("passwordChanged", acc.email, { username: acc.username }).catch((err) => console.error("[mail]", err.message));
    res.json({ ok: true });
  })
);

const changePassword = wrap(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) return res.status(400).json({ error: "Current and new password are required" });
  const pwErr = passwordProblem(newPassword);
  if (pwErr) return res.status(400).json({ error: pwErr });
  if (String(currentPassword) === String(newPassword)) return res.status(400).json({ error: "The new password must be different from the current one." });
  const acc = await db.one("SELECT * FROM accounts WHERE username = $1", [req.user.username]);
  if (!acc || !(await bcrypt.compare(String(currentPassword), acc.password_hash))) {
    logReq(req, { action: "Change password", module: "Account Settings", description: "Current password was incorrect", status: "failed" });
    return res.status(401).json({ error: "Current password is incorrect" });
  }
  const wasTemp = !!acc.must_change_password;
  const fresh = await db.one(
    `UPDATE accounts SET password_hash = $1, must_change_password = false, temp_password_expires_at = NULL,
            password_changed_at = now() WHERE username = $2 RETURNING *`,
    [await bcrypt.hash(String(newPassword), 10), req.user.username]
  );
  // Older sessions are now invalid, so hand this one a fresh token.
  logReq(req, { action: "Change password", module: "Account Settings", description: wasTemp ? "Replaced the temporary password at first sign-in" : "Changed password" });
  notify([acc.username], { type: "security", title: "Password changed", message: wasTemp ? "Your temporary password was replaced. Your account is fully active." : "Your account password was changed.", link: "settings" });
  if (acc.email) mailer.send("passwordChanged", acc.email, { username: acc.username }).catch((err) => console.error("[mail]", err.message));
  res.json({ ok: true, token: signToken(fresh), user: publicUser(fresh) });
});
// The dashboard may call either path; both do the same thing.
app.post("/api/auth/change-password", requireUser, changePassword);
app.post("/api/me/password", requireUser, changePassword);

// ── Device pairing code ──────────────────────────────────────────────────────
// The Pi script holds a secret pairing code and sends it with its heartbeat. Only a
// keyed hash of it is stored (device.pair_hash); the key is the server secret plus a
// random salt kept in app_meta. Creating an account with the same code links the Pi.
let _tagKey = null;
async function tagKey() {
  if (_tagKey) return _tagKey;
  let row = await db.one("SELECT value FROM app_meta WHERE key = 'cfg_7'");
  if (!row) {
    await db.query("INSERT INTO app_meta (key, value) VALUES ('cfg_7', $1) ON CONFLICT (key) DO NOTHING", [
      require("crypto").randomBytes(16).toString("hex"),
    ]);
    row = await db.one("SELECT value FROM app_meta WHERE key = 'cfg_7'");
  }
  _tagKey = JWT_SECRET + row.value;
  return _tagKey;
}
async function pairTag(code) {
  const clean = String(code).toUpperCase().replace(/\s+/g, "");
  return "p_" + require("crypto").createHmac("sha256", await tagKey()).update(clean).digest("hex").slice(0, 40);
}

// Removes every record that belongs to an account: its manual captures, trigger
// events, commands, reports, and everything on the device(s) it owns. Returns the
// photo file names so the caller can delete them from storage after the commit.
async function purgeAccountData(client, u, extraDevs = []) {
  const owned = (await client.query("SELECT id FROM device WHERE owner = $1", [u])).rows.map((r) => r.id);
  const devs = [...new Set([...owned, ...extraDevs])];
  const dets = (
    await client.query("SELECT id, photo_path FROM detections WHERE captured_by = $1 OR device_id = ANY($2::int[])", [u, devs])
  ).rows;
  const detIds = dets.map((d) => d.id);
  const evIds = (
    await client.query(
      "SELECT id FROM trigger_events WHERE requested_by = $1 OR device_id = ANY($2::int[]) OR detection_id = ANY($3::text[])",
      [u, devs, detIds]
    )
  ).rows.map((r) => r.id);
  await client.query("DELETE FROM commands WHERE trigger_event_id = ANY($1::text[]) OR device_id = ANY($2::int[])", [evIds, devs]);
  await client.query("DELETE FROM trigger_events WHERE id = ANY($1::text[])", [evIds]);
  await client.query("DELETE FROM detections WHERE id = ANY($1::text[])", [detIds]);
  await client.query("DELETE FROM weekly_reports WHERE device_owner = $1 OR device_id = ANY($2::int[])", [u, devs]);
  await client.query("UPDATE device SET owner = NULL WHERE owner = $1", [u]);
  return dets.map((d) => d.photo_path).filter(Boolean);
}

// Best effort: a failed storage delete must not undo a finished account delete.
async function removePhotos(names) {
  for (let i = 0; i < names.length; i += 100) {
    const { error } = await photoBucket().remove(names.slice(i, i + 100));
    if (error) console.warn("[storage] could not remove photos:", error.message);
  }
}

// ══════════════════════════════════════ ACCOUNTS (admin) ═════════════════════
app.get(
  "/api/accounts",
  requireUser,
  requireAdmin,
  wrap(async (req, res) => {
    const rows = await db.many(
      `SELECT a.username, a.role, a.active, a.created_at, a.email, a.email_verified, a.must_change_password,
              a.temp_password_expires_at, a.last_login_at,
              d.id AS device_id, d.name AS device_name, d.ip AS device_ip, d.online AS device_online, d.last_seen AS device_last_seen,
              (SELECT MAX(t.created_at) FROM trigger_events t
                                WHERE t.requested_by = a.username
                  AND t.created_at >= a.created_at) AS last_activity
         FROM accounts a
         LEFT JOIN LATERAL (SELECT * FROM device WHERE owner = a.username ORDER BY id LIMIT 1) d ON true
        ORDER BY a.created_at ASC, a.username ASC`
    );
    res.json(
      rows.map((a) => ({
        username: a.username,
        role: a.role,
        active: !!a.active,
        createdAt: a.created_at,
        email: a.email || null,
        emailVerified: !!a.email_verified,
        mustChangePassword: !!a.must_change_password,
        tempPasswordExpiresAt: a.temp_password_expires_at || null,
        lastLoginAt: a.last_login_at || null,
        lastActivity: a.last_activity || a.last_login_at || null,
        device: a.device_id
          ? { id: a.device_id, name: a.device_name || null, ip: a.device_ip || null, online: !!a.device_online, lastSeen: a.device_last_seen || null }
          : null,
      }))
    );
  })
);

// Gives an account a new temporary password, emails it, and forces a change at next sign-in.
async function issueTempPassword(username, email, createdBy) {
  const tempPassword = generateTempPassword();
  await db.query(
    `UPDATE accounts SET password_hash = $1, must_change_password = true, temp_password_expires_at = $2,
            password_changed_at = now() WHERE username = $3`,
    [await bcrypt.hash(tempPassword, 10), new Date(Date.now() + TEMP_PASSWORD_HOURS * 3600000).toISOString(), username]
  );
  try {
    await mailer.send("tempPassword", email, { username, tempPassword, hours: TEMP_PASSWORD_HOURS, createdBy });
    return { emailSent: true };
  } catch (err) {
    console.error("[mail]", err.message);
    // Email failed: hand the password to the admin once so the account is still usable.
    return { emailSent: false, tempPassword };
  }
}

app.post(
  "/api/accounts",
  requireUser,
  requireAdmin,
  wrap(async (req, res) => {
    const { username, email, role, deviceCode } = req.body || {};
    const u = String(username || "").trim().toLowerCase();
    const e = normEmail(email);
    if (!USERNAME_RE.test(u)) return res.status(400).json({ error: "Username must be 3–32 characters: letters, numbers, dot, dash or underscore." });
    if (!EMAIL_RE.test(e)) return res.status(400).json({ error: "A valid email address is required; the temporary password is sent there." });
    const r = role === "admin" ? "admin" : "user";
    if (await db.one("SELECT 1 FROM accounts WHERE username = $1", [u])) return res.status(409).json({ error: "That username already exists" });
    if (await db.one("SELECT 1 FROM accounts WHERE lower(email) = $1", [e])) return res.status(409).json({ error: "That email address is already used by another account" });
    // Optional device code: links the Pi that holds this code to the new account.
    let pairDev = null;
    if (r === "user" && deviceCode && String(deviceCode).trim()) {
      pairDev = await db.one("SELECT id, owner FROM device WHERE pair_hash = $1", [await pairTag(deviceCode)]);
      if (!pairDev) return res.status(404).json({ error: "Device code not recognised. Check the code and make sure the Pi is running." });
      if (pairDev.owner) return res.status(409).json({ error: `That device is already linked to "${pairDev.owner}". Unlink it there first.` });
    }
    // A brand-new account must start empty: clear any records left under this name
    // (and anything the Pi collected while it had no owner).
    let stale = [];
    await db.tx(async (client) => {
      stale = await purgeAccountData(client, u, pairDev ? [pairDev.id] : []);
    });
    removePhotos(stale).catch(() => {});
    // The real password is set by issueTempPassword right after; this random hash is never usable.
    const inserted = await db.one(
      `INSERT INTO accounts (username, password_hash, role, active, created_at, email, email_verified, must_change_password)
       VALUES ($1,$2,$3,true,now(),$4,true,true) ON CONFLICT DO NOTHING RETURNING username`,
      [u, await bcrypt.hash(crypto.randomBytes(24).toString("hex"), 10), r, e]
    );
    if (!inserted) return res.status(409).json({ error: "That username already exists" });
    if (pairDev) await db.query("UPDATE device SET owner = $1, last_owner = $1 WHERE id = $2 AND owner IS NULL", [u, pairDev.id]);
    const sent = await issueTempPassword(u, e, req.user.username);
    logReq(req, {
      action: "Create account",
      module: "Accounts",
      description: `Created ${r} account "${u}" (${e})${pairDev ? ", device linked" : ""}; temporary password ${sent.emailSent ? "emailed" : "NOT emailed (shown to admin)"}`,
      status: sent.emailSent ? "success" : "warning",
    });
    notify((await adminUsernames()).filter((a) => a !== req.user.username), { type: "account", title: "Account created", message: `${req.user.username} created the ${r} account "${u}".`, link: "admin" });
    broadcast("accounts_changed", {});
    res.status(201).json({ username: u, role: r, active: true, email: e, deviceLinked: !!pairDev, ...sent });
  })
);

// Removes everything a device recorded (used before handing it to a different account).
async function purgeDeviceData(client, devId) {
  const dets = (await client.query("SELECT id, photo_path FROM detections WHERE device_id = $1", [devId])).rows;
  await client.query("DELETE FROM commands WHERE device_id = $1", [devId]);
  await client.query("DELETE FROM trigger_events WHERE device_id = $1 OR detection_id = ANY($2::text[])", [devId, dets.map((d) => d.id)]);
  await client.query("DELETE FROM detections WHERE device_id = $1", [devId]);
  await client.query("DELETE FROM weekly_reports WHERE device_id = $1", [devId]);
  return dets.map((d) => d.photo_path).filter(Boolean);
}

// Devices that are not linked to any account, for the Admin Panel's Link device window.
app.get(
  "/api/admin/devices/unlinked",
  requireUser,
  requireAdmin,
  wrap(async (req, res) => {
    const rows = await db.many("SELECT id, name, ip, online, last_seen, last_owner FROM device WHERE owner IS NULL ORDER BY online DESC, id");
    res.json(rows.map((d) => ({ id: d.id, name: d.name || `Device ${d.id}`, ip: d.ip || null, online: !!d.online, lastSeen: d.last_seen || null, lastOwner: d.last_owner || null })));
  })
);

// Admin links a device to a user account, by picking it from the list or by its device code.
app.post(
  "/api/accounts/:username/link-device",
  requireUser,
  requireAdmin,
  wrap(async (req, res) => {
    const u = req.params.username.toLowerCase();
    const acc = await db.one("SELECT username, role FROM accounts WHERE username = $1", [u]);
    if (!acc) return res.status(404).json({ error: "Account not found" });
    if (acc.role !== "user") return res.status(400).json({ error: "Only User accounts can have a device." });
    if (await db.one("SELECT 1 FROM device WHERE owner = $1", [u])) return res.status(409).json({ error: "This account already has a device. Unlink it first." });
    const { deviceId, deviceCode } = req.body || {};
    let dev = null;
    if (deviceCode && String(deviceCode).trim()) {
      dev = await db.one("SELECT id, owner, last_owner FROM device WHERE pair_hash = $1", [await pairTag(deviceCode)]);
      if (!dev) return res.status(404).json({ error: "Device code not recognised. Check the code and make sure the Pi is running." });
    } else if (deviceId != null) {
      dev = await db.one("SELECT id, owner, last_owner FROM device WHERE id = $1", [Number(deviceId)]);
      if (!dev) return res.status(404).json({ error: "Device not found." });
    } else {
      return res.status(400).json({ error: "Choose a device or enter its device code." });
    }
    if (dev.owner) return res.status(409).json({ error: `That device is already linked to "${dev.owner}". Unlink it there first.` });
    // A device handed to a different account starts empty; relinking to the same account keeps its history.
    let photos = [];
    await db.tx(async (client) => {
      if (dev.last_owner !== u) photos = await purgeDeviceData(client, dev.id);
      await client.query("UPDATE device SET owner = $1, last_owner = $1 WHERE id = $2 AND owner IS NULL", [u, dev.id]);
    });
    removePhotos(photos).catch(() => {});
    logReq(req, { action: "Link device", module: "Device", description: `Linked device ${dev.id} to "${u}"` });
    notify([u], { type: "device", title: "Device linked", message: "Your RatAvert unit is now linked to your account. Detections will appear on your dashboard.", link: "dashboard" });
    broadcast("status", await deviceStatusPayload(dev.id), dev.id);
    broadcast("accounts_changed", {});
    res.json({ ok: true, deviceId: dev.id });
  })
);

// Admin unlinks a user's device. The account's past detections are kept.
app.post(
  "/api/accounts/:username/unlink-device",
  requireUser,
  requireAdmin,
  wrap(async (req, res) => {
    const u = req.params.username.toLowerCase();
    const dev = await db.one("UPDATE device SET owner = NULL, last_owner = owner WHERE owner = $1 RETURNING id", [u]);
    if (!dev) return res.status(404).json({ error: "This account has no linked device." });
    logReq(req, { action: "Unlink device", module: "Device", description: `Unlinked device ${dev.id} from "${u}"` });
    notify([u], { type: "device", title: "Device unlinked", message: "An administrator unlinked your RatAvert unit. Contact your administrator for help.", link: "dashboard" });
    broadcast("status", await deviceStatusPayload(dev.id), dev.id);
    broadcast("accounts_changed", {});
    res.json({ ok: true });
  })
);

app.post(
  "/api/accounts/:username/temp-password",
  requireUser,
  requireAdmin,
  wrap(async (req, res) => {
    const u = req.params.username.toLowerCase();
    const acc = await db.one("SELECT username, email FROM accounts WHERE username = $1", [u]);
    if (!acc) return res.status(404).json({ error: "Account not found" });
    if (u === req.user.username) return res.status(400).json({ error: "Use Settings to change your own password" });
    if (!acc.email) return res.status(400).json({ error: "Add an email address to this account first" });
    const sent = await issueTempPassword(u, acc.email, req.user.username);
    logReq(req, { action: "Reset to temporary password", module: "Accounts", description: `Issued a new temporary password to "${u}"`, status: sent.emailSent ? "success" : "warning" });
    notify([u], { type: "security", title: "New temporary password", message: "An administrator issued you a new temporary password. Check your email.", link: "settings" });
    broadcast("accounts_changed", {});
    res.json({ ok: true, ...sent });
  })
);

app.patch(
  "/api/accounts/:username",
  requireUser,
  requireAdmin,
  wrap(async (req, res) => {
    const u = req.params.username.toLowerCase();
    const acc = await db.one("SELECT username, role, active, email FROM accounts WHERE username = $1", [u]);
    if (!acc) return res.status(404).json({ error: "Account not found" });
    const { role, active, email } = req.body || {};
    if (u === req.user.username && (role || typeof active === "boolean")) return res.status(400).json({ error: "You can't change your own role or status" });
    const sets = [];
    const vals = [];
    const changes = [];
    if (role && role !== acc.role) {
      vals.push(role === "admin" ? "admin" : "user");
      sets.push(`role = $${vals.length}`);
      changes.push(`role ${acc.role} → ${vals[vals.length - 1]}`);
    }
    if (typeof active === "boolean" && active !== acc.active) {
      vals.push(active);
      sets.push(`active = $${vals.length}`);
      changes.push(active ? "reactivated" : "deactivated");
    }
    if (email !== undefined) {
      const e = normEmail(email);
      if (!EMAIL_RE.test(e)) return res.status(400).json({ error: "Enter a valid email address." });
      if (await db.one("SELECT 1 FROM accounts WHERE lower(email) = $1 AND username != $2", [e, u])) {
        return res.status(409).json({ error: "That email address is already used by another account" });
      }
      vals.push(e);
      sets.push(`email = $${vals.length}`);
      changes.push(`email ${acc.email || "(none)"} → ${e}`);
    }
    if (sets.length) {
      vals.push(u);
      await db.query(`UPDATE accounts SET ${sets.join(", ")} WHERE username = $${vals.length}`, vals);
      logReq(req, { action: "Update account", module: "Accounts", description: `"${u}": ${changes.join(", ")}` });
      if (u !== req.user.username) {
        notify([u], { type: "account", title: "Account updated", message: `An administrator changed your account: ${changes.join(", ")}.`, link: "settings" });
      }
    }
    broadcast("accounts_changed", {});
    res.json({ ok: true });
  })
);

// Admin deletes an account. Requires the admin's own password as confirmation.
// The account's device (if any) is unassigned and its data is removed.
// Activity log entries are kept: the audit trail is append-only.
app.delete(
  "/api/accounts/:username",
  requireUser,
  requireAdmin,
  wrap(async (req, res) => {
    const u = req.params.username.toLowerCase();
    const { password } = req.body || {};
    if (!password) return res.status(400).json({ error: "Your admin password is required" });
    const me = await db.one("SELECT password_hash FROM accounts WHERE username = $1", [req.user.username]);
    if (!me || !(await bcrypt.compare(String(password), me.password_hash))) {
      logReq(req, { action: "Delete account", module: "Accounts", description: `Wrong admin password while deleting "${u}"`, status: "failed" });
      return res.status(401).json({ error: "Admin password is incorrect" });
    }
    if (u === req.user.username) return res.status(400).json({ error: "You can't delete your own account" });
    const acc = await db.one("SELECT username FROM accounts WHERE username = $1", [u]);
    if (!acc) return res.status(404).json({ error: "Account not found" });
    let photos = [];
    await db.tx(async (client) => {
      photos = await purgeAccountData(client, u);
      await client.query("DELETE FROM notifications WHERE recipient = $1", [u]);
      await client.query("DELETE FROM email_tokens WHERE username = $1", [u]);
      await client.query("DELETE FROM accounts WHERE username = $1", [u]);
    });
    await removePhotos(photos);
    logReq(req, { action: "Delete account", module: "Accounts", description: `Deleted account "${u}" and its data` });
    broadcast("accounts_changed", {});
    res.json({ ok: true });
  })
);

// ══════════════════════════════════════ STATUS / SETTINGS ═══════════════════
app.get(
  "/api/status",
  requireUser,
  wrap(async (req, res) => {
    const id = await userDeviceId(req.user, req.query.device);
    // A user whose account has no device must not see anyone else's Pi.
    if (id === 0) {
      return res.json({ deviceId: null, linked: false, online: false, ip: null, owner: null, last_seen: null, armed: { lights: false, audio: false, pepper: false, last: false, vibrate: false } });
    }
    res.json(await deviceStatusPayload(id || 1));
  })
);

app.get(
  "/api/settings",
  requireUser,
  wrap(async (req, res) => {
    const id = await userDeviceId(req.user, req.query.device);
    if (id === 0) return res.json({ ...(await settingsPayload(1)), detecting: false });
    res.json(await settingsPayload(id || 1));
  })
);

app.post(
  "/api/settings",
  requireUser,
  wrap(async (req, res) => {
        const { detecting, detectionInterval, armed } = req.body || {};
    const devId = (await userDeviceId(req.user, req.body && req.body.device)) || (req.user.role === "admin" ? 1 : 0);
    if (!devId) return res.status(403).json({ error: "No device is assigned to your account" });
    if (typeof detecting === "boolean") await db.query("UPDATE device SET detecting = $1 WHERE id = $2", [detecting, devId]);
    if (Number.isFinite(detectionInterval)) {
      await db.query("UPDATE settings SET detection_interval = $1 WHERE id = 1", [Math.round(detectionInterval)]);
    }
    if (armed && typeof armed === "object") {
      const flag = (v) => (v === undefined ? null : !!v);
      await db.query(
        `UPDATE device SET
           armed_lights = COALESCE($1::boolean, armed_lights),
           armed_audio  = COALESCE($2::boolean, armed_audio),
           armed_pepper = COALESCE($3::boolean, armed_pepper),
           armed_last   = COALESCE($4::boolean, armed_last),
           armed_vibrate = COALESCE($5::boolean, armed_vibrate)
         WHERE id = $6`,
        [flag(armed.lights), flag(armed.audio), flag(armed.pepper), flag(armed.last), flag(armed.vibrate), devId]
      );
    }
    const status = await deviceStatusPayload(devId);
    const settings = await settingsPayload(devId);
    const changed = [];
    if (typeof detecting === "boolean") changed.push(`detection ${detecting ? "ON" : "OFF"}`);
    if (Number.isFinite(detectionInterval)) changed.push(`interval ${Math.round(detectionInterval)}s`);
    if (armed && typeof armed === "object") {
      Object.entries(armed).forEach(([k, v]) => changed.push(`${TRIGGER_LABEL[k] || k} ${v ? "armed" : "disarmed"}`));
    }
    if (changed.length) logReq(req, { action: "Update settings", module: "Settings", description: `Device ${devId}: ${changed.join(", ")}` });
    if (armed && typeof armed === "object") broadcast("status", status, devId);
    broadcast("settings", settings, devId);
    res.json({ settings, status });
  })
);

// ══════════════════════════════════════ DEVICE PAIRING ═══════════════════════
app.post(
  "/api/device/connect",
  requireUser,
  requireAdmin,
  wrap(async (req, res) => {
    const { ip } = req.body || {};
    if (!ip) return res.status(400).json({ error: "IP address required" });
    const d = (await db.one("SELECT owner FROM device WHERE id = 1")) || {};
    if (d.owner && d.owner !== req.user.username) {
      return res.status(409).json({ error: `Device is linked to "${d.owner}". Ask them to disconnect it first.` });
    }
    await db.query("UPDATE device SET ip = $1, owner = $2 WHERE id = 1", [String(ip), req.user.username]);
    logReq(req, { action: "Connect device", module: "Device", description: `Linked device 1 at ${ip}` });
    const status = await deviceStatusPayload();
    broadcast("status", status);
    res.json(status);
  })
);

app.post(
  "/api/device/disconnect",
  requireUser,
  requireAdmin,
  wrap(async (req, res) => {
    const d = (await db.one("SELECT owner FROM device WHERE id = 1")) || {};
    if (d.owner && d.owner !== req.user.username) return res.status(403).json({ error: "Only the linking admin can disconnect this device" });
    await db.query("UPDATE device SET ip = NULL, owner = NULL, online = false WHERE id = 1");
    logReq(req, { action: "Disconnect device", module: "Device", description: "Unlinked device 1" });
    const status = await deviceStatusPayload();
    broadcast("status", status);
    res.json(status);
  })
);

app.get("/api/device/install-command", requireUser, requireAdmin, (req, res) => {
  // The device key is only ever shown to admins, once, for pasting into the Pi installer.
  res.json({ command: `curl -sSL https://ratavert.io/install | bash -s -- --device-key ${DEVICE_KEY} --backend ${req.protocol}://${req.get("host")}` });
});

// ══════════════════════════════════════ TRIGGERS (dashboard → Pi) ════════════
const lastFired = new Map(); // `${user}:${type}` -> timestamp

app.post(
  "/api/trigger",
  requireUser,
  wrap(async (req, res) => {
    const { type, duration } = req.body || {};
    const ARMED_COL = { lights: "armed_lights", audio: "armed_audio", pepper: "armed_pepper", last: "armed_last", vibrate: "armed_vibrate" };
    if (!ARMED_COL[type]) return res.status(400).json({ error: "Invalid trigger type" });
    const devId = (await userDeviceId(req.user, req.body && req.body.device)) || (req.user.role === "admin" ? 1 : 0);
    if (!devId) return res.status(403).json({ error: "No device is assigned to your account" });
    const armedRow = await db.one(`SELECT ${ARMED_COL[type]} AS armed FROM device WHERE id = $1`, [devId]);
    if (!armedRow || !armedRow.armed) {
      logReq(req, { action: "Fire deterrent", module: "Triggers", description: `${TRIGGER_LABEL[type]} is disarmed`, status: "failed" });
      return res.status(409).json({ error: "That deterrent is disarmed. Arm it first." });
    }
    const key = `${req.user.username}:${type}`;
    const last = lastFired.get(key) || 0;
    if (Date.now() - last < TRIGGER_COOLDOWN_MS) {
      return res.status(429).json({ error: `Cooldown active — wait ${Math.ceil((TRIGGER_COOLDOWN_MS - (Date.now() - last)) / 1000)}s before firing "${type}" again` });
    }
    lastFired.set(key, Date.now());

    const eventId = uuid();
    const cmdId = uuid();
    const now = new Date().toISOString();
    const dur = Number.isFinite(Number(duration)) && Number(duration) ? Number(duration) : 2;
    try {
      await db.tx(async (client) => {
        await client.query(
          `INSERT INTO trigger_events (id, type, status, source, is_rat, is_last, detail, requested_by, confidence, created_at, device_id)
           VALUES ($1,$2,'pending','manual',false,$3,'Manual test',$4,NULL,$5,$6)`,
          [eventId, type, type === "last", req.user.username, now, devId]
        );
        await client.query(
          `INSERT INTO commands (id, type, duration, status, trigger_event_id, created_at, device_id)
           VALUES ($1,$2,$3,'pending',$4,$5,$6)`,
          [cmdId, type, dur, eventId, now, devId]
        );
      });
    } catch (err) {
      lastFired.delete(key); // a failed attempt should not use up the cooldown
      throw err;
    }

    broadcast("trigger_requested", { id: eventId, type, status: "pending", user: req.user.username, ts: now }, devId);
    logReq(req, { action: "Fire deterrent", module: "Triggers", description: `Manual test of ${TRIGGER_LABEL[type]} on device ${devId}`, status: "pending" });
    res.status(202).json({ id: eventId, status: "pending" });
  })
);

// ══════════════════════════════════════ LOGS / DETECTIONS / PHOTOS ═══════════
app.get(
  "/api/logs",
  requireUser,
  wrap(async (req, res) => {
          const limit = parseLimit(req.query.limit, 100, 500);
    const since = toIso(req.query.since);
    const devId = await userDeviceId(req.user, req.query.device);

    const [detRows, trgRows] = await Promise.all([
      db.many(
        `SELECT * FROM detections
          WHERE ($1::timestamptz IS NULL OR "timestamp" > $1::timestamptz)
            AND ($3::int IS NULL OR device_id = $3::int)
          ORDER BY "timestamp" DESC LIMIT $2`,
        [since, limit, devId]
      ),
      db.many(
        `${TRIGGER_SELECT}
          WHERE ($1::timestamptz IS NULL OR t.created_at > $1::timestamptz)
            AND ($3::int IS NULL OR t.device_id = $3::int)
          ORDER BY t.created_at DESC LIMIT $2`,
        [since, limit, devId]
      ),
    ]);

    const merged = [...detRows.map(detectionToLogEntry), ...trgRows.map(triggerToLogEntry)]
      .sort((a, b) => new Date(b.ts) - new Date(a.ts))
      .slice(0, limit);

    res.json(merged);
  })
);

app.get(
  "/api/detections",
  requireUser,
  wrap(async (req, res) => {
    const limit = parseLimit(req.query.limit, 60, 200);
    const since = toIso(req.query.since);
        const devId = await userDeviceId(req.user, req.query.device);
    const rows = await db.many(
      `SELECT * FROM detections
        WHERE ($1::timestamptz IS NULL OR "timestamp" > $1::timestamptz)
          AND ($3::int IS NULL OR device_id = $3::int)
        ORDER BY "timestamp" DESC LIMIT $2`,
      [since, limit, devId]
    );
    res.json(
      rows.map((d) => {
        const isManual = d.source === "manual";
        return {
          id: d.id,
          ts: d.timestamp,
          tsStr: fmtT(d.timestamp),
          dateStr: fmtD(d.timestamp),
          confidence: d.confidence,
          url: photoUrlFor(d.photo_path),
          actionsFired: Array.isArray(d.actions_fired) ? d.actions_fired : [],
          escalated: !!d.escalated,
          type: isManual ? "capture" : d.escalated ? "last" : "pepper",
          isRat: !isManual,
          capturedBy: isManual ? d.captured_by : null,
        };
      })
    );
  })
);

app.get(
  "/api/analytics/hourly",
  requireUser,
  wrap(async (req, res) => {
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const devId = await userDeviceId(req.user, req.query.device);
    const rows = await db.many(
      "SELECT type, created_at FROM trigger_events WHERE created_at > $1 AND status != 'fail' AND ($2::int IS NULL OR device_id = $2::int)",
      [since, devId]
    );
        const nowHour = Math.floor(Date.now() / 3600000);
    const buckets = Array.from({ length: 24 }, (_, i) => {
      const k = nowHour - (23 - i);
      const label = new Date(k * 3600000).toLocaleTimeString("en-US", { timeZone: APP_TZ, hour: "numeric", hour12: true });
      return { label, lights: 0, audio: 0, pepper: 0, last: 0, vibrate: 0, _k: k };
    });
    rows.forEach((r) => {
      const k = Math.floor(new Date(r.created_at).getTime() / 3600000);
      const b = buckets.find((x) => x._k === k);
      if (b && b[r.type] !== undefined) b[r.type]++;
    });
    res.json(buckets.map(({ _k, ...b }) => b));
  })
);

// Admin-only, aggregate-only report — per FR-6x this summarizes device
// connectivity and deterrence trends across the week. Deliberately does NOT
// expose individual detection photos or a per-event log; that's the
// registered user's own view (Activity/Analytics), not the admin's.
// (Kept for backward compatibility — the Device Reports page below uses the
// stored weekly_reports snapshots instead of this live aggregate.)
app.get(
  "/api/admin/weekly-report",
  requireUser,
  requireAdmin,
  wrap(async (req, res) => {
    const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
    const until = new Date().toISOString();

    const device = (await db.one("SELECT * FROM device WHERE id = 1")) || {};
    const detectionStats = await db.one(
      `SELECT COUNT(*)::int AS total, (COUNT(*) FILTER (WHERE escalated))::int AS escalated
         FROM detections WHERE created_at >= $1 AND source != 'manual'`,
      [since]
    );
    const triggerRows = await db.many(
      "SELECT type, status, COUNT(*)::int AS c FROM trigger_events WHERE created_at >= $1 GROUP BY type, status",
      [since]
    );
    const deterrence = {};
    for (const r of triggerRows) {
      if (!deterrence[r.type]) deterrence[r.type] = { ok: 0, fail: 0 };
      if (r.status === "ok") deterrence[r.type].ok += r.c;
      else if (r.status === "fail") deterrence[r.type].fail += r.c;
    }

    res.json({
      generated_at: until,
      period: { since, until },
      device: { online: !!device.online, ip: device.ip || null, owner: device.owner || null, last_seen: device.last_seen || null },
      detections: { total: detectionStats.total, escalated: detectionStats.escalated },
      deterrence,
    });
  })
);

// ══════════════════════════════════════ DEVICE REPORTS (stored snapshots) ═══
// Backs the admin "Device Reports" page (Weekly tab). Reads/writes the
// weekly_reports table.
app.get(
  "/api/admin/weekly-reports",
  requireUser,
  requireAdmin,
  wrap(async (req, res) => {
    const rows = await db.many(
      `SELECT id, device_owner, device_ip, period_since, period_until, generated_at, detections_total, detections_escalated
         FROM weekly_reports ORDER BY generated_at DESC`
    );
    res.json(rows);
  })
);

app.get(
  "/api/admin/weekly-reports/:id",
  requireUser,
  requireAdmin,
  wrap(async (req, res) => {
    const row = await db.one("SELECT * FROM weekly_reports WHERE id = $1", [req.params.id]);
    if (!row) return res.status(404).json({ error: "Report not found" });
    // deterrence_json and entries_json are sent as JSON *text*, exactly as the
    // original API did, so the dashboard keeps working unchanged.
    res.json({
      ...row,
      deterrence_json: JSON.stringify(row.deterrence_json ?? {}),
      entries_json: JSON.stringify(row.entries_json ?? []),
      entries: Array.isArray(row.entries_json) ? row.entries_json : [],
    });
  })
);

app.post(
  "/api/admin/weekly-reports/generate",
  requireUser,
  requireAdmin,
  wrap(async (req, res) => {
    const devs = await db.many("SELECT id FROM device ORDER BY id");
    let id = null;
    for (const d of devs) id = await generateWeeklyReport(d.id);
    logReq(req, { action: "Generate report", module: "Device Reports", description: `Generated weekly report snapshot for ${devs.length} device(s)` });
    res.status(201).json({ id });
  })
);

const PHOTO_ID_RE = /^[A-Za-z0-9-]{1,64}$/;
app.get(
  "/api/photos/:id",
  wrap(async (req, res) => {
    const id = req.params.id;
    if (!PHOTO_ID_RE.test(id)) return res.status(404).json({ error: "Photo not found" });
    const { data, error } = await photoBucket().download(`${id}.jpg`);
    if (error || !data) {
      const notFound =
        !error || error.status === 404 || String(error.statusCode) === "404" || /not.?found/i.test(error.message || "");
      if (notFound) return res.status(404).json({ error: "Photo not found" });
      console.error("[storage] download failed:", error.message);
      return res.status(502).json({ error: "Photo storage unavailable" });
    }
    const buf = Buffer.from(await data.arrayBuffer());
    res.set({ "Content-Type": "image/jpeg", "Content-Length": String(buf.length), "Cache-Control": "public, max-age=86400" });
    res.send(buf);
  })
);

// ══════════════════════════════════════ PI → BACKEND ══════════════════════════
app.post(
  "/api/pi/heartbeat",
  requireDevice,
  wrap(async (req, res) => {
    const { online, ip, armed, last_seen, pair_code } = req.body || {};
    const flag = (v) => (v === undefined ? null : !!v);
    const before = await db.one("SELECT online, owner FROM device WHERE id = $1", [req.deviceId]);
    await db.query(
      `UPDATE device SET
         online       = $1,
         ip           = COALESCE($2, ip),
         armed_lights = COALESCE($3::boolean, armed_lights),
         armed_audio  = COALESCE($4::boolean, armed_audio),
         armed_pepper = COALESCE($5::boolean, armed_pepper),
         armed_last   = COALESCE($6::boolean, armed_last),
         last_seen    = $7,
         pair_hash    = COALESCE($9, pair_hash)
       WHERE id = $8`,
      [
        online !== false,
        ip ? String(ip) : null,
        flag(armed?.lights),
        flag(armed?.audio),
        flag(armed?.pepper),
        flag(armed?.last),
            toIso(last_seen) || new Date().toISOString(),
        req.deviceId,
        pair_code ? await pairTag(pair_code) : null,
      ]
    );
    const status = await deviceStatusPayload(req.deviceId);
    broadcast("status", status, req.deviceId);
    if (before && !before.online && online !== false) {
      logActivity({ username: `device-${req.deviceId}`, role: "device", action: "Device online", module: "Device", description: `Heartbeat received${ip ? ` from ${ip}` : ""}`, ip: req.ip });
      notify([before.owner, ...(await adminUsernames())], { type: "device", title: "Device back online", message: `${before.owner ? `${before.owner}'s RatAvert device` : `Device ${req.deviceId}`} is online and reporting.`, link: "dashboard" });
    }
    // The Pi reads these back so it only fires deterrents that are armed.
    const settings = await settingsPayload(req.deviceId);
    res.json({ ok: true, armed: status.armed, detecting: settings.detecting });
  })
);

app.post(
  "/api/pi/photos",
  requireDevice,
  upload.single("photo"),
  wrap(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: "No photo uploaded (field name must be 'photo')" });
    const id = uuid();
    const { error } = await photoBucket().upload(`${id}.jpg`, req.file.buffer, { contentType: "image/jpeg", upsert: false });
    if (error) {
      console.error("[storage] upload failed:", error.message);
      return res.status(502).json({ error: "Photo storage failed" });
    }
    res.status(201).json({ photo_id: id, photo_url: `/api/photos/${id}` });
  })
);

const INSERT_AUTO_TRIGGER = `
  INSERT INTO trigger_events
    (id, type, status, source, is_rat, is_last, detail, requested_by, detection_id, confidence, fired_at, created_at, device_id)
  VALUES ($1,$2,'ok','auto',false,$3,$4,'auto-detect',$5,$6,$7,$8,$9)`;

app.post(
  "/api/pi/detections",
  requireDevice,
  wrap(async (req, res) => {
    const { timestamp, confidence, photo_url, actions_fired, escalated_to_last_resort } = req.body || {};
    if (!timestamp) return res.status(400).json({ error: "timestamp is required" });
    const tsIso = toIso(timestamp);
    if (!tsIso) return res.status(400).json({ error: "timestamp is not a valid date" });

    const actions = Array.isArray(actions_fired) ? actions_fired.map(String) : [];
    const conf = toNumberOrNull(confidence);
    const escalated = !!escalated_to_last_resort;
    const id = uuid();
    const now = new Date().toISOString();
    const photoPath = photo_url ? `${path.basename(String(photo_url))}.jpg` : null;

    await db.tx(async (client) => {
      await client.query(
        `INSERT INTO detections (id, "timestamp", confidence, photo_path, actions_fired, escalated, created_at, device_id)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8)`,
        [id, tsIso, conf, photoPath, JSON.stringify(actions), escalated, now, req.deviceId]
      );
      for (const type of actions) {
        await client.query(INSERT_AUTO_TRIGGER, [uuid(), type, type === "last", "Auto-response: rat detected", id, conf, tsIso, now, req.deviceId]);
      }
      if (escalated && !actions.includes("last")) {
        await client.query(INSERT_AUTO_TRIGGER, [uuid(), "last", true, "Horn — escalating", id, conf, tsIso, now, req.deviceId]);
      }
    });

    const detRow = await db.one("SELECT * FROM detections WHERE id = $1", [id]);
    broadcast("detection", detectionToLogEntry(detRow), req.deviceId);
    const pct = conf != null ? `${Math.round(conf * 100)}%` : "n/a";
    const fired = actions.map((a) => TRIGGER_LABEL[a] || a).join(", ") || "none";
    logActivity({ username: `device-${req.deviceId}`, role: "device", action: "Rat detected", module: "Detection", description: `Confidence ${pct}; deterrents fired: ${fired}${escalated ? "; escalated to Horn" : ""}`, ip: req.ip });
    const owner = await deviceOwner(req.deviceId);
    notify([owner, ...(await adminUsernames())], {
      type: "detection",
      title: "Rat detected",
      message: `${owner ? `${owner}'s device` : `Device ${req.deviceId}`} · confidence ${pct} · deterrents: ${fired}`,
      link: detRow.photo_path ? `photo:${photoUrlFor(detRow.photo_path)}` : "activity",
    });
    const trgRows = await db.many(`${TRIGGER_SELECT} WHERE t.detection_id = $1 ORDER BY t.created_at`, [id]);
    for (const t of trgRows) broadcast("trigger_ack", triggerToLogEntry(t), req.deviceId);
    res.status(201).json({ id });
  })
);

app.post(
  "/api/pi/ack",
  requireDevice,
  wrap(async (req, res) => {
    const { type, status, fired_at, command_id } = req.body || {};
        let row = command_id ? await db.one("SELECT * FROM commands WHERE id = $1 AND device_id = $2", [String(command_id), req.deviceId]) : null;
    if (!row) {
      row = await db.one("SELECT * FROM commands WHERE type = $1 AND status != 'done' AND device_id = $2 ORDER BY created_at DESC LIMIT 1", [
        type === undefined || type === null ? null : String(type),
        req.deviceId,
      ]);
    }
    if (!row) return res.status(404).json({ error: "No matching pending command" });

    const firedIso = toIso(fired_at) || new Date().toISOString();
    await db.tx(async (client) => {
      await client.query("UPDATE commands SET status = 'done' WHERE id = $1", [row.id]);
      if (row.trigger_event_id) {
        await client.query("UPDATE trigger_events SET status = $1, fired_at = $2 WHERE id = $3", [
          status === "ok" ? "ok" : "fail",
          firedIso,
          row.trigger_event_id,
        ]);
      }
    });

    if (row.trigger_event_id) {
      const t = await db.one(`${TRIGGER_SELECT} WHERE t.id = $1`, [row.trigger_event_id]);
      if (t) {
        broadcast("trigger_ack", triggerToLogEntry(t), req.deviceId);
        const ok = status === "ok";
        logActivity({
          username: `device-${req.deviceId}`, role: "device", action: "Deterrent result", module: "Triggers",
          description: `${TRIGGER_LABEL[t.type] || t.type} requested by ${t.requested_by || "auto-detect"} ${ok ? "fired successfully" : "FAILED"}`,
          status: ok ? "success" : "failed", ip: req.ip,
        });
        notify([t.requested_by && t.requested_by !== "auto-detect" ? t.requested_by : await deviceOwner(req.deviceId)], {
          type: ok ? "trigger" : "alert",
          title: ok ? `${TRIGGER_LABEL[t.type] || t.type} fired` : `${TRIGGER_LABEL[t.type] || t.type} failed`,
          message: ok ? "The device confirmed the deterrent test." : "The device reported that this deterrent did not fire. Check the hardware.",
          link: "triggers",
        });
      }
    }
    res.json({ ok: true });
  })
);

// Pi polls this instead of running its own server — works from behind NAT/firewalls.
// The claim is one atomic statement, so a command is never handed out twice.
app.get(
  "/api/pi/commands",
  requireDevice,
  wrap(async (req, res) => {
    const rows = await db.many(
      `UPDATE commands SET status = 'delivered'
        WHERE id IN (
          SELECT id FROM commands WHERE status = 'pending' AND device_id = $1
          ORDER BY created_at ASC LIMIT 10 FOR UPDATE SKIP LOCKED
        )
        RETURNING id, type, duration, created_at`,
      [req.deviceId]
    );
    rows.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    res.json(rows.map((c) => ({ id: c.id, type: c.type, duration: c.duration })));
  })
);

// ══════════════════════════════════════ NOTIFICATIONS ════════════════════════
app.get(
  "/api/notifications",
  requireUser,
  wrap(async (req, res) => {
    const limit = parseLimit(req.query.limit, 30, 100);
    const rows = await db.many("SELECT * FROM notifications WHERE recipient = $1 ORDER BY created_at DESC, id DESC LIMIT $2", [req.user.username, limit]);
    const { c } = await db.one("SELECT COUNT(*)::int AS c FROM notifications WHERE recipient = $1 AND is_read = false", [req.user.username]);
    res.json({ items: rows.map(notificationRow), unread: c });
  })
);

// Mark one notification read or unread: body { read: true | false }.
app.patch(
  "/api/notifications/:id",
  requireUser,
  wrap(async (req, res) => {
    const read = !(req.body && req.body.read === false);
    const row = await db.one(
      "UPDATE notifications SET is_read = $1, read_at = CASE WHEN $1 THEN now() ELSE NULL END WHERE id = $2 AND recipient = $3 RETURNING *",
      [read, Number(req.params.id) || 0, req.user.username]
    );
    if (!row) return res.status(404).json({ error: "Notification not found" });
    const { c } = await db.one("SELECT COUNT(*)::int AS c FROM notifications WHERE recipient = $1 AND is_read = false", [req.user.username]);
    pushToUser(req.user.username, "notifications_unread", { unread: c });
    res.json({ item: notificationRow(row), unread: c });
  })
);

app.post(
  "/api/notifications/read-all",
  requireUser,
  wrap(async (req, res) => {
    await db.query("UPDATE notifications SET is_read = true, read_at = now() WHERE recipient = $1 AND is_read = false", [req.user.username]);
    pushToUser(req.user.username, "notifications_unread", { unread: 0 });
    res.json({ ok: true, unread: 0 });
  })
);

// ══════════════════════════════════════ ACTIVITY LOGS (admin) ═════════════════
// Read-only: there is deliberately no endpoint that edits or deletes a log, and
// the database trigger on activity_logs rejects any UPDATE, DELETE or TRUNCATE.
app.get(
  "/api/activity-logs",
  requireUser,
  requireAdmin,
  wrap(async (req, res) => {
    const pageSize = parseLimit(req.query.pageSize, 25, 200);
    const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
    const where = [];
    const vals = [];
    const add = (sql, v) => {
      vals.push(v);
      where.push(sql.split("?").join(`$${vals.length}`));
    };
    const q = String(req.query.q || "").trim();
    if (q) add("(username ILIKE ? OR action ILIKE ? OR module ILIKE ? OR description ILIKE ?)", `%${q}%`);
    if (req.query.module) add("module = ?", String(req.query.module));
    if (req.query.role) add("role = ?", String(req.query.role));
    if (req.query.status) add("status = ?", String(req.query.status));
    if (req.query.user) add("username = ?", String(req.query.user).toLowerCase());
    const from = toIso(req.query.from);
    const to = toIso(req.query.to);
    if (from) add("created_at >= ?", from);
    if (to) add("created_at <= ?", to);
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const { c } = await db.one(`SELECT COUNT(*)::int AS c FROM activity_logs ${whereSql}`, vals);
    const rows = await db.many(
      `SELECT * FROM activity_logs ${whereSql} ORDER BY created_at DESC, id DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
      vals
    );
    const modules = (await db.many("SELECT DISTINCT module FROM activity_logs ORDER BY module")).map((r) => r.module);
    res.json({ items: rows.map(activityRow), total: c, page, pageSize, modules });
  })
);

// ── health check ─────────────────────────────────────────────────────────────
app.get("/api/health", (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

// ── error handler (must be last) ─────────────────────────────────────────────
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof multer.MulterError) {
    return res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: err.message });
  }
  if (err && err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON body" });
  if (err && err.type === "entity.too.large") return res.status(413).json({ error: "Request body too large" });
  console.error("[error]", req.method, req.originalUrl, err);
  res.status(500).json({ error: "Internal server error" });
});

// ── background jobs ──────────────────────────────────────────────────────────
// Note: on a free host that goes to sleep these timers pause until the next request wakes it.
function startBackgroundJobs() {
  // Mark the device offline if its heartbeat has gone silent.
  let checkingOffline = false;
  setInterval(async () => {
    if (checkingOffline) return;
    checkingOffline = true;
    try {
      const cutoff = new Date(Date.now() - OFFLINE_AFTER_MS);
        const { rows } = await db.query(
        "UPDATE device SET online = false WHERE online = true AND last_seen IS NOT NULL AND last_seen < $1 RETURNING id",
        [cutoff]
      );
      for (const r of rows) {
        broadcast("status", await deviceStatusPayload(r.id), r.id);
        const owner = await deviceOwner(r.id);
        logActivity({ username: `device-${r.id}`, role: "device", action: "Device offline", module: "Device", description: "No heartbeat received; marked offline by the scheduled check", status: "warning" });
        notify([owner, ...(await adminUsernames())], { type: "device", title: "Device went offline", message: `${owner ? `${owner}'s RatAvert device` : `Device ${r.id}`} stopped sending heartbeats.`, link: "dashboard" });
      }
    } catch (err) {
      console.error("[offline-check]", err.message);
    } finally {
      checkingOffline = false;
    }
  }, 5000);

  // Auto-generate a snapshot every Sunday at 00:00 (APP_TIMEZONE), once per day at most.
  let lastAutoGenDate = null;
  setInterval(async () => {
    const now = localParts();
    if (now.weekday !== "Sun" || now.hour !== 0) return;
    const today = now.date;
    if (lastAutoGenDate === today) return;
    lastAutoGenDate = today; // claim the day first so overlapping ticks cannot create two reports
    try {
      const devs = await db.many("SELECT id FROM device ORDER BY id");
      for (const d of devs) await generateWeeklyReport(d.id);
      logActivity({ username: "system", role: "system", action: "Generate report", module: "Device Reports", description: "Scheduled weekly report snapshot (Sunday 00:00)" });
      notify(await adminUsernames(), { type: "report", title: "Weekly report ready", message: "This week's device report snapshot was generated automatically.", link: "activity" });
    } catch (err) {
      lastAutoGenDate = null; // try again on the next tick
      console.error("[weekly-report]", err.message);
    }
  }, 60000);
}

// Current date/time parts in APP_TIMEZONE (the server itself runs in UTC).
function localParts(d = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: APP_TZ, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((p) => [p.type, p.value])
  );
  return { weekday: parts.weekday, hour: Number(parts.hour), date: `${parts.year}-${parts.month}-${parts.day}` };
}

// Scheduled (cron-style) jobs for time-based notifications and housekeeping.
function startScheduledNotifications() {
  const DAILY_HOUR = Number(process.env.DAILY_SUMMARY_HOUR ?? 20); // 8 PM local time
  let lastSummaryDate = null;
  setInterval(async () => {
    const now = localParts();
    if (now.hour !== DAILY_HOUR || lastSummaryDate === now.date) return;
    lastSummaryDate = now.date;
    try {
      const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const devs = await db.many("SELECT id, owner FROM device WHERE owner IS NOT NULL");
      for (const d of devs) {
        const { c } = await db.one(`SELECT COUNT(*)::int AS c FROM detections WHERE "timestamp" >= $1 AND source != 'manual' AND device_id = $2`, [since, d.id]);
        notify([d.owner], {
          type: "summary",
          title: "Daily detection summary",
          message: c ? `${c} rat detection${c === 1 ? "" : "s"} in the last 24 hours. Open Analytics for details.` : "No rats were detected in the last 24 hours.",
          link: "analytics",
        });
      }
      logActivity({ username: "system", role: "system", action: "Daily summary", module: "Notifications", description: `Sent daily summaries to ${devs.length} device owner(s)` });
    } catch (err) {
      lastSummaryDate = null;
      console.error("[daily-summary]", err.message);
    }
  }, 60000);

  // Remind admin-created users whose temporary password expires within 24 hours.
  setInterval(async () => {
    try {
      const rows = await db.many(
        `SELECT username FROM accounts WHERE must_change_password = true AND temp_password_expires_at BETWEEN now() AND now() + interval '24 hours'
           AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.recipient = accounts.username AND n.type = 'reminder' AND n.created_at > now() - interval '24 hours')`
      );
      for (const r of rows) {
        notify(await adminUsernames(), { type: "reminder", title: "Temporary password expiring", message: `${r.username} has not signed in yet; their temporary password expires within 24 hours.`, link: "admin" });
        await notify([r.username], { type: "reminder", title: "Temporary password expiring", message: "Sign in and set your own password before it expires.", link: "settings" });
      }
      // Housekeeping: drop email codes that expired more than a day ago.
      await db.query("DELETE FROM email_tokens WHERE expires_at < now() - interval '1 day'");
    } catch (err) {
      console.error("[reminders]", err.message);
    }
  }, 15 * 60000);
}

function shutdown(signal) {
  console.log(`[shutdown] ${signal} received`);
  wss.clients.forEach((c) => c.terminate());
  server.close(() => db.pool.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(0), 8000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

async function main() {
  await db.init();
  try {
    const { error } = await supabase.storage.getBucket(PHOTO_BUCKET);
    if (error) {
      console.warn(`[storage] Could not find bucket "${PHOTO_BUCKET}" (${error.message}). Create a private bucket with that name in Supabase Storage.`);
    } else {
      console.log(`[storage] Using bucket "${PHOTO_BUCKET}".`);
    }
  } catch (err) {
    console.warn("[storage] Bucket check failed:", err.message);
  }
  startBackgroundJobs();
  startScheduledNotifications();
  console.log(`[mail] provider: ${mailer.provider()}`);
  server.listen(PORT, () => console.log(`RatAvert backend listening on :${PORT}`));
}
main().catch((err) => {
  console.error("Startup failed:", err.message);
  process.exit(1);
});
