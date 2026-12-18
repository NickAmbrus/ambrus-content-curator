import type { Metadata } from "next";
import { GOOGLE_PRIVACY_URL, YOUTUBE_TERMS_URL } from "@/adapters/youtube";
import { Prose } from "@/components/Prose";
import { HeaderLink, SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { PageShell, PageTitle } from "@/components/ui";

import { googleConfigured } from "@/lib/google";
export const metadata: Metadata = { title: "Privacy" };

const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
const ISSUES = "https://github.com/NickAmbrus/ambrus-content-curator/issues";

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader>
        <HeaderLink href="/demo">Demo</HeaderLink>
        <HeaderLink href="/login">Sign in</HeaderLink>
      </SiteHeader>
      <PageShell width="lg">
        <PageTitle sub="Last updated 18 December 2026">Privacy</PageTitle>
        <Prose>
          <p>
            Ambrus Content Curator is a free, non-commercial project run by Nick Ambrus. This page says, in plain words,
            what the app stores about you and why. The short version: as little as possible, no advertising, no
            analytics, and you can delete everything yourself with one button.
          </p>

          <h2>What is stored</h2>
          <ul>
            <li>Your email address, to sign you in and, if you leave it switched on, to tell you a digest is ready.</li>
            <li>The channels you follow, the topics you picked and your settings (digest times, timezone, limits).</li>
            <li>Your digests: which videos each one contained and which of them you opened.</li>
            <li>Which videos you opened, for 90 days. It puts the channels you open most first among the older videos of a digest. It is used for nothing else and stays in the app.</li>
            <li>Your playlists inside the app: their names and the videos you saved in them. They are separate from your playlists on YouTube, which the app neither reads nor changes.</li>
            <li>
              How long a digest or a video was open: the seconds per day, and when each sitting began and how long it lasted. This
              is used for your daily time limit and for the monthly report in your digest email. It is deleted after 90 days.
            </li>
            <li>If you switch on notifications: the address your browser gives the app to reach that device.</li>
            <li>A log of when digests were delivered, so that none is sent twice.</li>
          </ul>
          <p>
            The app does not store passwords (there are none), does not use advertising or analytics trackers, and never
            sells or shares your data.
          </p>

          <h2>YouTube</h2>
          <p>
            The app uses YouTube API Services to look up channels and videos, and videos play in YouTube&apos;s own embedded
            player. By using the app you also agree to the{" "}
            <a href={YOUTUBE_TERMS_URL} rel="noopener">
              YouTube Terms of Service
            </a>
            . When a video player loads, YouTube (Google) receives the usual technical data such as your IP address, and
            may set cookies when you play a video. Google&apos;s handling of that data is described in the{" "}
            <a href={GOOGLE_PRIVACY_URL} rel="noopener">
              Google Privacy Policy
            </a>
            . {googleConfigured() ? "The app asks for access to your YouTube account only when you press the import button described below." : "The app does not ask for access to your YouTube or Google account."}
          </p>
          {googleConfigured() ? (
            <p>
              If you press &quot;Import my YouTube subscriptions&quot;, Google asks you to let the app see your YouTube account. The app
              uses that permission once, to read the list of channels you are subscribed to, and follows those channels for you here. It
              reads nothing else, changes nothing in your YouTube account, keeps no Google token, and gives the permission back to
              Google as soon as the list is read. You can also remove the app&apos;s access yourself at any time on{" "}
              <a href="https://security.google.com/settings/security/permissions" rel="noopener">
                Google&apos;s page for third-party access
              </a>
              . The app&apos;s use of information received from Google APIs adheres to the{" "}
              <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener">
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements.
            </p>
          ) : null}
          {googleConfigured() ? (
            <p>
              The channels found this way are saved as the channels you follow, the same as channels you add by hand. They stay
              until you remove them in Settings or delete your account. Information received from Google is never shared with,
              sold to or transferred to anyone. It is never used for advertising and never used to train AI models. The list of
              followed channels sits in the app&apos;s database at Supabase, which stores it for the app and does nothing else with it.
            </p>
          ) : null}
          <p>
            When you search, the app&apos;s server sends your search words to YouTube. YouTube sees the words and the app, and
            does not see who searched. The app keeps the words and YouTube&apos;s answer for up to 7 days so the same search is
            not asked twice. They are stored without a link to your account.
          </p>
          <p>
            When you open a channel inside the app, the app&apos;s server asks YouTube for that channel&apos;s name, picture,
            description and newest videos. YouTube sees the channel and the app, and does not see who opened it. The answer is
            kept for up to 7 days without a link to your account.
          </p>
          <p>Information about videos and channels that came from YouTube is refreshed or deleted within 30 days.</p>

          <h2>Services that process data for the app</h2>
          <ul>
            <li>Supabase: database and sign-in, hosted in the European Union (Frankfurt).</li>
            <li>Vercel: runs the website.</li>
            <li>Resend: sends the sign-in codes and digest emails.</li>
            <li>Cloudflare Turnstile: the quick check on the sign-in form that keeps bots out.</li>
            <li>Your browser&apos;s push service (Apple, Google or Mozilla), only if you switch on notifications.</li>
          </ul>

          <h2>How your data is protected</h2>
          <ul>
            <li>Every connection to the app is encrypted with HTTPS (TLS).</li>
            <li>The database encrypts everything it stores (AES-256) and is hosted in the European Union.</li>
            <li>Each account can read and change only its own data. The database enforces this rule itself for every request.</li>
            <li>There are no passwords to steal. Sign-in uses a new 6-digit code each time.</li>
            <li>No Google token is stored. The permission for the subscription import is handed back to Google within the same request.</li>
            <li>The keys for the database and for Google stay on the server and are never sent to your browser. Only the person who runs this copy has administrator access.</li>
          </ul>

          <h2>How long things are kept</h2>
          <ul>
            <li>Digests and the delivery log: 30 days.</li>
            <li>Daily time totals and sittings: 90 days.</li>
            <li>The record of opened videos: 90 days.</li>
            <li>Your account, your settings and the channels you follow, including channels imported from YouTube: until you remove them or delete the account.</li>
            <li>Google sign-in tokens: never stored.</li>
          </ul>

          <h2>Your choices</h2>
          <ul>
            <li>Delete your account and all of the above at once: Settings, Account, &quot;Delete my account&quot;. It takes effect immediately.</li>
            <li>Stop emails or notifications at any time in Settings.</li>
            <li>
              Remove the app&apos;s access to your Google account:{" "}
              <a href="https://myaccount.google.com/connections" rel="noopener">
                Google Account, Third-party apps and services
              </a>
              . The app already hands the permission back after each import, so normally nothing is listed there.
            </li>
            <li>
              Ask a question or request a copy of your data:{" "}
              {CONTACT ? <a href={`mailto:${CONTACT}`}>{CONTACT}</a> : <a href={ISSUES} rel="noopener">open an issue on GitHub</a>}.
            </li>
          </ul>
          <p>
            The legal basis for this processing is your request to use the service (Article 6(1)(b) of the GDPR). If you
            live in the European Union you also have the right to complain to your data protection authority.
          </p>

          <h2>Cookies</h2>
          <p>
            The app sets one kind of cookie of its own: the one that keeps you signed in. Cloudflare&apos;s check and
            YouTube&apos;s player may set their own, as described above.
          </p>

          <h2>Running your own copy</h2>
          <p>
            The app is open source. If you use a copy that someone else runs, that person is responsible for your data
            there, and this page describes only the copy at this address.
          </p>
        </Prose>
      </PageShell>
      <SiteFooter />
    </>
  );
}
