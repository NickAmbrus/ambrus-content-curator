# Blockers

Things only Nick can do. Each entry says exactly what to click. The build never waits on these.

## Open: two decisions for you (13 Dec 2026)

Nothing is broken and nothing waits on these. Both are ideas from your feedback that I can only build after you decide.

1. **A free-text box: "describe what this feed should do".** The five goals in Settings are fixed rules and need no outside service. Understanding a sentence that you type needs an AI model that reads the video titles and picks the ones that fit. What that means:
   - Cost: roughly 0.2 to 1 cent per digest per person. For you alone that is cents a month.
   - Privacy: video titles and your sentence go to the AI provider. The privacy page would name it.
   - What you would do: create an API key at https://console.anthropic.com (Settings, API keys), add a few dollars of credit, and save the key in `~/.config/ambrus-curator/secrets.env` as `ANTHROPIC_API_KEY=...`. Do not paste the key into the chat.
   - Tell me "build the prompt box" once the key is saved, or "skip it".
2. **One-click import of YouTube subscriptions.** Pasting the subscriptions page works today and takes about 20 seconds. A real "Connect YouTube" button needs Google to approve the app for reading subscriptions: a demo video, a written justification, and usually 4 to 6 weeks of review. Until approval Google shows a red warning screen and allows 100 people at most. Tell me "start the Google approval" if you want it, and I prepare everything Google asks for.

## Known from the start (not urgent)

1. **Google sign-in.** Left out of this version. See decision 2 above for subscription import.
2. **Vercel two-factor authentication.** Vercel recommends it. Turn it on at https://vercel.com/account/settings/authentication when convenient.
3. **Supabase build token expires on 19 Dec 2026.** The deployed app keeps running. A new token is only needed for later command-line changes: https://supabase.com/dashboard/account/tokens

4. **Automatic deploys from GitHub.** Vercel's GitHub app has no access to the repository, so deploys are done from the command line. To switch it on: Vercel, the project, Settings, Git, "Connect Git Repository", and allow access to `ambrus-content-curator`.

## Resolved

- **12 Dec 2026: `curator.nickambrus.com` points at the app.** CNAME `curator` → `3e14c7db0a1e313b.vercel-dns-017.com` added at Hostinger. Vercel issued the certificate, and the app's links, sign-in emails and scheduled jobs now use the new address.
