# Ambrus Content Curator

A scheduled, algorithm-free digest of the YouTube channels you choose. It arrives at the times you set, has a few short pages, and then it ends.

- **Try it:** https://curator.nickambrus.com/demo (no account needed)
- **Phone test checklist:** [`PHONE-TEST.md`](PHONE-TEST.md)
- **Licence:** MIT. Free to use, change and host yourself.

## What it does

- You pick channels, one by one or by pasting your whole YouTube subscriptions page. Uploads since your last digest come first, then the days before, and the channels take turns. Among the older videos the channels you open most lead. There is no ranking by popularity.
- You pick what the feed is for: everything new, long lessons, entertainment, long talks to keep you company, or Shorts only. Each goal is a fixed rule that the app shows in full (`src/core/modes.ts`).
- You pick up to three digest times a day. New videos wait until the next one.
- A digest is a frozen list split into short pages. The last page says "You're done". There is no infinite scroll and nothing loads by itself.
- Videos play in YouTube's own embedded player with the app's control bar underneath: one-press speed buttons, and the video's chapters when its description lists them. Nothing autoplays, and when a video ends the app shows its own end card with no suggestions.
- A small, clearly labelled share of suggestions comes from channels that your channels feature and from topics you pick. One setting turns it off.
- Playlists inside the app: "Watch later", "Liked videos" and lists you name. "Add to playlist" sits under the player. They are stored in the app and never touch playlists on YouTube.
- A goal "Check on a specific creator" that opens Search.
- Focus Feed (Reddit links) is off until switched on in Settings, Advanced options.
- Optional: a daily time limit, hiding Shorts, two goals you write yourself, YouTube search (matching channels and the top 12 videos, then on to YouTube), channel pages inside the app, and Focus Feed, a separate page with one link per subreddit you pick.
- A digest can be rebuilt on request after you change channels or settings. The daily time limit is unaffected.
- It installs to a phone's home screen and announces a digest by notification or email.
- One button deletes your account and all your data.

## Tuning the order of a digest

Every number that decides which videos go in and in which order is in `src/core/tuning.ts`: how far back each group of videos reaches, how many videos one channel gets, in which groups your own opens decide the order of the channels (`opensRank`), and which of YouTube's topics make a channel a learning or an entertainment channel. The goals are in `src/core/modes.ts`.

```
npm run preview                       # the digest the current rules would build, nothing is stored
npm run preview -- --goal entertain   # with another goal
npm run preview -- --channels         # the kind of every followed channel
```

## What it does not do

- It does not block ads. Videos play in YouTube's player, and YouTube's ads can appear there.
- It does not show Reddit posts. Reddit closed its API to new apps, so Reddit is offered only as outbound links and the app never contacts Reddit.
- It does not scrape YouTube pages. It reads the public channel feeds and the official YouTube Data API.
- When a video is paused, YouTube's player may show other videos from the same channel. YouTube's rules do not allow an app to cover that.

## How it is built

| Part | Technology |
|---|---|
| Web app (installable PWA) | Next.js 16 (App Router), TypeScript, Tailwind CSS 4, hosted on Vercel |
| Database, sign-in, scheduler | Supabase: Postgres with row level security, email-code sign-in, `pg_cron` and `pg_net` |
| YouTube fetching | Four Supabase Edge Functions (Deno): `ingest-rss`, `enrich-videos`, `refresh-discovery`, `resolve-channel` |
| Email | Resend (sign-in codes through Supabase SMTP, digest emails through the API) |
| Notifications | Web Push with VAPID keys, sent from a Vercel route |
| Bot check | Cloudflare Turnstile on the sign-in form |

How a digest happens:

1. Every 2 minutes `ingest-rss` reads the public feed of a few channels that are due. Each channel is checked every 3 to 12 hours.
2. Every 10 minutes `enrich-videos` asks the YouTube API for length, live status and shape of new videos (1 quota unit per 50 videos), which also decides what is a Short.
3. Every 5 minutes the database calls `/api/jobs/deliver`. For each person whose digest time has come it builds the digest once, stores it as a frozen list, and sends the notification and email.
4. A daily job deletes old data. Information that came from YouTube is kept for at most 30 days.

The logic for building a digest, paging, the time limit, the Shorts filter and scheduling is in `src/core` and has no dependencies. The demo runs the same code on sample data.

```
src/core/            feed builder, paging, time limit, Shorts filter, scheduling (pure, tested)
src/adapters/        YouTube helpers, Reddit link cards, demo data
src/app/             pages: landing, demo, login, onboarding, home, digest, watch, settings
src/app/api/jobs/    deliver (called by the database) and keepalive
src/lib/             Supabase clients, digest assembly, delivery, email, push
src/components/      UI kit, feed, player
supabase/migrations/ database schema, security rules, scheduled jobs
supabase/functions/  the four Edge Functions and their tests
tests/               Vitest tests for the core logic
```

## Run it on your own computer

You need Node.js 22 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000/demo. The landing page and the demo work without any accounts or keys.

## Host your own copy

Everything below fits in the free plans. Plan about an hour.

### 1. Accounts

- [Supabase](https://supabase.com) for the database.
- [Vercel](https://vercel.com) for the website. The free Hobby plan is for non-commercial use.
- [Google Cloud](https://console.cloud.google.com) for a YouTube Data API v3 key. Create a project, enable "YouTube Data API v3", create an API key and restrict it to that API.
- [Resend](https://resend.com) for email, with a domain you own verified there.
- Optional: [Cloudflare Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile) for the bot check. Add your site's hostname to the widget.

### 2. Database

Create a Supabase project, then from this folder:

```bash
npx supabase login
```

```bash
npx supabase db push --remote=YOUR_PROJECT_REF
```

### 3. Secrets and Edge Functions

Generate a job secret and the push keys:

```bash
openssl rand -hex 32
```

```bash
npx web-push generate-vapid-keys
```

Give the functions their two secrets and deploy them:

```bash
npx supabase secrets set YOUTUBE_API_KEY=your-key CRON_SECRET=your-job-secret --remote=YOUR_PROJECT_REF
```

```bash
npx supabase functions deploy --remote=YOUR_PROJECT_REF --use-api
```

### 4. Website

Import the repository in Vercel and set the environment variables from [`.env.example`](.env.example). `NEXT_PUBLIC_APP_URL` is the address your site will have.

Set `regions` in [`vercel.json`](vercel.json) to the Vercel region closest to your Supabase project (it ships with `fra1`, Frankfurt). With the two far apart, every page waits on several long round trips.

### 5. Sign-in, bot check and scheduled jobs

One script configures Supabase's sign-in (6-digit codes sent through Resend), the bot check, the sign-up hook and the addresses the scheduled jobs call. It reads its values from environment variables and prints no secret.

```bash
SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=... APP_URL=https://your-site.example CRON_SECRET=... RESEND_API_KEY=... EMAIL_FROM="Curator <digest@your-domain.example>" TURNSTILE_SECRET_KEY=... node scripts/configure-supabase.mjs
```

Run it again whenever the site's address changes.

### 6. Keep the free database awake

Supabase pauses free projects after about a week without requests. Two things prevent that: the Vercel cron in `vercel.json`, and the GitHub Action in `.github/workflows/keepalive.yml`. For the Action, set the repository variable `APP_URL` to your site's address.

## Environment variables

| Name | Where | What |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Vercel | Public address of the site, no trailing slash |
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel | Supabase publishable key |
| `SUPABASE_SECRET_KEY` | Vercel | Supabase secret key. Server only |
| `CRON_SECRET` | Vercel and Supabase | Shared secret for the scheduled jobs |
| `RESEND_API_KEY`, `EMAIL_FROM` | Vercel | Digest emails |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Vercel | Web push |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Vercel | Bot check widget. Leave empty to switch it off |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Vercel | Optional. Shown on the privacy page |
| `YOUTUBE_API_KEY` | Supabase secrets | Used only by the Edge Functions |

## Limits you should know about

- **YouTube searches: 100 a day per API project.** This is why topics are a shared, curated list and why the app has no "search for a channel" box. The cap the app allows itself is in the `app_config` table (`search_daily_cap`, default 80). Each topic is refreshed about once a day.
- **YouTube general quota: 10,000 units a day.** Normal use needs a few hundred, and the app stops itself at `general_daily_cap` (default 1,500). Channel feeds cost nothing.
- **Resend free plan: 100 emails a day and 3,000 a month, shared between sign-in codes and digest emails.** The app keeps digest emails under `email_daily_cap` (default 70) and skips the rest for that day. Notifications are not affected. If you expect more than a few dozen daily readers, use a paid email plan or switch digest emails off (`email_digests_enabled` in `app_config`).
- **Supabase's built-in email sends 2 emails an hour to team members only.** Sign-in for other people needs the Resend setup from step 5.
- **Google sign-in for importing subscriptions is not part of this version.** Google limits unverified apps to 100 people and expires their access after 7 days.
- **Trending** is off for the whole instance by default (`trending_enabled` in `app_config`). YouTube's popular chart now covers music, films and gaming only.
- **Invite-only mode:** set `signup_mode` to `"invite"` in `app_config` and only emails in the `leads` table with `approved = true` can create an account.

## Tests

```bash
npm run check
```

That runs the type check, the unit tests and a production build.

```bash
npm run test:functions
```

That runs the Edge Function tests and needs [Deno](https://deno.com).

## YouTube and Reddit

This app uses YouTube API Services. People who use it agree to the [YouTube Terms of Service](https://www.youtube.com/t/terms), and Google's handling of data is described in the [Google Privacy Policy](https://policies.google.com/privacy). If you host a copy, the [YouTube API Services policies](https://developers.google.com/youtube/terms/developer-policies) apply to you. In short: keep the player unmodified and uncovered, refresh or delete YouTube data within 30 days, and publish your own privacy policy.

This is an independent project. It is not affiliated with or endorsed by YouTube, Google or Reddit.

## Optional: a support link

Set `NEXT_PUBLIC_DONATE_URL` to an https address and a quiet "Support this project" link appears in Settings, the site footer and the digest email. It leads to the `/support` page, which has the Donate button. Leave it unset and nothing is shown.

## Optional: import subscriptions through Google

A button that reads a person's YouTube subscriptions once and follows those channels. It needs your own Google sign-in keys and stays hidden without them. Setup: [GOOGLE-IMPORT.md](GOOGLE-IMPORT.md).

## Renaming texts without code

Set `OWNER_USER_ID` to your own account id (Supabase dashboard, Authentication, Users). When you are signed in, an "Edit texts" button shows at the bottom right of every page. Press it, click any text, type the new wording and save. The rename is stored in the `app_config` row `text_overrides` and applied in the browser for every visitor. "Renamed texts" in the same bar lists every rename and takes each back. This covers page texts, the grey hints inside fields, tab titles ("Tab title" in the edit bar), emails and notifications. A text with a number in it can be renamed for every number: the number stays where `{1}` is written. Emails and notifications cannot be clicked, so "Renamed texts" has a form for them: type the text as it reads now and the new one. A rename applies to every text that reads exactly the same. Names of channels and videos come from YouTube and stay as they are.
