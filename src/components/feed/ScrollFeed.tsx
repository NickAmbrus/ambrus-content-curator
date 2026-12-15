"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PLAYER_HOST, PLAYER_VARS } from "@/adapters/youtube";
import { loadApi, type YTPlayer } from "@/components/player/Player";
import { useVideoClicks } from "@/components/player/useVideoClicks";
import { LinkSpinner } from "@/components/ui/pending";

export interface ScrollItem {
  position: number;
  videoId: string;
  title: string;
  sourceTitle: string;
  /** The channel's page inside the app, when the channel is known. */
  channelHref?: string;
  /** Shorts are upright; everything else is a wide picture. */
  upright: boolean;
  href: string;
}

/**
 * One page of a digest as a column to scroll through. The video in the middle
 * of the screen plays and every other one is paused. The page still ends: after
 * the last video comes the button to the next page.
 *
 * Sound is on from the start, and one button above the column switches it for every video.
 * Some browsers (phones above all) refuse to start a video with sound before the reader has
 * pressed something. There the videos start silent and the button says so. One press turns
 * the sound on for the rest of the page. The choice is remembered on this device.
 *
 * A video the reader has scrolled past does not start again by itself when it comes back
 * into view. Its own play button still works.
 */
const SOUND_KEY = "curator.scroll.sound";

export function ScrollFeed({ items, onStarted }: { items: ScrollItem[]; onStarted?: (position: number) => void }) {
  const [sound, setSound] = useState(true);
  /** The browser refused to start a video with sound. */
  const [refused, setRefused] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [met, setMet] = useState<ReadonlySet<number>>(new Set());
  /** Videos that had their turn in the middle of the screen and were left. They do not start by themselves again. */
  const [passed, setPassed] = useState<ReadonlySet<number>>(new Set());
  const lastActive = useRef<number | null>(null);
  const boxes = useRef(new Map<number, HTMLElement>());

  useEffect(() => {
    try {
      // The stored choice is only known in the browser, after the first drawing.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (window.localStorage.getItem(SOUND_KEY) === "off") setSound(false);
    } catch {
      /* private mode: sound stays on */
    }
  }, []);

  useEffect(() => {
    // A video counts as passed once another one has taken the middle of the screen.
    // A small move that leaves no video in the middle changes nothing.
    if (active == null) return;
    const before = lastActive.current;
    lastActive.current = active;
    if (before != null && before !== active) setPassed((set) => (set.has(before) ? set : new Set([...set, before])));
  }, [active]);

  const switchSound = () => {
    const next = !sound;
    setSound(next);
    setRefused(false);
    try {
      window.localStorage.setItem(SOUND_KEY, next ? "on" : "off");
    } catch {
      /* not stored; the choice holds for this page */
    }
  };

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

  // A click on a Short moves the keyboard into YouTube's frame. The page takes it back, so the keys below keep working.
  useVideoClicks();

  // As in YouTube's Shorts: the down and up arrows (or J and K) go to the next and the previous Short, M switches the sound.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName ?? "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el?.isContentEditable || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (key === "m") {
        e.preventDefault();
        switchSound();
        return;
      }
      const step = key === "ArrowDown" || key === "j" ? 1 : key === "ArrowUp" || key === "k" ? -1 : 0;
      if (step === 0) return;
      const order = items.map((i) => i.position);
      const at = active == null ? (step > 0 ? -1 : order.length) : order.indexOf(active);
      const target = boxes.current.get(order[Math.max(0, Math.min(order.length - 1, at + step))]);
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <>
      <div className="sticky top-2 z-10 mb-4 flex justify-end sm:top-16">
        <button
          type="button"
          onClick={switchSound}
          aria-pressed={sound}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-medium shadow-sm hover:bg-surface-2"
        >
          {sound ? "Sound is on. Turn sound off" : refused ? "Your browser started without sound. Turn sound on" : "Sound is off. Turn sound on"}
        </button>
      </div>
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
            <ScrollVideo
              item={item}
              build={met.has(item.position)}
              active={active === item.position}
              autoplay={!passed.has(item.position)}
              sound={sound}
              onRefused={() => {
                setSound(false);
                setRefused(true);
              }}
              onStarted={onStarted}
            />
          </div>
          <div className="mt-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium leading-snug">{item.title}</p>
              {item.channelHref && item.sourceTitle ? (
                <Link href={item.channelHref} className="inline-flex min-h-11 items-center gap-2 text-sm text-muted underline" aria-label={`${item.sourceTitle}: open the channel`}>
                  {item.sourceTitle}
                  <LinkSpinner className="size-4" />
                </Link>
              ) : (
                <p className="mt-0.5 text-sm text-muted">{item.sourceTitle}</p>
              )}
            </div>
            <Link href={item.href} className="inline-flex min-h-11 shrink-0 items-center text-sm text-muted underline">
              Open with controls
            </Link>
          </div>
        </li>
      ))}
      </ol>
    </>
  );
}

function ScrollVideo({
  item,
  build,
  active,
  autoplay,
  sound,
  onRefused,
  onStarted,
}: {
  item: ScrollItem;
  build: boolean;
  active: boolean;
  /** False for a video the reader already scrolled past: it stays paused until they press play. */
  autoplay: boolean;
  sound: boolean;
  /** The browser did not start the video with sound. */
  onRefused: () => void;
  onStarted?: (position: number) => void;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const reported = useRef(false);
  /** YouTube's player state: 1 playing, 3 loading. */
  const playerState = useRef(-1);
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
              playerState.current = e.data;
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
    if (!active) {
      p.pauseVideo();
      return;
    }
    if (sound) p.unMute();
    else p.mute();
    // A video that already had its turn keeps its state: the sound follows the button, and it only plays when the reader presses play.
    if (!autoplay) return;
    p.playVideo();
    if (!sound) return;
    // A browser that refuses sound without a press leaves the video standing. Then it starts silent instead.
    const check = window.setTimeout(() => {
      if (playerState.current !== 1 && playerState.current !== 3) onRefused();
    }, 2500);
    return () => window.clearTimeout(check);
    // `autoplay` is read when the video becomes the one in the middle. A change of it alone must not restart anything.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
