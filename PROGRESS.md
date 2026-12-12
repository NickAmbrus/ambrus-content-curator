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

Try them at `/demo` (no sign-in needed). These are choices I made that you may want changed. None of them block anything.

1. **Order of a digest.** Followed channels come newest first. One channel gets at most 3 videos per digest so a busy channel cannot fill it.
2. **Suggestions.** "Low" allows up to 15% of a digest from outside your follows, "medium" up to 30%, "off" none. Trending adds up to 10% when switched on. Every suggested card says why it is there.
3. **Digest size.** Default is 18 videos in pages of 6. Both are settings.
4. **The end.** The last page shows "You're done" and there is no button that loads more.
5. **Time limit behaviour.** When today's minutes are used up, the next page and other videos stay closed. A video that is already playing is allowed to finish.
6. **Player controls.** Play, pause, back and forward 10 seconds, seek bar, mute, speed, full screen. They sit below the video because YouTube forbids drawing over its player.
7. **End of a video.** The player returns to its start picture and the app shows "Video finished" with one button back to the digest. No suggestions, nothing starts by itself.
8. **What YouTube still shows.** With compliant mode YouTube can show a row of videos from the same channel when a video is paused. YouTube's rules do not allow hiding that.
9. **Opened videos** are dimmed in the list and marked "opened".
10. **Reddit** appears only as plain links at the end of a digest, and only if you switch it on.

## Blockers

See `BLOCKERS.md`.
