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

Needed when anyone should be able to use the button. Reading YouTube data is a "sensitive" permission, so Google reviews the app. Their published estimate is a few weeks.

1. Verify the domain: https://search.google.com/search-console, add the property `nickambrus.com`, and follow the DNS step it shows.
2. In **Audience** press Publish app.
3. In **Data access** or the **Verification Center**, press Prepare for verification and fill in:
   - **Justification for youtube.readonly** (paste):

     > Ambrus Content Curator sends each user a scheduled digest of new videos from the YouTube channels they choose. The youtube.readonly scope is used for one feature, "Import my YouTube subscriptions": when the user presses that button, the app calls subscriptions.list (mine=true) once to read the channels the user is subscribed to, and adds those channels to the user's list in the app so the user does not have to type them. The app requests online access only, stores no access or refresh token, reads no other data, never writes to the user's YouTube account, and revokes the token immediately after the list is read. A narrower scope does not exist for reading a user's own subscriptions.
   - **Demo video**: a screen recording, unlisted on YouTube, that shows: the app's address bar with `curator.nickambrus.com`, pressing "Import my YouTube subscriptions", the whole Google consent screen including the app name and the requested permission, and the app afterwards with the imported channels in the list. Claude can write the exact click script for the recording when you get here.
4. Send it. Google answers by email to the developer contact. Forward anything they ask and Claude drafts the reply.

## Switching it off again

Set `google_import_enabled` to `false` in the `app_config` table, or remove the two keys from Vercel. The button and the privacy paragraph disappear.
