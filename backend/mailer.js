// Sends RatAvert's transactional emails (verification, temporary passwords,
// password resets) through an HTTP email API. HTTP is used instead of SMTP
// because free hosts such as Render block outbound SMTP ports.
//
// Provider is picked from the environment, in this order:
//   BREVO_API_KEY  -> Brevo (free: 300 emails/day, only a verified sender address needed)
//   RESEND_API_KEY -> Resend (needs a verified domain, e.g. ratavert.me)
//   neither        -> "console" mode: the email is printed to the server log (local development only)

const APP_NAME = "RatAvert";
const APP_URL = (process.env.APP_URL || "http://localhost:5173").replace(/\/+$/, "");
const FROM_EMAIL = process.env.MAIL_FROM_EMAIL || "no-reply@ratavert.me";
const FROM_NAME = process.env.MAIL_FROM_NAME || "RatAvert";

function provider() {
  if (process.env.BREVO_API_KEY) return "brevo";
  if (process.env.RESEND_API_KEY) return "resend";
  return "console";
}

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// One branded, responsive layout for every email: RatAvert logo mark (green dot) + system name header,
// green accent, a highlighted box for the code or credentials, and a footer.
function layout({ heading, intro, highlight, highlightLabel, steps = [], note, buttonText, buttonUrl }) {
  const stepsHtml = steps.length
    ? `<ol style="margin:0 0 18px 18px;padding:0;color:#000000;font-size:15px;line-height:1.6;">${steps
        .map((s) => `<li style="margin-bottom:4px;">${s}</li>`)
        .join("")}</ol>`
    : "";
  const button = buttonUrl
    ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 20px;"><tr><td style="border-radius:8px;background:#10B981;">
         <a href="${esc(buttonUrl)}" style="display:inline-block;padding:12px 26px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;color:#000000;text-decoration:none;border-radius:8px;">${esc(buttonText)}</a>
       </td></tr></table>`
    : "";
  const box = highlight
    ? `<div style="margin:0 0 20px;padding:18px;border:1px solid #bfe9d6;background:#ecfdf5;border-radius:10px;text-align:center;">
         <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#000000;margin-bottom:8px;">${esc(highlightLabel || "")}</div>
         <div style="font-family:'Courier New',monospace;font-size:26px;font-weight:bold;letter-spacing:4px;color:#000000;word-break:break-all;">${highlight}</div>
       </div>`
    : "";
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(heading)}</title></head>
<body style="margin:0;padding:0;background:#eef4f0;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eef4f0;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;">
        <tr><td style="background:#ffffff;padding:22px 24px 18px;">
          <table role="presentation" cellspacing="0" cellpadding="0"><tr>
            <td style="vertical-align:middle;width:14px;"><div style="width:14px;height:14px;background:#10B981;border-radius:7px;font-size:0;line-height:0;">&nbsp;</div></td>
            <td style="padding-left:10px;font-family:'Courier New',monospace;font-size:20px;font-weight:bold;letter-spacing:3px;color:#000000;">RATAVERT</td>
          </tr></table>
          <div style="font-size:12px;color:#000000;">IoT-Powered Smart Rat Deterrence and Prevention System</div>
        </td></tr>
        <tr><td style="height:4px;background:#10B981;"></td></tr>
        <tr><td style="padding:28px 24px 8px;">
          <h1 style="margin:0 0 14px;font-size:21px;color:#000000;">${esc(heading)}</h1>
          <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#000000;">${intro}</p>
          ${box}
          ${stepsHtml}
          ${button}
          ${note ? `<p style="margin:0 0 18px;font-size:13px;line-height:1.6;color:#000000;">${note}</p>` : ""}
        </td></tr>
        <tr><td style="padding:16px 24px 24px;border-top:1px solid #e3ece6;font-size:12px;line-height:1.6;color:#333333;">
          This is an automated message from ${APP_NAME}. Please do not reply.<br>
          Davao del Norte State College · Institute of Computing · BSIT Capstone 2026<br>
          <a href="${APP_URL}" style="color:#000000;">${esc(APP_URL.replace(/^https?:\/\//, ""))}</a>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

const templates = {
  verifyEmail: ({ username, code, minutes }) => ({
    subject: `${APP_NAME}: verify your email address`,
    html: layout({
      heading: "Verify your email address",
      intro: `Hi <b>${esc(username)}</b>, thank you for registering a ${APP_NAME} account. Enter the verification code below to activate your account.`,
      highlightLabel: "Verification code",
      highlight: esc(code),
      steps: ["Go back to the RatAvert verification screen.", "Type the 6-digit code above.", "Select <b>Verify Email</b>. You will be signed in automatically."],
      note: `This code expires in ${minutes} minutes and can only be used once. If you did not create this account, you can ignore this email.`,
      buttonText: "Open RatAvert",
      buttonUrl: APP_URL,
    }),
    text: `Hi ${username}, your RatAvert verification code is ${code}. It expires in ${minutes} minutes and can only be used once.`,
  }),

  tempPassword: ({ username, tempPassword, hours, createdBy }) => ({
    subject: `${APP_NAME}: your new account and temporary password`,
    html: layout({
      heading: "Your RatAvert account is ready",
      intro: `Hi <b>${esc(username)}</b>, an administrator (${esc(createdBy)}) created a ${APP_NAME} account for you. Sign in with the temporary credentials below.`,
      highlightLabel: "Username / temporary password",
      highlight: `${esc(username)}<br><span style="font-size:22px;">${esc(tempPassword)}</span>`,
      steps: [
        `Open <a href="${APP_URL}" style="color:#000000;">${esc(APP_URL.replace(/^https?:\/\//, ""))}</a> and select <b>Sign In</b>.`,
        "Enter your username (or this email address) and the temporary password.",
        "You will be asked to create your own password before you can use the dashboard.",
      ],
      note: `The temporary password expires in ${hours} hours and stops working as soon as you set your own password. If you were not expecting this email, contact your RatAvert administrator.`,
      buttonText: "Sign in to RatAvert",
      buttonUrl: APP_URL,
    }),
    text: `Hi ${username}, an administrator created a RatAvert account for you. Username: ${username}. Temporary password: ${tempPassword}. It expires in ${hours} hours. You must change it at first sign-in: ${APP_URL}`,
  }),

  resetPassword: ({ username, code, minutes }) => ({
    subject: `${APP_NAME}: password reset code`,
    html: layout({
      heading: "Reset your password",
      intro: `Hi <b>${esc(username)}</b>, we received a request to reset the password of your ${APP_NAME} account. Use the code below to set a new password.`,
      highlightLabel: "Password reset code",
      highlight: esc(code),
      steps: ["Go back to the RatAvert <b>Reset Password</b> screen.", "Type the 6-digit code and your new password.", "Sign in with your new password."],
      note: `This code expires in ${minutes} minutes and can only be used once. If you did not request a password reset, ignore this email; your password will not change.`,
      buttonText: "Open RatAvert",
      buttonUrl: APP_URL,
    }),
    text: `Hi ${username}, your RatAvert password reset code is ${code}. It expires in ${minutes} minutes and can only be used once.`,
  }),

  passwordChanged: ({ username }) => ({
    subject: `${APP_NAME}: your password was changed`,
    html: layout({
      heading: "Your password was changed",
      intro: `Hi <b>${esc(username)}</b>, the password of your ${APP_NAME} account was just changed. All other signed-in sessions have been signed out.`,
      note: "If you did not make this change, reset your password right away using <b>Forgot password?</b> on the sign-in page, and tell your administrator.",
      buttonText: "Open RatAvert",
      buttonUrl: APP_URL,
    }),
    text: `Hi ${username}, the password of your RatAvert account was just changed. If this was not you, use Forgot password on ${APP_URL}.`,
  }),
};

async function sendEmail(to, { subject, html, text }) {
  const p = provider();
  if (p === "console") {
    console.log(`[mail:console] To: ${to}\n[mail:console] Subject: ${subject}\n[mail:console] ${text}`);
    return { ok: true, provider: p };
  }
  let res;
  if (p === "brevo") {
    res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": process.env.BREVO_API_KEY, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ sender: { name: FROM_NAME, email: FROM_EMAIL }, to: [{ email: to }], subject, htmlContent: html, textContent: text }),
    });
  } else {
    res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: `${FROM_NAME} <${FROM_EMAIL}>`, to: [to], subject, html, text }),
    });
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Email provider ${p} returned ${res.status}: ${body.slice(0, 300)}`);
  }
  return { ok: true, provider: p };
}

async function send(templateName, to, data) {
  return sendEmail(to, templates[templateName](data));
}

module.exports = { send, provider, templates, layout };
