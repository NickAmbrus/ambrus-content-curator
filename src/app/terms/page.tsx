import type { Metadata } from "next";
import { YOUTUBE_TERMS_URL } from "@/adapters/youtube";
import { Prose } from "@/components/Prose";
import { HeaderLink, SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { PageShell, PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <>
      <SiteHeader>
        <HeaderLink href="/demo">Demo</HeaderLink>
        <HeaderLink href="/login">Sign in</HeaderLink>
      </SiteHeader>
      <PageShell width="lg">
        <PageTitle sub="Last updated 12 December 2026">Terms of use</PageTitle>
        <Prose>
          <p>
            Ambrus Content Curator is a free, non-commercial project run by Nick Ambrus. By using it you agree to these
            terms.
          </p>
          <h2>The service</h2>
          <p>
            The app collects new videos from the YouTube channels you choose and shows them to you as a digest at the
            times you set. It is offered free of charge, without advertising of its own.
          </p>
          <h2>YouTube</h2>
          <p>
            The app uses YouTube API Services and YouTube&apos;s embedded player. By using the app you agree to be bound by
            the{" "}
            <a href={YOUTUBE_TERMS_URL} rel="noopener">
              YouTube Terms of Service
            </a>
            . The videos belong to their owners. The app does not download, alter or block any part of YouTube, including
            its advertising.
          </p>
          <h2>Fair use of the service</h2>
          <ul>
            <li>Use it for yourself. Do not use it to collect data in bulk or to overload it.</li>
            <li>Do not try to get around its limits or its security.</li>
            <li>One account per person is enough.</li>
          </ul>
          <h2>No guarantee</h2>
          <p>
            The service is provided as it is. It depends on free plans of other companies and on YouTube, so a digest can
            be late or missing, and the service can change or end. As far as the law allows, there is no liability for
            damage that results from using it.
          </p>
          <h2>Ending</h2>
          <p>
            You can delete your account at any time in Settings. Accounts that abuse the service can be removed.
          </p>
          <h2>Changes</h2>
          <p>If these terms change, the date at the top changes with them.</p>
          <h2>Licence</h2>
          <p>
            The app&apos;s code is open source under the MIT licence. The name YouTube is a trademark of Google LLC. This
            project is not affiliated with or endorsed by YouTube, Google or Reddit.
          </p>
        </Prose>
      </PageShell>
      <SiteFooter />
    </>
  );
}
