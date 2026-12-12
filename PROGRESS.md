# Progress

## Morning summary

Written 12 Dec 2026, 10:00. The whole app is built, pushed to GitHub and live at https://ambrus-content-curator.vercel.app. **What works (each checked by me):** the landing page with sign-up, the demo, sign-in by 6-digit email code, adding channels, digest times, a digest built and delivered on schedule by the database's own timer through the live site, the digest pages with "You're done", the player with its controls and end card, the daily time limit, suggestions and Reddit links when switched on, the digest email (accepted by Resend), settings, and one-click account deletion (I confirmed that every personal row is gone afterwards). 58 app tests and 51 server-function tests pass. **What to test:** sign in on the live site with your own email (the "Verify you are human" box needs a real person, so this is the one step I could not do on the live address), add two or three channels, set a digest time 10 minutes ahead and watch it arrive. Then run `PHONE-TEST.md` on your iPhone and an Android phone, which is where notifications and installing to the home screen get checked. **What needs you:** one DNS record at Hostinger so the app moves to curator.nickambrus.com (`BLOCKERS.md`, 2 minutes), and your opinion on the ten review points below.

## Status

| Stage | What | State |
|---|---|---|
| 0 | Repo, skeleton deploy, YouTube feed probe | Done |
| 1 | Core logic, demo feed, tests | Done |
| 2 | Compliant YouTube player | Done |
| 3 | Data model, security rules, login | Done |
| 4 | YouTube adapter and ingestion jobs | Done |
| 5 | Scheduling, push and email delivery | Done. Push needs a real phone to confirm |
| 6 | Settings and onboarding | Done |
| 7 | Landing page, terms, privacy, README | Done |

In progress: nothing. Next: your phone test and review, then fixes from it.

## Links

- App: https://ambrus-content-curator.vercel.app
- Demo (no sign-in): https://ambrus-content-curator.vercel.app/demo
- Code: https://github.com/NickAmbrus/ambrus-content-curator
- Phone checklist: `PHONE-TEST.md`
- Self-hosting guide: `README.md`

## What I checked, and how

| Check | Result |
|---|---|
| `npm run check` (types, 58 tests, production build), lint | Pass |
| Server-function tests (Deno) | 51 pass |
| Live pages `/`, `/demo`, `/login`, `/privacy`, `/terms`, app manifest, service worker, icons | All load |
| Live `/home` and `/settings` when signed out | Redirect to sign-in |
| Live demo player in your browser, muted | Plays, controls work |
| Signed-out visitor reading any table through the database API | No rows or refused, on all 20 tables |
| Delivery job without the secret | Refused (403) |
| Database timer calling the live site at a digest time | Digest created once, next time advanced to tomorrow |
| Same digest time run twice | Second run does nothing |
| Digest email through Resend, to Resend's test inbox | Accepted |
| Sign-in email through Supabase and Resend, to Resend's test inbox | Accepted |
| Sign-in request without the bot check | Refused |
| Sign-in with a code, onboarding, channels, times, limits (local copy, real database) | Work |
| `/c/...` channel links | Refused with a plain explanation |
| Daily limit used up | Digest and videos close with "That's your time for today" |
| Account deletion | Signed out, all personal rows gone |

Not checked by me, because it needs a person or a phone: passing the bot check on the live site, a sign-in code arriving in a real inbox, push notifications, installing to a home screen, the player on iOS and Android.

## Fixed along the way

- A Short found through a topic search could slip into a digest in the minutes before its details were fetched. Videos now wait until their details are known.
- After saving the Reddit settings the form showed the old values until a reload.
- Suggestions could outnumber followed videos on a quiet day.
- The app's own YouTube quota cap was higher than Google's daily allowance in the worst case. Lowered.
- Android tablets were shown the iPhone install steps.

## Decisions (approved 12 Dec 2026)

- Player: compliant mode only. App controls sit outside the player, nothing is drawn on top of it, the app's end card appears below the player.
- Reddit: link cards only ("Open r/x top of today"), off by default. Reddit closed its API to new apps, so native posts are out of v1.
- Topics: curated list of 42, shared across users, because YouTube allows 100 searches a day per deployment.
- Domain: `curator.nickambrus.com` for the app and for sending email. Until the DNS record exists the app uses the vercel.app address.
- Hosting: Vercel Hobby (non-commercial) and Supabase free plan.
- Sign-in: 6-digit email code, no passwords. Google sign-in and subscription import are left out of this version.

## Good to know

- Deploys are done from the command line (`vercel deploy --prod`). Pushing to GitHub does not deploy by itself, because Vercel's GitHub app has no access to the repository. You can connect it in Vercel under Project, Settings, Git.
- Free email allowance: 100 a day at Resend, shared by sign-in codes and digest emails. The app stops digest emails at 70 a day.
- The test account I used (`claude-test@...`) is deleted. No test data is left in the database apart from public YouTube channel and video details, which the daily clean-up removes.

## Review points for the feed and player

Try them at `/demo` (no sign-in needed). These are choices I made that you may want changed. None of them block anything.

1. **Order of a digest.** Followed channels come newest first. One channel gets at most 3 videos per digest so a busy channel cannot fill it.
2. **Suggestions.** "A few" allows up to 15% of a digest from outside your follows, "Some" up to 30%, "None" none. Trending adds up to 10% when switched on (it is off for the whole instance for now). Every suggested card says why it is there. Suggestions never outnumber the videos from your own channels, and a day with nothing new from your channels produces no digest.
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
