"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { PLAYER_HOST, PLAYER_VARS, watchUrl } from "@/adapters/youtube";
import { LinkButton } from "@/components/ui";
import type { Chapter } from "@/core/types";
import { formatDuration } from "@/lib/format";

/* The small part of YouTube's IFrame Player API this component uses. */
interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  getCurrentTime(): number;
  getDuration(): number;
  setPlaybackRate(rate: number): void;
  getIframe(): HTMLIFrameElement;
  destroy(): void;
}
interface YTNamespace {
  Player: new (
    el: HTMLElement,
    opts: {
      videoId: string;
      host?: string;
      width?: string;
      height?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (e: { data: number }) => void;
        onError?: (e: { data: number }) => void;
      };
    },
  ) => YTPlayer;
}
declare global {
  interface Window {
    YT?: YTNamespace & { loaded?: number };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTNamespace> | null = null;
function loadApi(): Promise<YTNamespace> {
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve(window.YT!);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    s.onerror = () => {
      apiPromise = null;
      reject(new Error("The YouTube player could not be loaded."));
    };
    document.head.appendChild(s);
  });
  return apiPromise;
}

type Status = "loading" | "ready" | "playing" | "paused" | "buffering" | "ended" | "error";

const ERRORS: Record<number, string> = {
  2: "This video link is not valid.",
  5: "This video cannot be played in this browser.",
  100: "This video was removed or made private.",
  101: "The owner of this video does not allow it to be played outside YouTube.",
  150: "The owner of this video does not allow it to be played outside YouTube.",
  153: "YouTube refused to play the video here.",
};

const RATES = [1, 1.25, 1.5, 1.75, 2];
const RATE_KEY = "curator.speed";

function storedRate(): number {
  try {
    const r = Number(window.localStorage.getItem(RATE_KEY));
    return RATES.includes(r) ? r : 1;
  } catch {
    return 1;
  }
}

/* Icons for the control bar. Drawn here so the app loads no icon library. */
const ICONS = {
  play: "M8 5.1v13.8a.6.6 0 0 0 .9.5l11-6.9a.6.6 0 0 0 0-1L8.9 4.6a.6.6 0 0 0-.9.5Z",
  pause: "M6.5 5h3.2c.3 0 .5.2.5.5v13c0 .3-.2.5-.5.5H6.5a.5.5 0 0 1-.5-.5v-13c0-.3.2-.5.5-.5Zm7.8 0h3.2c.3 0 .5.2.5.5v13c0 .3-.2.5-.5.5h-3.2a.5.5 0 0 1-.5-.5v-13c0-.3.2-.5.5-.5Z",
  replay: "M12 5V2.2a.4.4 0 0 0-.7-.3L7.2 5.6a.5.5 0 0 0 0 .8l4.1 3.7a.4.4 0 0 0 .7-.3V7a6 6 0 1 1-6 6.4.9.9 0 0 0-1-.9c-.6 0-1 .5-1 1A8 8 0 1 0 12 5Z",
  sound: "M3.5 9.5h3.2l4.6-4.1a.5.5 0 0 1 .8.4v12.4a.5.5 0 0 1-.8.4l-4.6-4.1H3.5a.5.5 0 0 1-.5-.5v-4c0-.3.2-.5.5-.5Zm11.6-1.7c1.6.8 2.7 2.4 2.7 4.2s-1.1 3.4-2.7 4.2V7.8Zm0-3.5a8 8 0 0 1 0 15.4v-2.1a6 6 0 0 0 0-11.2V4.3Z",
  muted: "M3.5 9.5h3.2l4.6-4.1a.5.5 0 0 1 .8.4v12.4a.5.5 0 0 1-.8.4l-4.6-4.1H3.5a.5.5 0 0 1-.5-.5v-4c0-.3.2-.5.5-.5Zm17.2-.3-1.4-1.4L17 10.1l-2.3-2.3-1.4 1.4 2.3 2.3-2.3 2.3 1.4 1.4 2.3-2.3 2.3 2.3 1.4-1.4-2.3-2.3 2.3-2.3Z",
  full: "M5 5h5.5v2H7v3.5H5V5Zm8.5 0H19v5.5h-2V7h-3.5V5ZM5 13.5h2V17h3.5v2H5v-5.5Zm12 0h2V19h-5.5v-2H17v-3.5Z",
} as const;

function Icon({ name, flip = false }: { name: keyof typeof ICONS; flip?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <path d={ICONS[name]} fill="currentColor" />
    </svg>
  );
}

const barButton =
  "inline-flex h-11 min-w-11 items-center justify-center rounded-lg px-2 text-white hover:bg-white/15 disabled:opacity-40 disabled:pointer-events-none";

/**
 * YouTube's own player with the app's controls underneath it.
 *
 * Rules this component follows:
 *  - nothing is ever drawn on top of the player, and it is never smaller than 200 by 200 pixels
 *  - a video starts only when the reader starts it
 *  - when a video ends the player returns to its start picture and the app shows its own
 *    end card below the player, with no suggestions
 *
 * The control bar follows the layout people know from YouTube's own player: play, skip,
 * sound and the time on the left, full screen on the right. Speed is one press: every
 * speed has its own button. Chapters, when the video has them, are listed at the bottom.
 */
export function Player({
  videoId,
  title,
  backHref,
  backLabel,
  chapters,
  children,
}: {
  videoId: string;
  title: string;
  backHref: string;
  backLabel: string;
  chapters?: Chapter[] | null;
  /** Shown between the controls and the chapter list: the title and the way back. */
  children?: ReactNode;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [dragging, setDragging] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [tapHint, setTapHint] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const statusRef = useRef<Status>("loading");
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    let cancelled = false;
    const host = holder.current;
    if (!host) return;
    setCanFullscreen(typeof document !== "undefined" && !!document.fullscreenEnabled);
    const target = document.createElement("div");
    host.appendChild(target);

    loadApi()
      .then((YT) => {
        if (cancelled) return;
        player.current = new YT.Player(target, {
          videoId,
          host: PLAYER_HOST,
          width: "100%",
          height: "100%",
          playerVars: { ...PLAYER_VARS, origin: window.location.origin },
          events: {
            onReady: () => {
              if (cancelled) return;
              const p = player.current!;
              p.getIframe().setAttribute("title", title);
              setDuration(p.getDuration() || 0);
              setMuted(p.isMuted());
              const wanted = storedRate();
              setRate(wanted);
              if (wanted !== 1) p.setPlaybackRate(wanted);
              setStatus("ready");
            },
            onStateChange: (e) => {
              if (cancelled) return;
              const p = player.current;
              if (!p) return;
              if (e.data === 1) {
                // A speed chosen before the first play only takes hold once the video runs.
                const wanted = storedRate();
                if (wanted !== 1) p.setPlaybackRate(wanted);
                setTapHint(false);
                setDuration(p.getDuration() || 0);
                setStatus("playing");
              } else if (e.data === 2) setStatus("paused");
              else if (e.data === 3) setStatus("buffering");
              else if (e.data === 0) {
                // Return to the start picture so YouTube's end screen is never shown,
                // then show the app's own end card below the player.
                p.stopVideo();
                setTime(0);
                setStatus("ended");
              }
            },
            onError: (e) => {
              if (cancelled) return;
              setError(ERRORS[e.data] ?? "This video could not be played.");
              setStatus("error");
            },
          },
        });
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setError(err.message);
        setStatus("error");
      });

    return () => {
      cancelled = true;
      try {
        player.current?.destroy();
      } catch {
        /* the iframe is already gone */
      }
      player.current = null;
      host.replaceChildren();
    };
  }, [videoId, title]);

  // Keep the time display moving while the video plays.
  useEffect(() => {
    if (status !== "playing" && status !== "buffering") return;
    const id = window.setInterval(() => {
      const p = player.current;
      if (p) setTime(p.getCurrentTime() || 0);
    }, 500);
    return () => window.clearInterval(id);
  }, [status]);

  const play = useCallback(() => {
    const p = player.current;
    if (!p) return;
    p.playVideo();
    // Some phones only start a video from a tap on the video itself.
    window.setTimeout(() => {
      const s = statusRef.current;
      if (s !== "playing" && s !== "buffering") setTapHint(true);
    }, 2500);
  }, []);

  const pause = useCallback(() => player.current?.pauseVideo(), []);

  const seekBy = useCallback((delta: number) => {
    const p = player.current;
    if (!p) return;
    const next = Math.max(0, Math.min((p.getDuration() || 0) - 1, (p.getCurrentTime() || 0) + delta));
    p.seekTo(next, true);
    setTime(next);
  }, []);

  const toggleMute = useCallback(() => {
    const p = player.current;
    if (!p) return;
    if (p.isMuted()) {
      p.unMute();
      setMuted(false);
    } else {
      p.mute();
      setMuted(true);
    }
  }, []);

  const fullscreen = useCallback(() => {
    const frame = player.current?.getIframe();
    frame?.requestFullscreen?.().catch(() => {});
  }, []);

  const chooseRate = useCallback((r: number) => {
    setRate(r);
    player.current?.setPlaybackRate(r);
    try {
      window.localStorage.setItem(RATE_KEY, String(r));
    } catch {
      /* private browsing: the choice lasts for this video only */
    }
  }, []);

  const jumpTo = useCallback((seconds: number) => {
    const p = player.current;
    if (!p) return;
    p.seekTo(seconds, true);
    setTime(seconds);
    const st = statusRef.current;
    if (st !== "playing" && st !== "buffering") p.playVideo();
  }, []);

  const commitDrag = () => {
    if (dragging == null) return;
    player.current?.seekTo(dragging, true);
    setTime(dragging);
    setDragging(null);
  };

  const isPlaying = status === "playing" || status === "buffering";
  const controlsReady = status !== "loading" && status !== "error";
  const shown = dragging ?? time;

  return (
    <div>
      {/* The player. Nothing may be positioned over this box. */}
      <div
        ref={holder}
        className={`aspect-video min-h-[200px] w-full min-w-[200px] overflow-hidden bg-black [&>iframe]:h-full [&>iframe]:w-full ${
          status === "error" ? "rounded-xl" : "rounded-t-xl"
        }`}
      />

      {status === "error" ? (
        <div className="mt-4 rounded-xl border border-line bg-surface p-4">
          <p className="font-medium">{error}</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <LinkButton href={watchUrl(videoId)} variant="secondary">
              Open on YouTube
            </LinkButton>
            <LinkButton href={backHref} variant="quiet">
              {backLabel}
            </LinkButton>
          </div>
        </div>
      ) : (
        <div className="rounded-b-xl bg-[#0f0f0f] px-2 pb-1 text-white sm:px-3" aria-label="Video controls" role="group">
          <input
            type="range"
            aria-label="Position in the video"
            min={0}
            max={Math.max(1, Math.floor(duration))}
            step={1}
            value={Math.min(Math.floor(shown), Math.max(1, Math.floor(duration)))}
            disabled={!controlsReady || duration === 0}
            onChange={(e) => setDragging(Number(e.target.value))}
            onPointerUp={commitDrag}
            onKeyUp={commitDrag}
            onBlur={commitDrag}
            className="player-range block h-8 w-full"
            style={{ "--played": `${duration > 0 ? Math.min(100, (shown / duration) * 100) : 0}%` } as CSSProperties}
          />
          <div className="flex flex-wrap items-center gap-x-1 gap-y-0">
            <button
              type="button"
              onClick={isPlaying ? pause : play}
              disabled={!controlsReady}
              aria-label={isPlaying ? "Pause" : status === "ended" ? "Watch again" : "Play"}
              className={barButton}
            >
              {status === "loading" ? (
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 animate-spin">
                  <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
                  <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                </svg>
              ) : (
                <Icon name={isPlaying ? "pause" : status === "ended" ? "replay" : "play"} />
              )}
            </button>
            <button type="button" onClick={() => seekBy(-10)} disabled={!controlsReady} aria-label="Back 10 seconds" className={barButton}>
              <Icon name="replay" />
              <span className="ml-0.5 text-xs font-semibold">10</span>
            </button>
            <button type="button" onClick={() => seekBy(10)} disabled={!controlsReady} aria-label="Forward 10 seconds" className={barButton}>
              <span className="mr-0.5 text-xs font-semibold">10</span>
              <Icon name="replay" flip />
            </button>
            <button
              type="button"
              onClick={toggleMute}
              disabled={!controlsReady}
              aria-pressed={muted}
              aria-label={muted ? "Turn sound on" : "Mute"}
              className={barButton}
            >
              <Icon name={muted ? "muted" : "sound"} />
            </button>
            <span className="px-2 font-mono text-sm tabular-nums text-white/90">
              {formatDuration(shown) ?? "0:00"} <span className="text-white/50">/</span> {formatDuration(duration) ?? "0:00"}
            </span>

            <span className="ml-auto flex items-center gap-1">
              <span className="flex items-center gap-0.5" role="group" aria-label="Playback speed">
                {RATES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => chooseRate(r)}
                    disabled={!controlsReady}
                    aria-pressed={rate === r}
                    aria-label={`Speed ${r} times`}
                    className={`inline-flex h-9 min-w-10 items-center justify-center rounded-md px-1.5 text-sm font-medium tabular-nums disabled:opacity-40 ${
                      rate === r ? "bg-white text-black" : "text-white/80 hover:bg-white/15"
                    }`}
                  >
                    {r}×
                  </button>
                ))}
              </span>
              {canFullscreen ? (
                <button type="button" onClick={fullscreen} disabled={!controlsReady} aria-label="Full screen" className={barButton}>
                  <Icon name="full" />
                </button>
              ) : null}
            </span>
          </div>
        </div>
      )}

      {tapHint && !isPlaying && status !== "error" ? (
        <p className="mt-3 text-sm text-muted" role="status">
          If nothing happens, tap the video itself once. Some phones only start a video that way.
        </p>
      ) : null}

      {status === "ended" ? (
        <div className="mt-5 rounded-2xl border border-line bg-surface p-5 text-center" role="status">
          <p className="text-lg font-semibold">Video finished</p>
          <div className="mt-4 flex justify-center">
            <LinkButton href={backHref}>{backLabel}</LinkButton>
          </div>
        </div>
      ) : null}

      {children}

      {chapters && chapters.length > 0 && status !== "error" ? (
        <section className="mt-8" aria-label="Chapters">
          <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-muted">Chapters</h2>
          <ol className="flex flex-col divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {chapters.map((c, i) => {
              const end = chapters[i + 1]?.t ?? Infinity;
              const current = status !== "ready" && status !== "loading" && shown >= c.t && shown < end;
              return (
                <li key={c.t}>
                  <button
                    type="button"
                    onClick={() => jumpTo(c.t)}
                    disabled={!controlsReady}
                    aria-current={current ? "true" : undefined}
                    className={`flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left hover:bg-surface-2 disabled:pointer-events-none ${
                      current ? "bg-surface-2 font-medium" : ""
                    }`}
                  >
                    <span className="w-14 shrink-0 font-mono text-sm tabular-nums text-muted">{formatDuration(c.t) ?? "0:00"}</span>
                    <span className="min-w-0">{c.title}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
