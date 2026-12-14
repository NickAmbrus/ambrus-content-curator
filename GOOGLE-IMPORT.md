# Import my YouTube subscriptions: setup

The button is built and switched off. It appears once this copy of the app has its own Google sign-in keys. Creating those keys happens in your Google Cloud project and only you can do it. Part 1 takes about 10 minutes and makes the button work for you and up to 100 people you name. Part 2 is Google's review, needed only when strangers should use the button without a warning screen.

What the button does: it sends you to Google, Google asks "let this app see your YouTube account", the app reads your list of subscriptions once, follows up to 150 of those channels, and gives the permission back to Google right away. Nothing from Google is stored.

## Part 1: make it work for you (about 10 minutes)

Use the Google Cloud project that already holds the app's YouTube key. The menu names below are how I know Google's console. I could not open your console to check them, so one can be named slightly differently.

1. Open https://console.cloud.google.com/auth/overview and pick that project. If it says "Get started", press it.
2. **Branding**
   - App name: `Ambrus Content Curator`
   - User support email: your address
   - App home page: `https://curator.nickambrus.com`
   - Privacy policy: `https://curator.nickambrus.com/privacy`
   - Terms of service: `https://curator.nickambrus.com/terms`
   - Authorized domain: `nickambrus.com`
   - Developer contact: your address
3. **Audience**: choose External. Leave the status on Testing. Under Test users add your own Google address (the one whose YouTube subscriptions you want).
4. **Data access**: Add or remove scopes, tick `.../auth/youtube.readonly` ("View your YouTube account"), Update, Save.
5. **Clients**: Create client, type Web application, name `Curator web`.
   - Authorized redirect URI: `https://curator.nickambrus.com/api/google/callback`
   - Create. Google shows a Client ID and a Client secret.
6. Open `~/.config/ambrus-curator/secrets.env` in a text editor and add two lines with those values. Do not paste them into the chat.

   ```
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   ```
7. Tell Claude "Google keys saved". Claude then puts both on Vercel, switches the button on, and redeploys. You press the button once to test it, because the Google consent screen is yours to answer.

While the status is Testing, Google shows a screen saying the app is not verified. Press Continue. Only the test users you named can get past it.

## Part 2: Google's review (only for the public)

Needed so that Google's "unverified app" warning goes away and more than 100 people can use the button. Reading YouTube data is a "sensitive" permission, so Google reviews the app. Their published estimate is a few weeks.

Done on 14 Dec 2026:

- The app is published ("In production") in Audience.
- `https://curator.nickambrus.com` is verified in Search Console for the project's Google account, through the "HTML tag" method. The tag comes from the `GOOGLE_SITE_VERIFICATION` setting. Removing that setting loses the verification.
- Branding passed Google's automatic check and is published.
- The explanation of the YouTube permission is saved in Data access.

- The demo video is recorded, uploaded unlisted (https://youtu.be/J057BqphcY8) and its link is saved in Data access. Steps 1 to 3 below are done and kept for a later re-record.

- Sent for review on 14 Dec 2026 with the app logo added. Questionnaire answers: No to personal use only, internal use only, testing use only and WordPress Gmail plug-in. Both acknowledgements ticked with the owner's go-ahead. Status in the Verification centre: "Your app's data access is under review".

All four steps below are done. They are kept for a later re-submission:

1. **Record the demo video** (1 to 2 minutes, screen recording, no sound needed). Click by click:
   1. Press `Cmd + Shift + 5`, choose "Record Entire Screen", press Record.
   2. In the browser open `curator.nickambrus.com/settings`. Keep the address bar in view the whole time.
   3. Stop for a second at Channels, then press "Import my YouTube subscriptions".
   4. The first Google screen opens ("Choose an account", in Hungarian "Fiók kiválasztása"). At its bottom left is a small menu that says "magyar". Click it and pick English. The next Google screens then stay in English.
   5. Click once into the address bar so the full address shows, wait two seconds, then click back on the page. Google checks the client id in that address.
   6. Pick your account.
   7. On "Google hasn't verified this app", wait two seconds, then press the link "Go to nickambrus.com (unsafe)".
   8. On the permission screen that says "View your YouTube account", wait three seconds so it can be read, then press Continue.
   9. Back in Settings, stop on the line that says how many channels were added, then scroll through the channel list.
   10. Press the stop button in the menu bar at the top. The file lands on your Desktop.
2. Upload the recording to YouTube as **Unlisted** and copy its link.
3. Google Auth Platform, **Data access**, bottom of the page: paste the link into "YouTube link", Save.
4. **Verification centre**, "Prepare for verification", Confirm. Google answers by email to the developer contact. Forward anything they ask and Claude drafts the reply.

Google's own note on that page: while the review runs, every person who allows the unverified app counts toward the 100-person limit, and that count never resets.

## Switching it off again

Set `google_import_enabled` to `false` in the `app_config` table, or remove the two keys from Vercel. The button and the privacy paragraph disappear.
