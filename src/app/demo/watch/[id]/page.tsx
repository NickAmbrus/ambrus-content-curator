import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDemoVideo } from "@/adapters/demo";
import { WatchView } from "@/components/player/WatchView";
import { HeaderLink, SiteHeader } from "@/components/SiteHeader";
import { PageShell } from "@/components/ui";
import { parsePage } from "@/core/paging";

export const metadata: Metadata = { title: "Demo video" };

export default async function DemoWatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const video = getDemoVideo(id);
  if (!video) notFound();
  const back = `/demo?p=${parsePage(sp.p)}${sp.shorts === "1" ? "&shorts=1" : ""}`;

  return (
    <>
      <SiteHeader homeHref="/demo">
        <HeaderLink href={back}>Back</HeaderLink>
      </SiteHeader>
      <PageShell width="lg">
        <WatchView
          videoId={video.id}
          title={video.title}
          sourceTitle={video.channel}
          durationSeconds={video.seconds}
          backHref={back}
          backLabel="Back to the digest"
          now={new Date()}
        />
      </PageShell>
    </>
  );
}
