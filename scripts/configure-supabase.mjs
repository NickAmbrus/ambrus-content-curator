#!/usr/bin/env node
/**
 * One-time setup of a Supabase project for this app. Safe to run again.
 *
 *   1. Login by 6-digit email code, sent through Resend.
 *   2. Bot check (Cloudflare Turnstile) on the sign-in endpoint, when a secret is given.
 *   3. The sign-up hook (open or invite-only mode).
 *   4. Addresses and the shared secret for the scheduled jobs.
 *
 * Reads everything from environment variables and prints no secret.
 *   SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF, APP_URL, CRON_SECRET   (required)
 *   RESEND_API_KEY, EMAIL_FROM                                          (email; recommended)
 *   TURNSTILE_SECRET_KEY, EXTRA_APP_URLS (comma separated)              (optional)
 */
const env = process.env;
const need = (k) => {
  if (!env[k]) {
    console.error(`Missing environment variable ${k}`);
    process.exit(1);
  }
  return env[k];
};
const token = need("SUPABASE_ACCESS_TOKEN");
const ref = need("SUPABASE_PROJECT_REF");
const appUrl = need("APP_URL").replace(/\/$/, "");
const cronSecret = need("CRON_SECRET");
const api = `https://api.supabase.com/v1/projects/${ref}`;

async function call(method, path, body) {
  const res = await fetch(api + path, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`${method} ${path} failed with ${res.status}: ${text.slice(0, 400)}`);
    process.exit(1);
  }
  return text ? JSON.parse(text) : null;
}

const codeEmail = (lead) => `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:420px;margin:0 auto;padding:24px;color:#1d1d1b">
<p style="font-size:16px;margin:0 0 8px">${lead}</p>
<p style="font-size:34px;font-weight:700;letter-spacing:6px;margin:16px 0">{{ .Token }}</p>
<p style="font-size:14px;color:#6b6a65;margin:0">The code works for 15 minutes. If you did not ask for it, you can ignore this email.</p>
</div>`;

const urls = [appUrl, ...(env.EXTRA_APP_URLS ?? "").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean)];
const auth = {
  site_url: appUrl,
  uri_allow_list: urls.map((u) => `${u}/**`).join(","),
  external_email_enabled: true,
  external_anonymous_users_enabled: false,
  disable_signup: false,
  mailer_autoconfirm: false,
  mailer_otp_length: 6,
  mailer_otp_exp: 900,
  mailer_subjects_magic_link: "{{ .Token }} is your Curator sign-in code",
  mailer_templates_magic_link_content: codeEmail("Your sign-in code for Ambrus Content Curator:"),
  mailer_subjects_confirmation: "{{ .Token }} is your Curator sign-in code",
  mailer_templates_confirmation_content: codeEmail("Welcome. Your sign-in code for Ambrus Content Curator:"),
  hook_before_user_created_enabled: true,
  hook_before_user_created_uri: "pg-functions://postgres/public/hook_before_user_created",
};

if (env.RESEND_API_KEY && env.EMAIL_FROM) {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(env.EMAIL_FROM);
  Object.assign(auth, {
    smtp_host: "smtp.resend.com",
    smtp_port: "465",
    smtp_user: "resend",
    smtp_pass: env.RESEND_API_KEY,
    smtp_admin_email: m ? m[2] : env.EMAIL_FROM.trim(),
    smtp_sender_name: m && m[1] ? m[1] : "Content Curator",
    smtp_max_frequency: 60,
    rate_limit_email_sent: 30,
  });
} else {
  console.log("No RESEND_API_KEY / EMAIL_FROM: keeping Supabase's built-in email (2 emails an hour, team members only).");
}

if (env.TURNSTILE_SECRET_KEY) {
  Object.assign(auth, {
    security_captcha_enabled: true,
    security_captcha_provider: "turnstile",
    security_captcha_secret: env.TURNSTILE_SECRET_KEY,
  });
} else {
  auth.security_captcha_enabled = false;
}

await call("PATCH", "/config/auth", auth);
console.log("Auth configured: email codes, sign-up hook" + (env.TURNSTILE_SECRET_KEY ? ", bot check" : "") + ".");

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
await call("POST", "/database/query", {
  query: `insert into private.cron_config (key, value) values
    ('functions_url', ${q(`https://${ref}.supabase.co/functions/v1`)}),
    ('app_url', ${q(appUrl)}),
    ('cron_secret', ${q(cronSecret)})
    on conflict (key) do update set value = excluded.value;`,
});
console.log(`Scheduled jobs point at ${appUrl} and at this project's functions.`);
