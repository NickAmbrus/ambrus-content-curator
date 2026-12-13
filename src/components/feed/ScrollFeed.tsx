"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PLAYER_HOST, PLAYER_VARS } from "@/adapters/youtube";
import { loadApi, type YTPlayer } from "@/components/player/Player";

export interface ScrollItem {
  position: number;
  videoId: string;
  title: string;
  sourceTitle: string;
  /** Shorts are upright; everything else is a wide picture. */
  upright: boolean;
  href: string;
}

/**
 * One page of a digest as a column to scroll through. The video in the middle
 * of the screen plays and every other one is paused. The page still ends: after
 * the last video comes the button to the next page.
 *
 * Videos start silent, because browsers refuse to start a video with sound
 * unless the reader pressed something first. "Turn sound on" is that press.
 */
export function ScrollFeed({ items, onStarted }: { items: ScrollItem[]; onStarted?: (position: number) => void }) {
  const [sound, setSound] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [met, setMet] = useState<ReadonlySet<number>>(new Set());
  const boxes = useRef(new Map<number, HTMLElement>());

  useEffect(() => {
    const ratios = new Map<number, number>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) ratios.set(Number((e.target as HTMLElement).dataset.position), e.intersectionRatio);
        let best: number | null = null;
        let bestRatio = 0.6;
        for (const [position, ratio] of ratios) {
          if (ratio > bestRatio) {
            best = position;
            bestRatio = ratio;
          }
        }
        setActive(best);
        // A player is only built once its box has come near the screen.
        setMet((before) => {
          const near = [...ratios].filter(([, r]) => r > 0).map(([p]) => p);
          return near.every((p) => before.has(p)) ? before : new Set([...before, ...near]);
        });
      },
      { threshold: [0, 0.3, 0.6, 0.8, 1], rootMargin: "300px 0px 300px 0px" },
    );
    for (const el of boxes.current.values()) io.observe(el);
    return () => io.disconnect();
  }, [items]);

  return (
    <ol className="flex flex-col gap-10">
      {items.map((item) => (
        <li key={item.position}>
          <div
            data-position={item.position}
            ref={(el) => {
              if (el) boxes.current.set(item.position, el);
              else boxes.current.delete(item.position);
            }}
          >
            <ScrollVideo item={item} build={met.has(item.position)} active={active === item.position} sound={sound} onStarted={onStarted} />
          </div>
          <div className="mt-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium leading-snug">{item.title}</p>
              <p className="mt-0.5 text-sm text-muted">{item.sourceTitle}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <button
                type="button"
                onClick={() => setSound((s) => !s)}
                aria-pressed={sound}
                className="inline-flex min-h-11 items-center rounded-xl border border-line bg-surface px-3 text-sm font-medium hover:bg-surface-2"
              >
                {sound ? "Turn sound off" : "Turn sound on"}
              </button>
              <Link href={item.href} className="inline-flex min-h-9 items-center text-sm text-muted underline">
                Open with controls
              </Link>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

function ScrollVideo({
  item,
  build,
  active,
  sound,
  onStarted,
}: {
  item: ScrollItem;
  build: boolean;
  active: boolean;
  sound: boolean;
  onStarted?: (position: number) => void;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const reported = useRef(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!build) return;
    let cancelled = false;
    const host = holder.current;
    if (!host) return;
    const target = document.createElement("div");
    host.appendChild(target);
    loadApi()
      .then((YT) => {
        if (cancelled) return;
        player.current = new YT.Player(target, {
          videoId: item.videoId,
          host: PLAYER_HOST,
          width: "100%",
          height: "100%",
          // YouTube's own controls here: this column has none of its own.
          playerVars: { ...PLAYER_VARS, controls: 1, origin: window.location.origin },
          events: {
            onReady: () => {
              if (cancelled) return;
              player.current?.getIframe().setAttribute("title", item.title);
              setReady(true);
            },
            onStateChange: (e) => {
              if (e.data === 1 && !reported.current) {
                reported.current = true;
                onStarted?.(item.position);
              }
            },
          },
        });
      })
      .catch(() => {
        /* the box stays black; "Open with controls" still works */
      });
    return () => {
      cancelled = true;
      try {
        player.current?.destroy();
      } catch {
        /* already gone */
      }
      player.current = null;
      setReady(false);
      host.replaceChildren();
    };
    // The video of a card never changes; the callback is stable enough to leave out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [build, item.videoId]);

  useEffect(() => {
    const p = player.current;
    if (!p || !ready) return;
    if (active) {
      if (sound) p.unMute();
      else p.mute();
      p.playVideo();
    } else {
      p.pauseVideo();
    }
  }, [active, ready, sound]);

  return (
    <div
      ref={holder}
      className={`overflow-hidden rounded-xl bg-black [&>iframe]:h-full [&>iframe]:w-full ${
        item.upright ? "mx-auto aspect-[9/16] h-[min(76vh,680px)] min-h-[360px] max-w-full" : "aspect-video w-full min-w-[200px]"
      }`}
    />
  );
}
