# Progress

## Where things stand (13 Dec 2026, after feedback round three)

Round three is built, tested locally, deployed and pushed: wider digests (up to 100 videos), Quick scroll as a scrolling column, full screen with hiding controls, the Full screen button on phones, the new control order, and search in your channels. The table "Feedback round three" below has every point. Open decisions are in `BLOCKERS.md`.

### Earlier: after feedback round two

Round two of your feedback is built, tested locally, deployed and pushed. All 31 points are in the table "Feedback round two" below, each with what was done. Four things wait for a decision from you, all in `BLOCKERS.md` under "Open after round two": Google sign-in import, a Reddit rundown inside the app, the donation link, and an optional DNS record for email. New phone checks are at the end of `PHONE-TEST.md`.

## Morning summary

Written 13 Dec 2026, 11:30, after your first walkthrough. Everything from both of your feedback messages is built, tested and live at https://curator.nickambrus.com, except two ideas that need a decision from you (see `BLOCKERS.md`). **What works (each checked by me on a local copy against the real database):** pasting a whole YouTube subscriptions page adds every channel with a live progress bar (24 of your 24 in about 10 seconds), the times step has one Save button and the time you type is the time that is saved, a time set to the current minute arrives at the next 5-minute run, the timezone follows the device, every button and link shows that it is working, Settings has one Save button that never leaves the screen, subreddits are a list with Remove, "Refresh today's digest" rebuilds the digest and keeps the daily minutes, the player has one-press speed buttons and a YouTube-style control bar, and chapters appear under the video. 75 app tests and 54 server-function tests pass. **What to test:** sign in again, paste your subscriptions in Settings, press "Refresh today's digest", open a long video and try the speed buttons and chapters. **What needs you:** two decisions in `BLOCKERS.md` (the free-text "prompt" box, and one-click subscription import), and your next round of feedback.

## Feedback round three (13 Dec 2026, evening)

Finished, deployed to https://curator.nickambrus.com and pushed. Work was held until 18:30 at your request.

| # | What you said | What I did or decided | State |
|---|---|---|---|
| 1 | Only 2 pages of videos. "I'm following 25 channels." Wants 5 to 10 times more. Is it still economical? | Cause found: the app held 200 videos from your channels, 115 of them Shorts (which you hide), and a digest took only what was new since the last one, 3 per channel. Now: a digest starts with the new videos and fills up with earlier ones from your channels that you have not opened, up to 100 videos and 8 per channel. The app fetches each channel's uploads of the last 90 days once. Your channels went from 200 to 645 stored videos (279 regular, 152 of 20 minutes or more). Cost: about 40 units of YouTube's free daily allowance of 10,000, once. A setting switches the filling off | Live, tested |
| 2 | Quick scroll should feel like scrolling: the video on screen plays, it pauses when it leaves, then Next page with the number | With the Quick scroll goal a digest page is a column of players. The one in the middle of the screen plays, the others pause. Next page and the page number stay at the bottom. Videos start without sound, because browsers refuse sound before a press. "Turn sound on" under any video is that press | Live, tested on a computer. Yours to test on the phone |
| 3 | Full screen is not real full screen. A small exit icon over the video. Controls should disappear when the mouse is still | In full screen the controls hide after 3.5 seconds while the video plays, and the video takes the space. A thin strip stays at the bottom edge with a small exit icon. YouTube's rules forbid anything on top of its player, so the icon sits in that strip, right under the video. Moving the mouse to the bottom edge brings the controls back | Live, tested |
| 4 | Tap or click anywhere brings the controls back for about 10 seconds | A tap on the strip or any key brings them back for 10 seconds. A tap on the video itself pauses it (that tap goes to YouTube), and a paused video always shows the controls. The app cannot see taps or mouse movement on the video itself | Live, tested with the mouse. Yours to test by touch |
| 5 | No Full screen button on the phone | The button was hidden where the browser reports no full screen support, which is every iPhone. It is always shown now. Where real full screen is refused or never answered, the player fills the window | Live. Yours to test on the phone |
| 6 | Speed between Unmute and Volume, row stretches on a wide screen | Done. Volume takes the free width | Live, tested |
| 7 | Icons next to "Back to the digest" and "Open description" | Small arrow and text icons | Live, tested |
| 8 | Add search. Then: "an actual youtube search proper", top 12, 2 pages of 6, then "continue on youtube" to save credits | Search now asks YouTube itself. It shows the top 12 videos on two pages of 6. Page 2 ends with "Continue on YouTube", which opens the same search there. Results open in the app's own player. Cost: one new search uses 101 of YouTube's 10,000 free units a day. The answer is stored for a day, so page 2, opening a video and repeating the search use none. Caps: 80 new searches a day for the whole app, 30 per person. At a cap the page says so and shows matches from your own channels. Shorts are left out if you hide Shorts. The search box keeps the words you typed (it was emptied before). Also added: stored video details are read again within 30 days, because videos now stay for up to 90 | Live. Tested locally: "Alex Hormozi" gave 12 results on 2 pages, page 2 had "Continue on YouTube", a result played in the player, two test searches cost 2 searches and 2 units |
| 9 | Where is the donation button? Then: "build donation page" | The app has its own page now, `/support`: what the project is, that a donation unlocks nothing, and a Donate button. The links in Settings, the site footer and the email lead to it. Page and links appear the moment a donation address is set. The payment account behind the button has to be Nick's own (I cannot open payment accounts or enter bank details) | Live. Nick opened a Ko-fi page (ko-fi.com/nickambrus, Stripe connected). The address is set on Vercel as `NEXT_PUBLIC_DONATE_URL`. Checked live: `/support` shows the Donate button to that page, the footer link is there. The Settings link and the email link use the same switch, seen only on a local copy |
| 10 | Custom goals with an AI model, only if free | Not built. A free route for you: each person pastes their own AI key. Your decision | Waits for you |
| 11 | Focus Feed is not a priority | No work | Parked |
| 12 | 14 Dec: captions on and off in the bottom panel. In full screen the panel should return to the small strip after 5 seconds, 10 was too long | New button "Captions off / Captions on" between Volume and Full screen. The choice is remembered for the next videos. The full-screen controls now step back 5 seconds after the last mouse movement, tap or key (before: 3.5 seconds after movement, 10 after a tap). No "this video has no captions" note, because the player does not report automatic captions reliably | Live. Tested locally on the demo video, muted: captions appeared, went away, stayed chosen after a reload, and the full-screen panel shrank between second 3 and 6 |
| 13 | 14 Dec: test the Reddit feeds | Tested on 14 Dec 2026. Reddit's public feeds do not work for this app. Five address forms of a subreddit feed (newest, top, top of the day, two spellings, two subreddits at once) each answered "Not Found", asked from this computer one request every 65 seconds with an honest client name, and once from the database server in Frankfurt. Reddit also allowed one request a minute per address without an account. No Reddit rundown is built. Focus Feed keeps one link per subreddit | Tested, not built |
| 14 | 14 Dec: subscription import through Google sign-in | Built and switched off. New button "Import my YouTube subscriptions" in Settings and in the first setup step. It sends you to Google, reads your subscription list once, follows up to 150 of those channels, and gives the permission back to Google at once. No Google token is stored. The button and a new privacy paragraph appear only when the app has Google sign-in keys. Your steps are in `GOOGLE-IMPORT.md` The real import ran on 14 Dec in your own recording: 18 channels added, 5 followed already. Google review sent on 14 Dec with demo video and logo; status "under review". | Live since 14 Dec 2026 and published in your Google project the same day ("In production"), at your request: any Google account can use the button. Google has not reviewed the app, so people see Google's "unverified app" warning first, and at most 100 people in total can ever allow it until Google's review is passed (Part 2 of `GOOGLE-IMPORT.md`). Your Google project has the YouTube read permission, your address as test user, the branding links and one web client. The keys are in the secrets file and on Vercel. Tested: the parts around Google on a local copy with made-up keys, automated tests, and on the live site the button in Settings leads to Google's "Choose an account" screen. The import itself is untested until you press the button and allow it |
| 15 | 14 Dec: search should include channels. A click on a channel opens it inside the app with the newest 12 videos, about, name and picture, and a button to the full profile on YouTube | Search now shows up to 3 matching channels above the videos (name, picture, first line of the description). A click opens the channel inside the app: picture, name, handle, subscriber count, "Follow this channel", the About text (closed until you press it), the 12 newest videos, then "See the full profile on YouTube" and "Back to the search". Videos play in the app's own player with "Back to the channel". Shorts are left out for people who hide them. Cost: channels come from the same YouTube search call as the videos, so a search costs the same as before. A channel page costs 3 units of the 10,000 daily units the first time and is stored for a day, so the next person opens it for free. One person can open 60 new channels a day. Stored channel pages are deleted after 7 days | Live, tested |
| 16 | 14 Dec: make the web app editable by only me, to rename texts and drag things around | Rename is built: an "Edit texts" button at the bottom right that only your account sees. Press it, click any text, type the new wording, Save. Everyone sees the new wording within a minute. "Renamed texts" lists every rename with a way back to the original. While edit mode is on, links and buttons do nothing, so any label can be clicked. Since the second pass on 14 Dec ("all text modifiable"): the grey hints inside fields, tab titles, emails and notifications can be renamed too, and a text with a number in it is renamed once for every number (the number stays where {1} is written). Emails and notifications cannot be clicked, so "Renamed texts" has a small form for them. A rename applies to every text that reads exactly the same, for example "Search" in the top bar, on the button and in the tab title. WordPress and Elementor cannot edit this app, because it is its own program and Elementor only edits WordPress pages. Dragging things around is not built: it needs a list from you of what should be movable | Rename: live. Tested locally: page text, field hint, text with a number, take-back. Untested: a renamed email and a renamed notification actually arriving (covered by automated tests only). Drag: set aside by you for now |
| 17 | 14 Dec: on the channel page, leave About open and show the links from below the description | About opens by default. Web addresses in the about text are clickable and listed under Links. The YouTube link is gone from that list. The profile link list (website, Twitter and so on) is closed to apps: Google's documentation has no field for it. | Done, live. Profile links: not possible through YouTube's interface |
| 18 | 14 Dec: a goal "I want to check on a specific creator" that goes to the search | Last choice in the goal row above the digests: "Check on a specific creator". It opens Search with the hint "Type the creator's name". Matching channels come first in the results. | Done, live |
| 19 | 14 Dec: "Add to playlist" under the player, with Watch later and Liked videos, and a Playlists page in the top bar | Playlists inside the app: "Watch later", "Liked videos" and lists you name, up to 30 lists of 500 videos. The panel sits under the player on every watch page. The Playlists tab lists them, plays from them, removes, renames and deletes. Stored in the app only. | Done, live. Writing into YouTube playlists: your decision, see BLOCKERS.md |
| 20 | 14 Dec: Focus Feed off by default, with a switch in Settings; top bar is Curator, Search, Playlists | New setting "Show Focus Feed" under Advanced options, off for everyone. Off hides the tab and the Reddit part of Settings. Subreddits are kept. | Done, live |
| 21 | 14 Dec: "where are the advanced settings?" | Advanced options is its own section in Settings. A row of jumps at the top of Settings leads to every section. | Done, live |
| 22 | 14 Dec: "can you access the other playlists and still put those there?" Asked whether it stays affordable with 1,000 users | "Import my YouTube playlists" on the Playlists page. Through Google sign-in the app reads your playlists and liked videos once and stores read-only copies: up to 25 playlists of 200 videos. One import costs at most about 210 of the 10,000 units YouTube gives per day, so cost is no obstacle. No Google token is kept. Shown to the owner only for now, because the text sent to Google for review describes the subscription import only. | Built and live for the owner. The real import is untested until you press the button |
| 23 | 14 Dec: "where is the install button or the guide? Best at the bottom of Curator" | A box "Install the app on this device" at the bottom of Curator, with the button or the steps for that device. It disappears once the app is installed. The same guide stays in Settings, Notifications, Home screen. | Done, live |
| 24 | 14 Dec: a channel with many Shorts showed no long videos, because the page took the 12 newest uploads of any kind | The channel page opens with the 12 newest long videos, read from YouTube's own list of long videos. "Shorts" and "Live streams" are buttons above the list and load only when pressed. A fresh page costs 3 units, an extra list 2, both stored for a day. | Done, live, function published 14 Dec. Checked live: Alex Hormozi and Daniel Iles open with 12 long videos, Hormozi's Shorts list shows 12 Shorts, his live list shows past streams. Iman Gadzhi has no Shorts list on YouTube and the page says so |
| 25 | 14 Dec: "set up a way where you can efficiently modify the algorithm", much fine tuning to come | All numbers of the ordering are in `src/core/tuning.ts`. `npm run preview` prints the digest the current rules would build from the live data, with the group, age, length and channel kind of every video, and stores nothing. `--goal`, `--period`, `--channels` change the view. | Done |
| 26 | 14 Dec: newer videos must come first. Daily digest: that day's uploads, then the best of the last 3 days. Weekly: the last week | Three groups by upload time: this digest period (a day for a daily digest, a week for a weekly one), the days before (3 periods, 14 days at most), then earlier (45 days at most, only with "Fill up with earlier videos"). Inside a group: never shown first, newest first, a fixed share per channel (3, 2, 2), channels take turns. The period comes from the weekdays of the digest times. "Best" is newest for now, see BLOCKERS. Also fixed: only the first 1,000 of 1,243 possible videos were looked at. | Done, live |
| 27 | 14 Dec: "Entertain me" showed Alex Hormozi. "Can you see what type of content the channel is?" | Every channel has a kind: Learning, Entertainment or Both. Automatic comes from the topics YouTube itself gives the channel, then from the category of its videos. Settings, Channels has a selector per channel to correct it. "Teach me" uses learning channels, "Entertain me" entertainment channels. The cause: the old rule trusted the category creators pick themselves, and Leila Hormozi and Benjamin Cowen pick "Entertainment". | Done, live, function published 14 Dec. Topics for a newly added channel are untested until one is added |
| 28 | 14 Dec: "Keep me company" from 10 minutes, no maximum | 10 minutes or more, no upper limit. | Done, live |
| 29 | 14 Dec: Shorts column: a video already scrolled past must not start again, the sound button belongs at the top, sound on by default | One sound button stays at the top of the column. Sound is on from the start and the choice is remembered on the device. Where a browser refuses sound before a press, the videos start silent and the button says so. A video that had its turn stays paused when it comes back into view. | Done, live. Checked on a computer. The phone is untested |
| 30 | 14 Dec: "Rank by my opens" (the best videos of the days before) | In the days before the current period and in the earlier videos, the channels whose videos you opened most in the last 60 days lead, and the channels still take turns. Uploads of the current period stay newest first. Opens are now kept in their own table for 90 days, because digests are deleted after 30 days and on a refresh. The privacy page names it. Tunable under `opensRank` in `src/core/tuning.ts`; `npm run preview` shows the opens per channel. | Done, live. The record starts with the 11 opens of 13 and 14 Dec, so the effect grows as you use the app |
| 31 | 14 Dec: "When you are watching a video and want to go to the channel, click the channel below the video and go to the channel within the web app" | The channel name under every video is a link to the channel's page in the app: digest videos, videos opened from search, playlist videos saved from now on, and the Shorts column. The channel page then offers "Back to the video". Fixed along the way: a Short opened from a channel's Shorts list bounced back to the channel. | Done, live, function published 14 Dec. Checked live from a digest video (local copy), a channel video and a YouTube search video. Searches stored before the publish show the name as plain text for up to a day |
| 32 | 15 Dec: "Make the search bar similar to YouTube: on top all the time, no separate search" | The search bar sits in the top bar on every page, between the tabs and Settings. On a phone it has its own row under the tabs. The Search tab is gone. The results page shows "Results for ..." and the bar keeps the words. On a computer the top bar stays in place while scrolling. | Done, live |
| 33 | 15 Dec: "the same keyboard shortcuts as YouTube for the navigation" | YouTube's keys: / search bar, K or Space play and pause, J and L 10 seconds, arrows 5 seconds, 0 to 9 jump, M mute, F full screen, C captions, Shift+> and Shift+< speed, up and down volume in full screen, Shift+N and Shift+P next and previous video of a digest. In the Shorts column: down and up (or J and K) next and previous Short, M sound. A list "Keyboard shortcuts" is under the player on computers. All keys are in `src/core/shortcuts.ts`. | Done, live. Shorts column keys untested in a browser |
| 34 | 15 Dec: "the F button for full screen and exit full screen doesn't seem to work. Also, I can't double click the video" | Cause: a click on the video moved the keyboard into YouTube's own frame, where the app's keys do not arrive and F is switched off. The page now takes the keyboard back right after every click on the video (`src/components/player/useVideoClicks.ts`), so F and all other keys keep working. Two clicks on the video within 450 ms count as a double click and switch full screen. The Shorts column uses the same fix for its keys. Computers only. Reaching the video with the Tab key leaves the keyboard in YouTube's frame | Live. Tested locally on the demo video, muted: click then F in and out, double click in and out, single click still plays and pauses. Only the fill-the-window form was seen, real full screen is refused in my test browser. Shorts column untested |

Tested locally with a test account (deleted afterwards): digest of 107 videos on 25 pages; Quick scroll digest of 95 Shorts, first one playing by itself, the next one taking over after scrolling; full screen controls hiding and returning; search for a word finding 2 videos, one of them 9 weeks old; opening a result. Automated: 89 app tests, 54 server-function tests, lint, build with and without keys, secret scan. All pass.

Not tested by me: real full screen in your own browser (my test browsers never grant it, I only saw the fill-the-window form), and everything on a real phone.

## Feedback round two (13 Dec 2026, afternoon)

Finished, deployed to https://curator.nickambrus.com and pushed. State column: "Live, tested" means I clicked through it on a local copy with a test account before deploying. "Live, yours to test" means it is deployed and I could not exercise it myself.

Standing rule from Nick (13 Dec): pause work when the 5-hour plan limit reaches 92%.

| # | What you said | What I did or decided | State |
|---|---|---|---|
| 1 | Why a code by email every time I sign in? | There are no passwords. A device stays signed in, so a code is only needed on a new device or after signing out. The sign-in screen now says this, and says to look under Promotions and Spam | Live, tested |
| 2 | "The app is installed on this device". It is not. And it says I can't install it | The line now reads "You are using the installed app" and only shows inside the app window. On a computer the install steps are always there, as a button or as menu steps | Live, yours to test (needs the installed app) |
| 3 | I am signing in, so why "Step 3 of 3"? | Someone who has channels and a digest time goes straight to the digests. Step 3 was optional and is in Settings too | Live, tested |
| 4 | Back from the code screen shows "I am human" | The link now reads "Back: send a new code". A new code needs the human check, that part cannot go | Live |
| 5 | The email lands in Promotions | Sender records (SPF, DKIM, DMARC) to check. Unsubscribe header added to digest emails. Gmail decides the tab itself; dragging one email to Primary teaches it | Unsubscribe header live. DMARC record is an optional step for you, see `BLOCKERS.md` |
| 6 | Importing subscriptions should work on a phone | YouTube's phone page has no @names (checked), so the paste needs the desktop version of the page. Phone steps added to the guide: desktop site, Select all, Copy. Also one channel at a time through Share, Copy link. For your phone test | Live, yours to test on a phone |
| 7 | Put in an estimate for import through Google sign-in | The guide says it is planned and gives Google's own estimate (about two weeks from the application). The application needs your go-ahead, see `BLOCKERS.md` | Live, waits for your go-ahead |
| 8 | Digest times: an option for "5 minutes from now" | A button next to the time field fills in the time five minutes ahead | Live |
| 9 | Change the goal inside the app while using it | A bar above the digests with one-press goal buttons. Pressing one saves it and builds today's digest again. The same bar is folded at the top of each digest | Live, tested |
| 10 | Choose the amount of suggestions from the same place | "Suggested videos per page": None, 1, 2, 3 in the same bar | Live, tested |
| 11 | Custom 1 and Custom 2: write what the algorithm should do. Grey until set up. Hide some goals | Two custom goals in Settings. Each is a rule you write: name, shortest and longest video, Shorts, words that put a title first, words that leave a title out, suggestions on or off. Grey with a dashed edge until written. "Goals shown above your digests" hides any of them. Free text that an AI reads is still the open decision in `BLOCKERS.md` | Live, tested |
| 12 | Choose Frankfurt or USA | Not done. The database lives in one place (Frankfurt), so a second server region would be slower for everyone, since each click would cross the ocean to reach the data. Someone who hosts their own copy picks their own region | Explained |
| 13 | One video in the digest. Have 4 from my channels plus suggestions | Each page now holds 4 videos from your channels plus the suggested ones (1 by default). Suggestions no longer depend on how many followed videos there are, so one followed video still gets its suggestion | Live, tested |
| 14 | 6 per page is too much. 4 plus suggestions, 12 at most, changeable | Default is 4 plus 1. Both numbers are settings. One page holds 12 at most | Live, tested |
| 15 | Do not limit the videos in one digest by default | No limit unless you set one. One channel still gets 3 videos per digest at most, and the rest come next time | Live, tested |
| 16 | Option: suggestions in a separate feed inside the digest | Setting "Keep suggestions in their own list". The digest then has two tabs: Your channels, and Suggested (12 at most) | Live, tested |
| 17 | Reddit should be separate: "Focus Feed" next to Curator at the top | The top bar has Curator and Focus Feed. Focus Feed lists your subreddits, one link each, with add and remove. Digests no longer show Reddit links | Live, tested |
| 18 | I do not like that it opens Reddit. Build a Reddit rundown if it is free | Not built. Reddit gives new apps no API access. Its public RSS feeds are a possible free route that I have not tested, and it would mean the app contacts Reddit. Open decision in `BLOCKERS.md` | Waits for you |
| 19 | The time limit should cover Reddit too if that gets built | Follows from 18. Links that open Reddit cannot be timed | Waits on 18 |
| 20 | End of digest: "The end", then when the next one arrives | "The end" and "Your next digest arrives tomorrow at 11:32." | Live, tested |
| 21 | "Videos are provided by YouTube..." Is that legal? If not, remove | YouTube's rules for apps require pages that show its videos to name YouTube as the source (Developer Policies III.F.2.a). Shortened to "Videos from YouTube." | Live |
| 22 | The new player is unacceptable. Go back to the previous one | The previous player is back: labelled buttons under the video. Kept from the new one: the five one-press speed buttons and the chapters | Live, tested |
| 23 | I cannot leave full screen without Escape | Full screen now shows the video with the controls under it, including "Exit full screen" | Live, tested in the fill-the-window form. Real full screen is yours to test |
| 24 | I cannot change the volume | Volume slider next to Mute. The app remembers it. iPhones ignore it (Apple only allows the side buttons) | Live, yours to test with sound |
| 25 | Show the video description as a toggle under the creator | "Open description" under the channel name, closed by default, with clickable links | Live, tested |
| 26 | Time used up: hide the other pages, show the next digest time | With the minutes used up, the digest shows no page count and no Next page. It says when the next digest arrives | Live, tested |
| 27 | "Change the limit" should land at the top of Settings | It does now, so the limit has to be looked for | Live, tested |
| 28 | Digest email: Open button on top, a monthly report, then the videos with thumbnails further down, every link into the app, "Unsubscribe" | New email: button, then "Your month in Curator" (time this month, usual starting hour, usual length of a sitting), then the videos with thumbnails, each linking into the digest. One-press Unsubscribe | Live, tested |
| 29 | More usage facts in the email | Covered by 28: total this month, the hour you most often start, the median length of a sitting. Needs sittings to be recorded, which starts now for everyone (was: only with a limit set). Privacy page to update | Live, tested |
| 30 | A donate button in the email and in the app, modest | "Support this project" in Settings, the site footer and the email footer. Hidden until a donation link exists. Open points in `BLOCKERS.md`: your link, and Vercel's free plan (its rules on donations could not be confirmed) | Built, hidden until you give a link |
| 31 | GitHub emailed me about a failed run | That was the build check failing on my first push of round one. Fixed in the next push | Done |

Additions made while testing:

- Full screen has a second form. Where a browser refuses real full screen (iPhones always do for anything except a bare video), the player fills the window instead, with the same controls and the same "Exit full screen" button. Escape leaves it too.
- In the email, the row 23 fallback and row 28 list were checked by rendering a sample email in a browser. No real email was sent during testing.
- Descriptions were fetched for the 414 stored videos (401 have one).

What I tested and how (13 Dec, local copy against the live database, test account deleted afterwards):

- Sign-in screen text; a returning account with channels and a time goes from /onboarding straight to the digests.
- Goal bar: pressing "Teach me" saved the goal and rebuilt the digest (27 videos, 7 pages, 4 from channels plus 1 suggested on page 1).
- Custom goal "Lunch" (10 minutes or more, first: habits, productivity; leave out: billion) saved, showed as a normal button, and the rebuilt digest put the matching titles first.
- Separate suggestions: the digest showed the tabs "Your channels" and "Suggested (4)".
- Last page: "The end" and "Your next digest arrives today at 18:00."
- Time limit of 1 minute used up: page 1 showed no page count and no Next page, with "That's your time for today" and the next digest time. Other pages showed only the time-up card. "Change the limit" leads to the top of Settings.
- Player: mute, description toggle with links, speed buttons, fill-the-window mode and "Exit full screen".
- Focus Feed page and Settings page render; the Reddit section in Settings points to Focus Feed.
- Unsubscribe page (one button, then "Unsubscribed"), and the one-press address: wrong signature refused, right one accepted.
- Automated: 86 app tests, 54 server-function tests, lint, build with and without keys, secret scan. All pass.
- Live after deploy: public pages 200, /home /focus /settings /onboarding redirect to sign-in, servers in Frankfurt.

Not tested by me, yours to check: real full screen in your own browser (my test browsers refuse full screen for automated clicks), the volume slider by ear, everything on a real phone, and a real digest email in your inbox.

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
