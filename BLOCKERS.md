# Blockers

Things only Nick can do. Each entry says exactly what to click. The build never waits on these.

## Open

### 1. Point `curator.nickambrus.com` at the app (2 minutes)

Hostinger had logged out when the build reached this step, and the build agent cannot type passwords.
Until this is done the app lives at https://ambrus-content-curator.vercel.app and everything works there.

Either log in to Hostinger in the browser tab left open and tell Claude "Hostinger is logged in", or add the record yourself:

1. Open https://hpanel.hostinger.com/domain/nickambrus.com/dns
2. Under "Manage DNS records" choose Type `CNAME`.
3. Name: `curator`
4. Target: `3e14c7db0a1e313b.vercel-dns-017.com`
5. TTL: leave the default. Click "Add Record".

Vercel then issues the certificate on its own within a few minutes. Tell Claude when it is done so the app's links and emails switch to the new address.

## Known from the start (not urgent)

1. **Google sign-in for subscription import.** Left out of this version. Adding it later needs Google to verify the app: a privacy policy on the live domain (now at `/privacy`), a short demo video and a few weeks of waiting.
2. **Vercel two-factor authentication.** Vercel recommends it. Turn it on at https://vercel.com/account/settings/authentication when convenient.
3. **Supabase build token expires on 19 Dec 2026.** The deployed app keeps running. A new token is only needed for later command-line changes: https://supabase.com/dashboard/account/tokens

4. **Automatic deploys from GitHub.** Vercel's GitHub app has no access to the repository, so deploys are done from the command line. To switch it on: Vercel, the project, Settings, Git, "Connect Git Repository", and allow access to `ambrus-content-curator`.

## Resolved

None yet.
