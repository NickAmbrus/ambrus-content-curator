import Link from "next/link";
import { LoginForm } from "@/components/auth/LoginForm";
import { HeaderLink, SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { Card, LinkButton, Notice, PageShell } from "@/components/ui";
import { TURNSTILE_SITE_KEY, hasSupabase } from "@/lib/env";
import { googleConfigured } from "@/lib/google";

const STEPS = [
  { title: "Choose your channels", text: "Paste your YouTube subscriptions in one go, or add channels one by one." },
  { title: "Pick your times", text: "Once, twice or three times a day. New videos wait quietly until then." },
  { title: "Read it, then you're done", text: "A few short pages, newest first. The last page ends the digest." },
];

const NEVER = [
  "No recommendations picked by an algorithm",
  "No infinite scroll",
  "No autoplay and no up-next",
  "No ads, no tracking, no selling of data",
];

export default async function LandingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  return (
    <>
      <SiteHeader>
        <HeaderLink href="/demo">Demo</HeaderLink>
        <HeaderLink href="/login">Sign in</HeaderLink>
      </SiteHeader>
      <PageShell width="lg">
        {sp.deleted === "1" ? (
          <div className="mb-6">
            <Notice>Your account and everything stored about you were deleted.</Notice>
          </div>
        ) : null}

        <section className="pt-4 sm:pt-10">
          <p className="text-sm font-medium uppercase tracking-wide text-muted">Ambrus Content Curator</p>
          <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            Your channels, on your schedule. Then it ends.
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">
            A short digest of the YouTube channels you choose, delivered at the times you decide. You read a few pages,
            watch what you want, and you are done for the day.
          </p>
        </section>

        <section className="mt-8 grid gap-6 sm:grid-cols-2">
          <Card>
            <h2 className="text-lg font-semibold">Get your own digest</h2>
            <p className="mb-4 mt-1 text-sm text-muted">Free. Enter your email and we send a 6-digit code to sign in.</p>
            {hasSupabase() ? (
              <LoginForm siteKey={TURNSTILE_SITE_KEY} source="landing" cta="Get started" />
            ) : (
              <Notice>Sign-up is not set up on this copy of the app. The demo works without it.</Notice>
            )}
            <p className="mt-4 text-xs text-muted">
              Your email is used to sign you in and, if you want, to tell you a digest is ready. Nothing else. See the{" "}
              <Link href="/privacy" className="underline">
                privacy page
              </Link>
              .
            </p>
          </Card>
          <div className="flex flex-col gap-8">
            <div>
              <h2 className="text-lg font-semibold">See it first</h2>
              <p className="mt-1 text-muted">The demo is a real digest with sample videos. No account needed.</p>
              <div className="mt-4">
                <LinkButton href="/demo" variant="secondary">
                  Try the demo
                </LinkButton>
              </div>
            </div>
            <ul className="space-y-2 text-sm">
              {NEVER.map((n) => (
                <li key={n} className="flex gap-2">
                  <span aria-hidden className="text-muted">
                    ×
                  </span>
                  {n}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mt-14">
          <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
          <ol className="mt-5 grid gap-4 sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="rounded-2xl border border-line p-5">
                <p className="text-sm text-muted">Step {i + 1}</p>
                <p className="mt-1 font-semibold">{s.title}</p>
                <p className="mt-1 text-sm text-muted">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-14 grid gap-8 sm:grid-cols-2">
          <div>
            <h2 className="text-xl font-semibold">Works like an app</h2>
            <p className="mt-2 text-muted">
              Add it to your phone&apos;s home screen and it tells you when a digest is ready, by notification or by email.
              You can set a daily time limit and hide Shorts.
            </p>
          </div>
          <div>
            <h2 className="text-xl font-semibold">You set the goal</h2>
            <p className="mt-2 text-muted">
              Tell the feed what it is for: teach me, entertain me, keep me company, or a quick scroll. Each goal is a
              fixed rule you can read in full. A few labelled suggestions come along, and one switch turns them off.
            </p>
          </div>
          <div>
            <h2 className="text-xl font-semibold">Free and open</h2>
            <p className="mt-2 text-muted">
              The whole app is open source under the MIT licence. You can read the code or run your own copy.{" "}
              <a href="https://github.com/NickAmbrus/ambrus-content-curator" rel="noopener" className="underline">
                View it on GitHub
              </a>
              .
            </p>
          </div>
          <div>
            <h2 className="text-xl font-semibold">Honest limits</h2>
            <p className="mt-2 text-muted">
              It covers YouTube. Videos play in YouTube&apos;s own player, so YouTube&apos;s ads can still appear. Reddit is
              offered as plain links, because Reddit no longer lets new apps read posts.
            </p>
          </div>
          {googleConfigured() ? (
            <div className="sm:col-span-2">
              <h2 className="text-xl font-semibold">Connecting YouTube is optional</h2>
              <p className="mt-2 text-muted">
                In Settings you can press &quot;Import my YouTube subscriptions&quot;. Google then asks you to let Ambrus Content
                Curator view your YouTube account. The app reads the list of channels you subscribe to once, follows those
                channels here, and hands the permission back to Google right away. It changes nothing on YouTube and keeps no
                Google token. The{" "}
                <Link href="/privacy" className="underline">
                  privacy page
                </Link>{" "}
                has the details.
              </p>
            </div>
          ) : null}
        </section>

        <p className="mt-14 text-xs text-muted">
          This is an independent project. It is not affiliated with or endorsed by YouTube, Google or Reddit.
        </p>
      </PageShell>
      <SiteFooter />
    </>
  );
}
