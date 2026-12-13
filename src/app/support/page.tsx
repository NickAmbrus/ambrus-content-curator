import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { Card, PageShell, PageTitle } from "@/components/ui";
import { DONATE_URL } from "@/lib/env";

export const metadata: Metadata = { title: "Support this project" };

/**
 * The donation page. It exists only when a donation address is set
 * (NEXT_PUBLIC_DONATE_URL). The payment itself happens on that service,
 * so this app never sees a card or a bank detail.
 */
export default function SupportPage() {
  if (!DONATE_URL) notFound();
  const host = new URL(DONATE_URL).hostname.replace(/^www\./, "");
  return (
    <>
      <SiteHeader />
      <PageShell>
        <PageTitle>Support this project</PageTitle>
        <Card>
          <p>
            Curator is free. It has no ads, sells nothing and keeps no data to sell. The code is open for anyone to read and to
            host themselves.
          </p>
          <p className="mt-3">
            Running it costs a little each month. If it is useful to you and you would like to chip in, you can. A donation
            unlocks nothing, and everything stays free either way.
          </p>
          <div className="mt-5">
            <a
              href={DONATE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-accent px-5 font-semibold text-white hover:opacity-90"
            >
              Donate
            </a>
          </div>
          <p className="mt-3 text-sm text-muted">Opens {host} in a new tab. The payment is handled there.</p>
        </Card>
      </PageShell>
      <SiteFooter />
    </>
  );
}
