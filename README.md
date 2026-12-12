# RatAvert: An IoT-Powered Smart Rat Deterrence and Prevention System

RatAvert detects rats in real time with a YOLOv8n model running on a Raspberry Pi camera, then drives them away with a randomized, non-chemical deterrent (lights, ultrasonic sound, a peppermint diffuser, a horn or vibration) through an ESP32-S3 deterrent unit. Every detection is photographed, stored and shown on a web dashboard, where users monitor their device and administrators manage accounts, reports and the audit trail.

BSIT Capstone Project · Davao del Norte State College (DNSC), Institute of Computing · 2026

- **Live system:** https://ratavert.me
- **Backend API (health check):** https://ratavert-backend.onrender.com/api/health
- **Project type:** Web-based system with an IoT edge device (Raspberry Pi 4 + ESP32-S3)
- **System demo video:** https://ratavert.me/RatAvert_DemoVideo.mp4 (also embedded on the landing page)
- **User manual (PDF):** https://ratavert.me/RatAvert_UserManual.pdf
- **Version:** 1.0 (December 2026)

---

## System architecture

```
Raspberry Pi 4 (camera + YOLOv8n NCNN)  ──USB serial──▶  ESP32-S3 deterrent unit
        │  heartbeats, detections, photos, command polling (HTTPS)
        ▼
backend/   Node.js + Express REST API + WebSocket (Render)
        │  Supabase PostgreSQL (data) · Supabase Storage (photos) · Brevo/Resend (email)
        ▼
frontend/  React + Vite single-page web app (Vercel, ratavert.me)
```

## User roles

| Role | What they can do |
|---|---|
| **User** (device owner) | Register and verify email, view the dashboard of their own Pi, test-fire and arm/disarm deterrents, view activity and detection photos, analytics, turn detection on/off, receive real-time notifications, change password |
| **Administrator** | Create, edit, deactivate and delete accounts (temporary passwords are emailed automatically), link and unlink RatAvert devices, view weekly device reports, view and search the activity logs / audit trail, receive system notifications |
| **Device** (Raspberry Pi) | Authenticates with a device key; sends heartbeats, detections and photos; receives deterrent commands |

## Features and modules

### Required system features
1. **Real-time application notifications**
   - Stored in the `notifications` table and pushed instantly over a WebSocket (`/ws/events`), no page refresh.
   - Unread badge updates live; each notification can be marked read or unread; "Mark all as read"; All/Unread filter.
   - Role-relevant: users get rat detections on their device, deterrent results, device offline/online, daily summaries and security notices; admins get new registrations, verifications, account changes, device status, weekly report and expiring temporary password reminders.
   - Scheduled background jobs (cron-style): device offline check (every 5 s), daily detection summary (20:00 Asia/Manila), weekly report snapshot (Sunday 00:00), temporary-password expiry reminders and expired-code cleanup (every 15 min).
   - Integrated with activity logs: detections, deterrent results, device status changes, registrations and account changes are logged **and** notified.
   - Optional desktop (browser) alerts when the tab is in the background.
2. **Email verification – registration**
   - Self-registration (username, email, password, optional device pairing code).
   - A 6-digit code is emailed; the account cannot sign in until the email is verified.
   - Codes expire after 15 minutes, are single-use, are stored only as hashes, allow 5 attempts, and a new code invalidates the old one (60 s resend cooldown).
3. **Administrator-created accounts**
   - The admin enters only username, email and role; a secure temporary password is generated and emailed automatically.
   - At first sign-in the user is forced to set their own password; every other API route is blocked until they do.
   - Temporary passwords expire after 72 hours and stop working immediately after the change (all older sessions are signed out).
   - The admin can send a new temporary password at any time.
4. **Forgot / reset password**
   - Request a reset code by email; codes expire after 15 minutes and work once.
   - Success and error messages for every case; the account is not revealed if the email does not exist.
   - Resetting the password signs out all other sessions and sends a "password changed" confirmation email.
5. **Branded email templates** — official RatAvert logo mark (green dot) and system name in the header, green accent bar, clear step-by-step instructions, responsive layout (`backend/mailer.js`).
6. **Activity logs and audit trail**
   - Automatically records: registration, email verification, login (success and failure), logout, password change/reset, account creation/update/deletion, settings changes, deterrent tests and results, rat detections, device online/offline, report generation and scheduled jobs.
   - Each record holds user, role, action, module, description, date and time, status and IP address.
   - Admin-only page with keyword search, module/role/status/date filters, pagination, live refresh and CSV export.
   - **Tamper-proof:** no API can edit or delete logs, and a database trigger rejects every `UPDATE`, `DELETE` and `TRUNCATE` on `activity_logs`.

### Project-specific modules
- **Landing page** – header with logo, system name and navigation menu; hero with tagline and a real dashboard screenshot; about (problem, purpose and objectives, intended users); system features with icons; application screenshots of user and admin modules (click to enlarge); embedded demo video; system requirements; access instructions with version information; user manual download; development team; footer with copyright, support and links. Responsive on desktop, tablet and phone.
- **Registration, sign-in, email verification, forgot/reset password, first sign-in password change** – the account screens described above.
- **Dashboard (user)** – detection status, rat count, photos saved, Pi status, trigger counts, 24-hour trigger frequency chart, deterrent distribution, recent activity.
- **Triggers (user)** – arm/disarm Lights, Ultrasonic, Diffuser, Horn and Vibrate; manual test-fire with cooldown and live acknowledgement from the device.
- **Activity (user)** – full event log and photo gallery of detections with a photo detail pop-up.
- **Analytics (user)** – detection frequency, deterrence effectiveness and confidence distribution.
- **Settings (all)** – account information, detection on/off, change password.
- **Admin Panel** – the administrator's own account on top; search, filter (All / No device / Linked) and sort (name, newest, oldest, last sign-in) all other accounts; accounts without a device are highlighted. Per account: role, plus a ⋯ menu to edit the email, send a new temporary password (with confirmation), link or unlink a device, deactivate/reactivate, and delete (with admin-password confirmation).
- **Device Reports (admin)** – stored weekly snapshots per device, generated automatically or on demand.
- **Activity Logs (admin)** – audit trail described above.
- **Device linking (admin only)** – a Pi sends a secret pairing code. Only the administrator links a device: by choosing it from the list of unlinked devices, or by entering its code when creating an account. Unlinking keeps the user's history; linking a device to a different user clears the previous user's data on it first.
- **Raspberry Pi client** – YOLOv8n NCNN inference, photo upload, heartbeats, command polling (`pi/`).

## Technologies

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, plain CSS (dark/light themes, responsive) |
| Backend | Node.js 20+, Express 4, `ws` WebSocket server, JSON Web Tokens, bcryptjs, multer |
| Database | Supabase PostgreSQL 17 (`pg` driver), row-level security enabled on all tables |
| File storage | Supabase Storage (private `photos` bucket) |
| Email | Brevo transactional email API (or Resend) over HTTPS |
| Hosting | Vercel (frontend, custom domain ratavert.me), Render (backend) |
| Edge device | Raspberry Pi 4 (8 GB), Pi camera, Python 3, Ultralytics YOLOv8n exported to NCNN, OpenCV |
| Deterrent unit | ESP32-S3 (USB serial from the Pi), 40 kHz ultrasonic (555 timer), LED strobe, diffuser, horn, vibration motor |
| Dataset | Roboflow (annotation) |

## System requirements

**To use the hosted system:**
- Operating system: Windows 10 or 11, macOS 12 or later, Linux, Android 10 or later, iOS/iPadOS 15 or later
- Browser: current Google Chrome, Microsoft Edge, Mozilla Firefox or Safari with JavaScript enabled
- Hardware: any desktop, laptop, tablet or phone with at least 2 GB RAM and a 360 px or wider screen; nothing to install
- A stable internet connection and a working email address

**To run it locally:**
- Node.js 20 or newer and npm
- A PostgreSQL database (a free Supabase project, or local PostgreSQL 14+)
- A Supabase Storage bucket named `photos` (private) for detection photos
- Optional: a Brevo or Resend account for real emails (without one, emails are printed in the backend console)

**Edge device:** Raspberry Pi 4 with 64-bit Raspberry Pi OS (Bookworm), Pi camera, internet access; ESP32-S3 deterrent unit.

## Installation and configuration

### 1. Clone
```bash
git clone https://github.com/Denn88/ratavert2026.git
cd ratavert2026
```

### 2. Database setup
1. Create a Supabase project (or a local PostgreSQL database).
2. Open **SQL Editor** and run [`backend/schema.sql`](backend/schema.sql).
3. Nothing else is needed: at every start the backend applies [`backend/migrations/*.sql`](backend/migrations) automatically (they are idempotent). These create `email_tokens`, `notifications`, the append-only `activity_logs` table, the new account columns, and `device.last_owner` (keeps a user's history when their device is unlinked).
4. In Supabase **Storage**, create a **private** bucket named `photos`.

Tables: `accounts`, `device`, `settings`, `detections`, `trigger_events`, `commands`, `weekly_reports`, `notifications`, `activity_logs`, `email_tokens`, `app_meta`.

### 3. Environment variables

Copy the templates and fill them in. **Never commit `.env` files.**

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Backend (`backend/.env`):

| Variable | Required | Purpose |
|---|---|---|
| `JWT_SECRET`, `DEVICE_KEY` | yes | Long random secrets: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `DATABASE_URL` | yes | Supabase Session pooler connection string (port 5432) |
| `DATABASE_SSL` | no | `false` only for a local Postgres without TLS |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET` | yes | Photo storage (secret key, backend only) |
| `CORS_ORIGIN` | yes in production | Allowed frontend origins, comma-separated, no trailing slash (e.g. `https://ratavert.me,https://ratavert2026.vercel.app`) |
| `APP_URL` | yes | Public website address used in email links |
| `BREVO_API_KEY` **or** `RESEND_API_KEY` | for real email | Email provider key |
| `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME` | for real email | Sender (must be a verified sender in Brevo / verified domain in Resend) |
| `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_EMAIL` | first run | First admin, created only when `accounts` is empty |
| `VERIFY_CODE_MINUTES`, `RESET_CODE_MINUTES`, `TEMP_PASSWORD_HOURS` | no | Lifetimes (defaults 15, 15, 72) |
| `APP_TIMEZONE`, `DAILY_SUMMARY_HOUR` | no | Defaults `Asia/Manila`, `20` |
| `TRIGGER_COOLDOWN_SECONDS`, `DEVICE_OFFLINE_AFTER_SECONDS` | no | Defaults 10 and 20 |

Frontend (`frontend/.env`):

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Backend URL, e.g. `http://localhost:4000` |
| `VITE_WS_URL` | Same URL with `ws://` / `wss://` |

#### Setting up email (Brevo, free)
1. Create a free account at brevo.com.
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender**, and verify the address you will send from.
3. **SMTP & API → API Keys → Generate a new API key**.
4. Set `BREVO_API_KEY`, `MAIL_FROM_EMAIL` (the verified sender) and `APP_URL` on the backend host.

### 4. Run locally
```bash
# terminal 1 — backend on http://localhost:4000
cd backend
npm install
npm run dev

# terminal 2 — frontend on http://localhost:5173
cd frontend
npm install
npm run dev
```
Open http://localhost:5173 and sign in with the seed admin. Without an email API key, verification codes, temporary passwords and reset codes appear in the backend terminal.

### 5. Deploy
- **Backend → Render:** New → Blueprint → this repo (uses `backend/render.yaml`), or a Web Service with root directory `backend`, build `npm install`, start `npm start`. Add the environment variables above.
- **Frontend → Vercel:** import the repo with root directory `frontend`; set `VITE_API_URL` and `VITE_WS_URL` to the Render URL (`https://…` / `wss://…`); add the custom domain.
- Add every frontend domain to `CORS_ORIGIN` on Render.

### 6. Connect the Raspberry Pi
See [`pi/`](pi): copy the folder to the Pi and run `bash install.sh --device-key YOUR_DEVICE_KEY --backend https://ratavert-backend.onrender.com`. The installer registers a systemd service so the client starts on boot. The Pi prints a pairing code; the administrator uses it (or picks the device from the unlinked list) in the Admin Panel to link it to an account.

## API overview

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/login`, `/register`, `/verify-email`, `/resend-verification`, `/forgot-password`, `/reset-password`, `/change-password`, `/logout`, `GET /api/me` |
| Notifications | `GET /api/notifications`, `PATCH /api/notifications/:id` (`{read}`), `POST /api/notifications/read-all` |
| Activity logs | `GET /api/activity-logs?q=&module=&role=&status=&from=&to=&page=` (admin) |
| Accounts | `GET/POST /api/accounts`, `PATCH/DELETE /api/accounts/:username`, `POST /api/accounts/:username/temp-password` (admin) |
| Device data | `/api/status`, `/api/settings`, `/api/trigger`, `/api/logs`, `/api/detections`, `/api/analytics/hourly`, `/api/photos/:id` |
| Reports | `/api/admin/weekly-reports`, `/api/admin/weekly-reports/:id`, `/api/admin/weekly-reports/generate` |
| Pi | `/api/pi/heartbeat`, `/api/pi/photos`, `/api/pi/detections`, `/api/pi/commands`, `/api/pi/ack` (device key) |
| Real time | `wss://…/ws/events?token=JWT` — events `notification`, `notifications_unread`, `activity_log`, `detection`, `trigger_ack`, `status`, `settings`, `accounts_changed` |

## Where each required feature lives

| Feature | Backend | Frontend (`frontend/src/App.jsx`) |
|---|---|---|
| Real-time notifications | `notify()`, `pushToUser()`, `/api/notifications*`, `startScheduledNotifications()` in `backend/server.js` | `NotificationCenter`, WebSocket handler in `App` |
| Registration + email verification | `/api/auth/register`, `/verify-email`, `issueCode()`, `consumeCode()` | `RegisterPage`, `VerifyEmailPage` |
| Temporary password + forced change | `POST /api/accounts`, `issueTempPassword()`, `requireUser` (`MUST_CHANGE_PASSWORD`) | `AccountsPage`, `ForcePasswordChangePage` |
| Forgot / reset password | `/api/auth/forgot-password`, `/reset-password` | `ForgotPasswordPage` |
| Branded email templates | `backend/mailer.js` | — |
| Activity logs / audit trail | `logActivity()`, `/api/activity-logs`, trigger in `backend/migrations/001_final_requirements.sql` | `ActivityLogsPage` |

## Documentation and submission files

| File | Location |
|---|---|
| System user manual (PDF) | [`frontend/public/RatAvert_UserManual.pdf`](frontend/public/RatAvert_UserManual.pdf) · https://ratavert.me/RatAvert_UserManual.pdf |
| System demo video (MP4) | [`frontend/public/RatAvert_DemoVideo.mp4`](frontend/public/RatAvert_DemoVideo.mp4) · https://ratavert.me/RatAvert_DemoVideo.mp4 |
| Database schema | [`backend/schema.sql`](backend/schema.sql) and [`backend/migrations/`](backend/migrations) |
| Environment templates | [`backend/.env.example`](backend/.env.example), [`frontend/.env.example`](frontend/.env.example) |

Test accounts for evaluation (administrator and regular user) are provided to the evaluator with the LMS submission, not in this repository.

## Development team

| Name | Role |
|---|---|
| Vince Francis B. Quita | Project Manager |
| Jamalee Qym Talento | Programmer / Hardware Integration |
| Deniele Therese C. Lodovice | Data Analyst |

Adviser: Enduardo Catoc Jr. · Davao del Norte State College, Institute of Computing, New Visayas, Panabo City

## Security notes
- Passwords are bcrypt-hashed; email codes are stored as salted SHA-256 hashes.
- Sessions are JWTs (12 h) that become invalid after any password change or reset.
- The device key, database URL, Supabase secret key and email API key live only in the backend host's environment variables; `.env` files are git-ignored.
- Row-level security is on for every table; only the backend's server connection reads them.
