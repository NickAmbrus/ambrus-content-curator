# Progress

## Morning summary

Written 13 Dec 2026, 11:30, after your first walkthrough. Everything from both of your feedback messages is built, tested and live at https://curator.nickambrus.com, except two ideas that need a decision from you (see `BLOCKERS.md`). **What works (each checked by me on a local copy against the real database):** pasting a whole YouTube subscriptions page adds every channel with a live progress bar (24 of your 24 in about 10 seconds), the times step has one Save button and the time you type is the time that is saved, a time set to the current minute arrives at the next 5-minute run, the timezone follows the device, every button and link shows that it is working, Settings has one Save button that never leaves the screen, subreddits are a list with Remove, "Refresh today's digest" rebuilds the digest and keeps the daily minutes, the player has one-press speed buttons and a YouTube-style control bar, and chapters appear under the video. 75 app tests and 54 server-function tests pass. **What to test:** sign in again, paste your subscriptions in Settings, press "Refresh today's digest", open a long video and try the speed buttons and chapters. **What needs you:** two decisions in `BLOCKERS.md` (the free-text "prompt" box, and one-click subscription import), and your next round of feedback.

## Feedback round one (13 Dec 2026)

Your points, in the order you gave them, and what happened to each.

| # | What you said | What I did | State |
|---|---|---|---|
| 1 | Clock button sits on the wrong side, far from the time | The time field is now only as wide as the time, so the clock button sits right after the digits | Done |
| 2 | Buttons give no sign that anything is happening | Every button shows a spinner and a new label while it works. Slow ones (Finish, building a digest, adding channels) show a progress bar with a percentage. A bar runs along the top edge during every page change, links show a spinner, and a video card dims with a spinner when pressed | Done |
| 3 | The app is slow | The server code ran in the USA while the database is in Frankfurt, so each click crossed the Atlantic several times. The server code now runs in Frankfurt too | Done |
| 4 | Timezone should be automatic, with an Advanced dropdown for timezone and Shorts | Timezone follows the device by itself. "Advanced options" holds timezone, Hide Shorts and the days of the week. The daily limit stays outside it | Done |
| 5 | Adding channels one by one is annoying. Let me paste my whole subscriptions page | Paste the whole page (Ctrl+A, Ctrl+C, Ctrl+V). The app takes the @names out of the text and ignores the rest. Up to 150 channels per paste | Done |
| 6 | A tutorial with real screenshots | A fold-out guide above the paste box with three steps and two screenshots of your YouTube subscriptions page. They show three of your subscriptions: 1M Vault, Acquisitioncom, Alex Hormozi | Done |
| 7 | Say that this is automatic afterwards | The form says: you do this once, from then on new videos arrive by themselves | Done |
| 8 | "I've already been through this" (set-up started again from step 1) | Coming back to the set-up continues at the first unfinished step | Done |
| 9 | Why must the daily limit be 5 or more? | The limit can be 1 minute or more | Done |
| 10 | "Next digest at 19:30. I said 10:47" | The time had its own "Add this time" button, separate from Save, so 10:47 was never stored. The step now has one form and one button, and it changes your existing time. A time equal to the current minute counts as now | Done |
| 11 | Install button on a laptop opened something odd | On a computer the step now says it is for the phone and names the address to open there. Installing on the computer is tucked away as a second choice | Done |
| 12 | "Nothing here yet, and that is fine" and "Between digests there is nothing to check" | Now "Nothing here yet" and "Digests appear at the times you chose". I removed the other lines of that kind as well | Done |
| 13 | No animation on "Build my digest now", only one video | Progress bar added. One video was correct for one followed channel at that moment | Done |
| 14 | Save should always be on screen. Nothing seems to happen on Save | Settings has one Save button fixed to the bottom edge. It says "You have changes that are not saved yet", then "Saving", then "✓ Saved" | Done |
| 15 | Suggestions should be on by default, and follow my subscriptions when no topic is chosen | New accounts start with "A few". With no topic chosen, suggestions come from channels that your channels feature on their own pages | Done |
| 16 | Reddit: accept r/name, and list what I added with Remove | Type r/name (several at once work). Each subreddit is a row with Remove. The separate on/off switch is gone: listing a subreddit shows its link | Done |
| 17 | 18+ subreddits | They work like any other, because the app only shows a link and Reddit asks for age confirmation itself | Done |
| 18 | A prompt box where I describe what the feed should do, with modes | Five goals in Settings: Everything new, Teach me, Entertain me, Keep me company, Quick scroll. Each is a fixed rule written out in full. A free-text box needs an AI service: see `BLOCKERS.md` | Goals done. Free text waits for you |
| 19 | Refresh the digest after changing channels, keeping the time limit | "Refresh today's digest" on the Digests page. It rebuilds from your current channels and settings, keeps what you already opened marked, and leaves today's minutes untouched. Up to 8 times an hour | Done |
| 20 | No animation when opening a digest or a video | Covered by point 2 | Done |
| 21 | Speed without two clicks: 1, 1.25, 1.5, 1.75, 2 | Five speed buttons in the control bar. The app remembers your speed for the next video | Done |
| 22 | Controls should look like the native player | A dark bar under the video in YouTube's layout: play, back 10, forward 10, sound, time on the left; speeds and full screen on the right. Icons in place of text buttons | Done |
| 23 | Chapters under the whole thing | When the description has a chapter list, it appears under the video. Pressing a chapter jumps there. The current chapter is highlighted | Done |

Things to know about these:

- **Goals use YouTube's own category labels**, which each creator picks. A video in the wrong category is sorted wrongly. Length rules are exact.
- **"Quick scroll" shows Shorts from your channels only.** That is how it keeps junk out.
- **Chapters come from the description.** Videos whose chapters YouTube generates by itself have no list in the description, so they show none.
- **Videos per digest:** one channel still gets at most 3 videos per digest, and a digest holds 18 unless you change it in Settings.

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

In progress: nothing. Next: your second round of feedback, and the phone test.

## Links

- App: https://curator.nickambrus.com
- Demo (no sign-in): https://curator.nickambrus.com/demo
- Code: https://github.com/NickAmbrus/ambrus-content-curator
- Phone checklist: `PHONE-TEST.md`
- Self-hosting guide: `README.md`

## What I checked, and how

| Check | Result |
|---|---|
| `npm run check` (types, 75 tests, production build), lint | Pass |
| Server-function tests (Deno) | 54 pass |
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
- Reddit: link cards only ("Open r/x top of today"). Reddit closed its API to new apps, so native posts are out of v1. Changed 13 Dec: no on/off switch, a listed subreddit shows its link.
- Suggestions: changed 13 Dec on your request. New accounts start with "A few". Before that they started with none.
- Topics: curated list of 42, shared across users, because YouTube allows 100 searches a day per deployment.
- Domain: `curator.nickambrus.com` for the app and for sending email. The vercel.app address still works as a second door.
- Hosting: Vercel Hobby (non-commercial) and Supabase free plan.
- Sign-in: 6-digit email code, no passwords. Google sign-in and subscription import are left out of this version.

## Good to know

- Deploys are done from the command line (`vercel deploy --prod`). Pushing to GitHub does not deploy by itself, because Vercel's GitHub app has no access to the repository. You can connect it in Vercel under Project, Settings, Git.
- Free email allowance: 100 a day at Resend, shared by sign-in codes and digest emails. The app stops digest emails at 70 a day.
- The server code runs in Frankfurt (`fra1` in `vercel.json`), next to the database.
- The test account I used (`claude-test@...`) is deleted. No test data is left in the database apart from public YouTube channel and video details, which the daily clean-up removes.

## Review points for the feed and player

Try them at `/demo` (no sign-in needed). These are choices I made that you may want changed. None of them block anything.

1. **Order of a digest.** Followed channels come newest first. One channel gets at most 3 videos per digest so a busy channel cannot fill it.
2. **Suggestions.** On by default at "A few" since 13 Dec. "A few" allows up to 15% of a digest from outside your follows, "Some" up to 30%, "None" none. Trending adds up to 10% when switched on (it is off for the whole instance for now). Every suggested card says why it is there. Suggestions never outnumber the videos from your own channels, and a day with nothing new from your channels produces no digest.
3. **Digest size.** Default is 18 videos in pages of 6. Both are settings.
4. **The end.** The last page shows "You're done" and there is no button that loads more.
5. **Time limit behaviour.** When today's minutes are used up, the next page and other videos stay closed. A video that is already playing is allowed to finish.
6. **Player controls.** A dark bar under the video: play, back and forward 10 seconds, sound, time, five speed buttons, full screen, with the seek line on top. It sits below the video because YouTube forbids drawing over its player.
7. **End of a video.** The player returns to its start picture and the app shows "Video finished" with one button back to the digest. No suggestions, nothing starts by itself.
8. **What YouTube still shows.** With compliant mode YouTube can show a row of videos from the same channel when a video is paused. YouTube's rules do not allow hiding that.
9. **Opened videos** are dimmed in the list and marked "opened".
10. **Reddit** appears only as plain links at the end of a digest, one per subreddit you list.
11. **Refresh.** "Refresh today's digest" exists because you asked for it. It lets a reader pull new videos between digest times, up to 8 times an hour. If that turns into a habit of checking, the limit can be lowered.
12. **Goals.** One goal applies to all your digest times. A goal per digest time (lunch: Keep me company, evening: Teach me) is possible if you want it.

## Blockers

See `BLOCKERS.md`.
