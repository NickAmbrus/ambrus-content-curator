"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PLAYER_HOST, PLAYER_VARS, watchUrl } from "@/adapters/youtube";
import { Button, LinkButton } from "@/components/ui";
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

const RATES = [1, 1.25, 1.5, 2];

/**
 * YouTube's own player with the app's controls underneath it.
 *
 * Rules this component follows:
 *  - nothing is ever drawn on top of the player, and it is never smaller than 200 by 200 pixels
 *  - a video starts only when the reader starts it
 *  - when a video ends the player returns to its start picture and the app shows its own
 *    end card below the player, with no suggestions
 */
export function Player({
  videoId,
  title,
  backHref,
  backLabel,
}: {
  videoId: string;
  title: string;
  backHref: string;
  backLabel: string;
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
              setStatus("ready");
            },
            onStateChange: (e) => {
              if (cancelled) return;
              const p = player.current;
              if (!p) return;
              if (e.data === 1) {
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

  const isPlaying = status === "playing" || status === "buffering";
  const controlsReady = status !== "loading" && status !== "error";
  const shown = dragging ?? time;

  return (
    <div>
      {/* The player. Nothing may be positioned over this box. */}
      <div
        ref={holder}
        className="aspect-video min-h-[200px] w-full min-w-[200px] overflow-hidden rounded-xl bg-black [&>iframe]:h-full [&>iframe]:w-full"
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
        <div className="mt-3" aria-label="Video controls" role="group">
          <div className="flex items-center gap-3">
            <span className="w-12 shrink-0 text-right font-mono text-sm tabular-nums text-muted">
              {formatDuration(shown) ?? "0:00"}
            </span>
            <input
              type="range"
              aria-label="Position in the video"
              min={0}
              max={Math.max(1, Math.floor(duration))}
              step={1}
              value={Math.min(Math.floor(shown), Math.max(1, Math.floor(duration)))}
              disabled={!controlsReady || duration === 0}
              onChange={(e) => setDragging(Number(e.target.value))}
              onPointerUp={() => {
                if (dragging != null) {
                  player.current?.seekTo(dragging, true);
                  setTime(dragging);
                  setDragging(null);
                }
              }}
              onKeyUp={() => {
                if (dragging != null) {
                  player.current?.seekTo(dragging, true);
                  setTime(dragging);
                  setDragging(null);
                }
              }}
              className="h-12 min-w-0 flex-1 accent-[var(--accent)]"
            />
            <span className="w-12 shrink-0 font-mono text-sm tabular-nums text-muted">
              {formatDuration(duration) ?? "0:00"}
            </span>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-2">
            {isPlaying ? (
              <Button onClick={pause} disabled={!controlsReady} className="min-w-28">
                Pause
              </Button>
            ) : (
              <Button onClick={play} disabled={!controlsReady} className="min-w-28">
                {status === "loading" ? "Loading" : status === "ended" ? "Watch again" : "Play"}
              </Button>
            )}
            <Button variant="secondary" onClick={() => seekBy(-10)} disabled={!controlsReady} aria-label="Back 10 seconds">
              −10s
            </Button>
            <Button variant="secondary" onClick={() => seekBy(10)} disabled={!controlsReady} aria-label="Forward 10 seconds">
              +10s
            </Button>
            <Button variant="secondary" onClick={toggleMute} disabled={!controlsReady} aria-pressed={muted}>
              {muted ? "Unmute" : "Mute"}
            </Button>
            <label className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm">
              <span className="text-muted">Speed</span>
              <select
                value={rate}
                disabled={!controlsReady}
                onChange={(e) => {
                  const r = Number(e.target.value);
                  setRate(r);
                  player.current?.setPlaybackRate(r);
                }}
                className="bg-transparent py-2 font-medium"
              >
                {RATES.map((r) => (
                  <option key={r} value={r}>
                    {r}×
                  </option>
                ))}
              </select>
            </label>
            {canFullscreen ? (
              <Button variant="secondary" onClick={fullscreen} disabled={!controlsReady}>
                Full screen
              </Button>
            ) : null}
          </div>

          {tapHint && !isPlaying ? (
            <p className="mt-3 text-sm text-muted" role="status">
              If nothing happens, tap the video itself once. Some phones only start a video that way.
            </p>
          ) : null}
        </div>
      )}

      {status === "ended" ? (
        <div className="mt-5 rounded-2xl border border-line bg-surface p-5 text-center" role="status">
          <p className="text-lg font-semibold">Video finished</p>
          <p className="mt-1 text-muted">Nothing else starts by itself.</p>
          <div className="mt-4 flex justify-center">
            <LinkButton href={backHref}>{backLabel}</LinkButton>
          </div>
        </div>
      ) : null}
    </div>
  );
}
