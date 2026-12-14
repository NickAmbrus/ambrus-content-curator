import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { followChannel } from "@/app/(app)/actions";
import { VideoCard } from "@/components/feed/VideoCard";
import { Card, LinkButton, Notice, PageShell } from "@/components/ui";
import { LinkSpinner, SubmitButton } from "@/components/ui/pending";
import { backLabel, backPath, CHANNEL_LISTS, channelLinks, channelList, channelVideos, isChannelId, linkParts, subscribersLabel, youtubeChannelUrl } from "@/core/search";
import { channelView } from "@/lib/search";
import { createClient, requireOnboarded } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Channel" };

const FLASH: Record<string, string> = {
  followed: "You follow this channel now. Its videos come with your next digests.",
  follow: "Following did not work. Please try again.",
  follow_limit: "Following did not work. You may have reached 150 channels or today's limit.",
};

/**
 * A channel inside the app: name, picture, about text and the 12 newest long videos.
 * Shorts and live streams load only when chosen. The full profile stays on YouTube,
 * one button away. A fresh page costs 3 units of YouTube's daily allowance, a fresh
 * extra list 2. Both are stored for a day.
 */
export default async function ChannelPage({
  params,
  searchParams,
}: {
  params: Promise<{ channelId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { channelId } = await params;
  const sp = await searchParams;
  const typed = (typeof sp.q === "string" ? sp.q : "").replace(/\s+/g, " ").trim().slice(0, 80);
  // Opened from a video: Back returns there. Otherwise it returns to the search.
  const from = backPath(sp.b);
  const backHref = from ?? (typed ? `/search?q=${encodeURIComponent(typed)}` : "/search");
  const backText = from ? backLabel(from) : "Back to the search";
  if (!isChannelId(channelId)) redirect("/search");
  const { profile } = await requireOnboarded();
  const supabase = await createClient();
  const now = new Date();
  const flash = typeof sp.ok === "string" ? FLASH[sp.ok] : typeof sp.err === "string" ? FLASH[sp.err] : undefined;

  const list = channelList(sp.show);
  const part = CHANNEL_LISTS.find((l) => l.value === list) ?? CHANNEL_LISTS[0];
  const answer = await channelView(supabase, channelId, list);
  if (!answer.ok) {
    return (
      <PageShell>
        <Card className="text-center">
          <p className="text-lg font-semibold">{answer.reason === "notfound" ? "Channel not found" : "The channel could not be loaded"}</p>
          <p className="mt-1 text-muted">
            {answer.reason === "limit"
              ? "Today's allowance for opening new channels is used up. It comes back tomorrow morning."
              : answer.reason === "notfound"
                ? "YouTube has no channel at this address."
                : "YouTube did not answer just now. Please try again in a few minutes."}
          </p>
          <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row">
            <LinkButton href={youtubeChannelUrl(channelId)} variant="secondary">
              See the channel on YouTube
            </LinkButton>
            <LinkButton href={backHref} variant="quiet">
              {backText}
            </LinkButton>
          </div>
        </Card>
      </PageShell>
    );
  }

  const { channel } = answer;
  const videos = channelVideos(answer.videos);
  const listHref = (value: string) => {
    const query = new URLSearchParams({ ...(value === "videos" ? {} : { show: value }), ...(typed ? { q: typed } : {}), ...(from ? { b: from } : {}) }).toString();
    return `/c/${channel.id}${query ? `?${query}` : ""}`;
  };
  const { data: source } = await supabase.from("sources").select("id").eq("kind", "youtube_channel").eq("external_id", channelId).maybeSingle();
  const { data: follow } = source
    ? await supabase.from("follows").select("source_id").eq("user_id", profile.user_id).eq("source_id", source.id).maybeSingle()
    : { data: null };
  const subscribers = subscribersLabel(channel.subscribers);
  const links = channelLinks(channel.description);

  return (
    <PageShell>
      {flash ? (
        <div className="mb-5" role="status">
          <Notice>{flash}</Notice>
        </div>
      ) : null}

      <header className="flex items-center gap-4">
        {channel.thumbnail ? (
          // Plain img on purpose: the picture comes straight from YouTube.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={channel.thumbnail} alt="" width={88} height={88} referrerPolicy="no-referrer" className="h-20 w-20 shrink-0 rounded-full bg-surface-2 object-cover sm:h-22 sm:w-22" />
        ) : (
          <span className="h-20 w-20 shrink-0 rounded-full bg-surface-2" aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-semibold">{channel.title}</h1>
          <p className="truncate text-sm text-muted">{[channel.handle, subscribers].filter(Boolean).join(" · ") || "YouTube channel"}</p>
        </div>
      </header>

      <div className="mt-4">
        {follow ? (
          <p className="inline-flex min-h-12 items-center rounded-xl border border-line bg-surface px-4 text-sm text-muted">You follow this channel</p>
        ) : (
          <form action={followChannel}>
            <input type="hidden" name="channel_id" value={channel.id} />
            <input type="hidden" name="q" value={typed} />
            <input type="hidden" name="b" value={from ?? ""} />
            <SubmitButton pendingLabel="Following">Follow this channel</SubmitButton>
          </form>
        )}
      </div>

      {channel.description ? (
        <details open className="mt-5 rounded-xl border border-line bg-surface">
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-medium">About</summary>
          <p className="whitespace-pre-line break-words border-t border-line px-4 py-3 text-sm text-muted">
            {linkParts(channel.description).map((part, i) =>
              part.href ? (
                <a key={i} href={part.href} target="_blank" rel="noopener noreferrer nofollow" className="text-text underline">
                  {part.text}
                </a>
              ) : (
                part.text
              ),
            )}
          </p>
          {links.length > 0 ? (
            <div className="border-t border-line px-4 py-3">
              <p className="text-sm font-medium">Links</p>
              <ul className="mt-1 flex flex-col">
                {links.map((link) => (
                  <li key={link.href}>
                    <a href={link.href} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center break-all text-sm underline">
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </details>
      ) : null}

      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Kind of videos">
        {CHANNEL_LISTS.map((l) => (
          <Link
            key={l.value}
            href={listHref(l.value)}
            scroll={false}
            aria-current={l.value === list ? "page" : undefined}
            className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium ${
              l.value === list ? "border-accent bg-accent text-white" : "border-line bg-surface hover:bg-surface-2"
            }`}
          >
            <LinkSpinner className="size-4" />
            {l.label}
          </Link>
        ))}
      </nav>
      <p className="mb-3 mt-4 text-sm text-muted">{videos.length > 0 ? `The ${videos.length} newest ${part.some}` : part.none}</p>
      <ol className="flex flex-col gap-3">
        {videos.map((v, position) => (
          <VideoCard
            key={v.id}
            now={now}
            item={{
              position,
              kind: "youtube_video",
              externalId: v.id,
              title: v.title,
              sourceTitle: v.channel || channel.title,
              publishedAt: v.publishedAt,
              durationSeconds: v.duration,
              isShort: v.isShort,
              reason: "following",
              opened: false,
              href: `/y/${v.id}?c=${channel.id}${list === "videos" ? "" : `&show=${list}`}${typed ? `&q=${encodeURIComponent(typed)}` : ""}`,
            }}
          />
        ))}
      </ol>

      <nav className="mt-6 flex flex-col gap-3" aria-label="More">
        <LinkButton href={youtubeChannelUrl(channel.id)} full>
          See the full profile on YouTube
        </LinkButton>
        <LinkButton href={backHref} variant="quiet" full>
          {backText}
        </LinkButton>
      </nav>
      <p className="mt-8 text-center text-xs text-muted">Channel details and videos from YouTube.</p>
    </PageShell>
  );
}
