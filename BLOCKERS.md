# Blockers

Things only Nick can do. Each entry says exactly what to click. The build never waits on these.

## Open: two things after the ordering change (14 Dec 2026)

**1. One approval: publish two server functions.** `channel-view` (12 long videos, Shorts on request) and `enrich-videos` (reads YouTube's topic labels for new channels) are written and tested. The Supabase tool asks for your approval before it changes the live project. Approve the deploy when Claude asks, or run this in the project folder:

```
npx supabase@3.6.0 functions deploy channel-view enrich-videos --remote=wdulosozyejarlcyzydo --use-api --yes
```

Until then the channel page works from the 30 newest uploads of a channel, and channels you add get their kind from the category of their videos.

**2. One decision: what "the best videos of the last 3 days" means.** Today the days before are ordered newest first, with channels taking turns. Two ways to rank them:

- **By your own opens:** channels whose videos you open most come first. Uses only what you do in this app.
- **By views:** videos that get far more views than is usual for their channel come first. This needs view counts from YouTube (cheap) and it ends the promise "no ranking by popularity" on the home page and in the README.

Tell me "rank by my opens", "rank by views", or "leave it newest first".

## Open: two decisions for you (13 Dec 2026)

Nothing is broken and nothing waits on these. Both are ideas from your feedback that I can only build after you decide.

1. **A free-text box: "describe what this feed should do".** The five goals in Settings are fixed rules and need no outside service. Understanding a sentence that you type needs an AI model that reads the video titles and picks the ones that fit. What that means:
   - Cost: roughly 0.2 to 1 cent per digest per person. For you alone that is cents a month.
   - Privacy: video titles and your sentence go to the AI provider. The privacy page would name it.
   - What you would do: create an API key at https://console.anthropic.com (Settings, API keys), add a few dollars of credit, and save the key in `~/.config/ambrus-curator/secrets.env` as `ANTHROPIC_API_KEY=...`. Do not paste the key into the chat.
   - Tell me "build the prompt box" once the key is saved, or "skip it".
2. **One-click import of YouTube subscriptions.** Pasting the subscriptions page works today and takes about 20 seconds. A real "Connect YouTube" button needs Google to approve the app for reading subscriptions: a demo video, a written justification, and usually 4 to 6 weeks of review. Until approval Google shows a red warning screen and allows 100 people at most. Tell me "start the Google approval" if you want it, and I prepare everything Google asks for.

## Open: one decision about playlists (14 Dec 2026)

Playlists work today inside the app ("Add to playlist" under the player, the Playlists tab). They are separate from your playlists on YouTube. What YouTube allows, checked in Google's documentation on 14 Dec 2026:

- **Showing your YouTube playlists in the app:** built on 14 Dec 2026 as "Import my YouTube playlists" on the Playlists page, with the read permission the app already asks for. Only your account sees the button for now. Opening it to everyone means three things together: the row `youtube_playlists_enabled` set to true in `app_config`, the privacy page naming playlists next to subscriptions, and the same sentence added to the text for Google. Best done after Google has answered the current review. A reminder is in your calendar on 28 Dec 2026.
- **Adding to your YouTube playlists and liking on YouTube:** needs a write permission. That is a new request to Google with a new demo video, while the current review is still running.
- **Watch later on YouTube:** closed to every outside app. Google's documentation says watch later lists are not accessible through its interface.
- **The link list on a channel's profile (website, Twitter and so on):** no field for it in Google's interface. The app shows the addresses a creator writes into the about text.

Tell me "open the playlist import to everyone" or "ask Google for the write permission" when you want either.

## Known from the start (not urgent)

1. **Google sign-in.** Left out of this version. See decision 2 above for subscription import.
2. **Vercel two-factor authentication.** Vercel recommends it. Turn it on at https://vercel.com/account/settings/authentication when convenient.
3. **Supabase build token expires on 19 Dec 2026.** The deployed app keeps running. A new token is only needed for later command-line changes: https://supabase.com/dashboard/account/tokens

4. **Automatic deploys from GitHub.** Vercel's GitHub app has no access to the repository, so deploys are done from the command line. To switch it on: Vercel, the project, Settings, Git, "Connect Git Repository", and allow access to `ambrus-content-curator`.

## Resolved

- **12 Dec 2026: `curator.nickambrus.com` points at the app.** CNAME `curator` → `3e14c7db0a1e313b.vercel-dns-017.com` added at Hostinger. Vercel issued the certificate, and the app's links, sign-in emails and scheduled jobs now use the new address.


## Open after round two (13 Dec 2026)

Nothing here stops the app from working. Each point needs a decision or a step from you.

1. **Import subscriptions through Google sign-in.** Needs your go-ahead, then steps in your Google Cloud project that only you can do: publish the app's branding, verify the domain in Search Console, record a short screen video of the sign-in, and send the application. Google's own estimate for the review is about two weeks, with no guarantee. Until it is approved, at most 100 people can use that button. Say "apply for Google import" and I prepare everything up to the points where you have to press the buttons.
2. **Reddit rundown inside the app.** Reddit gives new apps no API access. Reddit's public RSS feeds are a possible free route. I have not tested them, and it would mean this app's server contacts Reddit for every reader. Say "try the Reddit feeds" and I test whether it works reliably before building anything. Until then Focus Feed holds one link per subreddit.
3. **Donation link.** Done on 13 Dec 2026: ko-fi.com/nickambrus, shown on `/support`.
4. **Email landing in Promotions.** Gmail decides the tab by itself. What helps: drag one Curator email to Primary and answer "Yes" when Gmail asks to do this for future messages. Digest emails now carry a one-press Unsubscribe header, which mail providers want to see. My DNS lookup found the SPF record for the sending address and found no DMARC record for curator.nickambrus.com. A DMARC record is one DNS entry at Hostinger (type TXT, name `_dmarc.curator`, value `v=DMARC1; p=none;`). I can add it in your Hostinger panel if you say so. Thumbnails in the email make Promotions somewhat more likely, and you asked for them, so they stay.
5. **Free-text AI goals.** Unchanged from round one. The custom goals are rules you fill in. A box where you write anything and an AI reads it costs money per digest, and you said you do not want to pay.
6. **Server region per user.** Not possible with one copy of the app. The database is in Frankfurt and the servers are next to it.


## Open after round three (13 Dec 2026)

1. **Donation link.** Done on 13 Dec 2026: ko-fi.com/nickambrus, shown on `/support`.
2. **AI for custom goals.** Free for you only if each person pastes their own AI key. Say "add bring-your-own-key" if you want it next to the rule form.
3. **Search across all of YouTube.** Done on 13 Dec 2026: top 12, two pages of 6, then "Continue on YouTube". 80 new searches a day for the whole app (`search_daily_cap` in the `app_config` table).

### Donation account (13 Dec 2026, evening). Done

Nick asked me to choose and set up the donation service. Choice: Ko-fi. The sign-up page is open in his browser. His steps, which I may not do for him: create the account (password or the Google button, and accepting Ko-fi's terms), and connect PayPal or Stripe for payouts. After that he sends the page address (for example ko-fi.com/nickambrus). Then I set `NEXT_PUBLIC_DONATE_URL` on Vercel, redeploy, and check `/support` and the three links.


## Open after 14 Dec 2026

1. **Google subscription import: works.** You ran it on 14 Dec 2026 while recording the demo video: 18 channels added, 5 you followed already. What is left is the Google review below. Earlier note, kept for the record: press the button once. Keys are in place and the import is switched on (14 Dec 2026). Open Settings, Channels, "Import my YouTube subscriptions", pick your account and allow it. Google shows a "Google hasn't verified this app" screen in testing mode: press Continue. The app is published in your Google project since 14 Dec 2026, so any Google account can use the button. Until Google's review is passed (Part 2 of `GOOGLE-IMPORT.md`) people see the "unverified app" warning and Google stops at 100 people in total. That count never resets. To go back: Google Auth Platform, Audience, "Back to testing". The key file Google downloaded to your Downloads folder (`client_secret_….json`) holds the secret in plain text and can be deleted.
   **Google review (to remove the warning screen):** started 14 Dec 2026. Site ownership, branding and the written explanation are done. The demo video is recorded, trimmed (`Curator Google demo.mp4` on your Desktop, 43 seconds), uploaded unlisted to the Nick Ambrus channel (https://youtu.be/J057BqphcY8) and saved in the Google project. **Sent to Google on 14 Dec 2026.** The Verification centre shows "Your app's data access is under review". The app logo (`brand/`) was added to the branding first; branding passed Google's check again and is published. What is left: Google's answer by email to your Gmail. Forward anything they ask and Claude drafts the reply. Points they may raise: the import button is a plain app button (Google has branding guidelines for buttons that start a Google action), and the video's address bar shows only the first part of the client id. Steps in `GOOGLE-IMPORT.md`, Part 2.
2. **Reddit rundown: closed.** Reddit's public feeds answered "Not Found" to every form I tried on 14 Dec 2026, and Reddit gives new apps no API access. Focus Feed keeps the links.
