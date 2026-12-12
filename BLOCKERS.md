# Blockers

Things only Nick can do. Each entry says exactly what to click. The build never waits on these.

## Open

Nothing is open.

## Known from the start (not urgent)

1. **Google sign-in for subscription import.** Left out of this version. Adding it later needs Google to verify the app: a privacy policy on the live domain (now at `/privacy`), a short demo video and a few weeks of waiting.
2. **Vercel two-factor authentication.** Vercel recommends it. Turn it on at https://vercel.com/account/settings/authentication when convenient.
3. **Supabase build token expires on 19 Dec 2026.** The deployed app keeps running. A new token is only needed for later command-line changes: https://supabase.com/dashboard/account/tokens

4. **Automatic deploys from GitHub.** Vercel's GitHub app has no access to the repository, so deploys are done from the command line. To switch it on: Vercel, the project, Settings, Git, "Connect Git Repository", and allow access to `ambrus-content-curator`.

## Resolved

- **12 Dec 2026: `curator.nickambrus.com` points at the app.** CNAME `curator` → `3e14c7db0a1e313b.vercel-dns-017.com` added at Hostinger. Vercel issued the certificate, and the app's links, sign-in emails and scheduled jobs now use the new address.
