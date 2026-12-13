import type { Metadata } from "next";
import Link from "next/link";
import { getDemoFeed } from "@/adapters/demo";
import { FeedView } from "@/components/feed/FeedView";
import { HeaderLink, SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { LinkButton, Notice, PageShell, PageTitle } from "@/components/ui";
import { parsePage } from "@/core/paging";

export const metadata: Metadata = {
  title: "Demo",
  description: "Try a sample digest: a few short pages, then it ends.",
};

export default async function DemoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const showShorts = sp.shorts === "1";
  const now = new Date();
  const feed = getDemoFeed({ page: parsePage(sp.p), showShorts, now });
  const q = (page: number, shorts = showShorts) => `/demo?p=${page}${shorts ? "&shorts=1" : ""}`;

  return (
    <>
      <SiteHeader>
        <HeaderLink href="/">About</HeaderLink>
        <HeaderLink href="/login">Sign in</HeaderLink>
      </SiteHeader>
      <PageShell>
        <PageTitle sub="A sample digest. Real ones contain the channels you choose.">This evening&apos;s digest</PageTitle>

        <div className="mb-5">
          <Notice>
            <p>
              Demo data: open movies by the Blender Foundation. Shorts are{" "}
              <strong>{showShorts ? "shown" : "hidden"}</strong>.{" "}
              <Link href={q(1, !showShorts)} className="underline">
                {showShorts ? "Hide Shorts" : "Show Shorts"}
              </Link>
            </p>
          </Notice>
        </div>

        <FeedView
          items={feed.items}
          page={feed.page}
          total={feed.total}
          now={now}
          hrefForPage={(p) => q(p)}
          summary={`Page ${feed.page.page} of ${feed.page.pageCount} · ${feed.total} videos in this digest`}
          doneNote="In the real app the next digest arrives at the time you chose, and not before."
          doneAction={<LinkButton href="/">Get your own digest</LinkButton>}
        />
      </PageShell>
      <SiteFooter />
    </>
  );
}
