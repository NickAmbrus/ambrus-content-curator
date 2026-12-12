import Link from "next/link";
import { LoginForm } from "@/components/auth/LoginForm";
import { HeaderLink, SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { Card, LinkButton, Notice, PageShell } from "@/components/ui";
import { TURNSTILE_SITE_KEY, hasSupabase } from "@/lib/env";

const STEPS = [
  { title: "Choose your channels", text: "Paste the YouTube channels you care about. Nothing else gets in unless you ask for it." },
  { title: "Pick your times", text: "Once, twice or three times a day. New videos wait quietly until then." },
  { title: "Read it, then you're done", text: "A few short pages, newest first. The last page says so, and there is nothing more to load." },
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
          <div className="flex flex-col justify-between gap-6">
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
            <h2 className="text-xl font-semibold">Suggestions only if you ask</h2>
            <p className="mt-2 text-muted">
              By default you see only what you follow. You can allow a small, labelled share of suggestions from topics you
              pick, and switch it off again any time.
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
        </section>

        <p className="mt-14 text-xs text-muted">
          This is an independent project. It is not affiliated with or endorsed by YouTube, Google or Reddit.
        </p>
      </PageShell>
      <SiteFooter />
    </>
  );
}
