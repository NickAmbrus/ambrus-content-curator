# Progress

## Morning summary

The build started on 12 Dec 2026. Stage 0 (repo, skeleton deploy, domain, feed probe) is in progress. Nothing is ready to test yet. This paragraph is rewritten at the end of every stage.

## Status

| Stage | What | State |
|---|---|---|
| 0 | Repo, skeleton deploy, domain, YouTube feed probe | In progress |
| 1 | Core logic, demo feed, tests | Next |
| 2 | Compliant YouTube player | Waiting |
| 3 | Data model, security rules, login | Waiting |
| 4 | YouTube adapter and ingestion jobs | Waiting |
| 5 | Scheduling, push and email delivery | Waiting |
| 6 | Settings and onboarding | Waiting |
| 7 | Landing page, terms, privacy, README | Waiting |

## Done

- Accounts and keys verified live: GitHub, Supabase, Vercel, YouTube Data API, Resend (domain verified), Cloudflare Turnstile.
- Supabase project `ambrus-content-curator` created in Frankfurt (free plan).
- Google Cloud project `ambrus-content-curator` with a YouTube-only API key.
- Sending domain `curator.nickambrus.com` verified in Resend. DNS records live at Hostinger.

## Decisions (approved 12 Dec 2026)

- Player: compliant mode only. App controls sit outside the player, nothing is drawn on top of it, the app's end card appears below the player.
- Reddit: link cards only ("Open r/x top of today"), off by default. Reddit closed its API to new apps, so native posts are out of v1.
- Topics: curated list of about 40, shared across users, because YouTube allows 100 searches a day per deployment.
- Domain: `curator.nickambrus.com` for the app and for sending email.
- Hosting: Vercel Hobby (non-commercial) and Supabase free plan.

## Review points for the feed and player

Filled in during stages 1 and 2.

## Blockers

See `BLOCKERS.md`.
