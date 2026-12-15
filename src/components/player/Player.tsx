"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { PLAYER_HOST, PLAYER_VARS, watchUrl } from "@/adapters/youtube";
import { Button, LinkButton } from "@/components/ui";
import { PLAYER_SHORTCUTS, playerShortcut, stepRate } from "@/core/shortcuts";
import type { Chapter } from "@/core/types";
import { formatDuration } from "@/lib/format";
import { useVideoClicks } from "./useVideoClicks";

/* The small part of YouTube's IFrame Player API this component uses. */
export interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  setVolume(volume: number): void;
  getVolume(): number;
  getCurrentTime(): number;
  getDuration(): number;
  setPlaybackRate(rate: number): void;
  getIframe(): HTMLIFrameElement;
  destroy(): void;
  /* Captions. These calls exist in the player but only answer once a video has started. */
  loadModule(name: string): void;
  unloadModule(name: string): void;
  setOption(module: string, option: string, value: unknown): void;
  getOption(module: string, option: string): unknown;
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
        onApiChange?: () => void;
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
export function loadApi(): Promise<YTNamespace> {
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

const VOLUME_KEY = "curator.volume";
function storedVolume(): number | null {
  try {
    const raw = window.localStorage.getItem(VOLUME_KEY);
    if (raw == null) return null;
    const v = Number(raw);
    return Number.isFinite(v) && v >= 0 && v <= 100 ? v : null;
  } catch {
    return null;
  }
}

const CAPTIONS_KEY = "curator.captions";
function storedCaptions(): boolean {
  try {
    return window.localStorage.getItem(CAPTIONS_KEY) === "1";
  } catch {
    return false;
  }
}

/** How long the controls stay in full screen after the last movement, tap or key. */
const IDLE_MS = 5000;

interface CaptionTrack {
  languageCode: string;
}
function captionTracks(p: YTPlayer): CaptionTrack[] {
  try {
    const list = p.getOption("captions", "tracklist");
    return Array.isArray(list) ? (list as CaptionTrack[]).filter((t) => typeof t?.languageCode === "string") : [];
  } catch {
    return [];
  }
}
/** The reader's own language when the video has it, then English, then whatever there is. */
function pickLanguage(tracks: CaptionTrack[]): string {
  const mine = (typeof navigator !== "undefined" ? navigator.language : "en").toLowerCase();
  const codes = tracks.map((t) => t.languageCode);
  return (
    codes.find((c) => c.toLowerCase() === mine) ??
    codes.find((c) => c.toLowerCase().split("-")[0] === mine.split("-")[0]) ??
    codes.find((c) => c.toLowerCase().startsWith("en")) ??
    codes[0]
  );
}
/**
 * Pick the best caption language when the player lists several. Automatic captions are
 * not in that list and show by themselves, so an empty list does not mean "no captions".
 */
function showCaptionTrack(p: YTPlayer): void {
  const tracks = captionTracks(p);
  if (tracks.length === 0) return;
  const wanted = pickLanguage(tracks);
  try {
    const now = p.getOption("captions", "track") as CaptionTrack | undefined;
    if (now?.languageCode !== wanted) p.setOption("captions", "track", { languageCode: wanted });
  } catch {
    /* the captions part is not loaded yet */
  }
}

function storedRate(): number {
  try {
    const r = Number(window.localStorage.getItem(RATE_KEY));
    return RATES.includes(r) ? r : 1;
  } catch {
    return 1;
  }
}

/**
 * YouTube's own player with the app's controls underneath it.
 *
 * Rules this component follows:
 *  - nothing is ever drawn on top of the player, and it is never smaller than 200 by 200 pixels
 *  - a video starts only when the reader starts it
 *  - when a video ends the player returns to its start picture and the app shows its own
 *    end card below the player, with no suggestions
 *
 * The controls are plain labelled buttons under the video. Speed is one press: every
 * speed has its own button. Full screen shows the video with the same controls under
 * it, so there is always a button that leaves full screen again. Chapters, when the
 * video has them, are listed at the bottom.
 */
export function Player({
  videoId,
  title,
  backHref,
  backLabel,
  chapters,
  nextHref,
  previousHref,
  children,
}: {
  videoId: string;
  title: string;
  backHref: string;
  backLabel: string;
  chapters?: Chapter[] | null;
  /** The next and the previous video of the same digest. Shift+N and Shift+P lead there. */
  nextHref?: string;
  previousHref?: string;
  /** Shown between the controls and the chapter list: the title and the way back. */
  children?: ReactNode;
}) {
  const router = useRouter();
  const shell = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [dragging, setDragging] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(100);
  const [isFull, setIsFull] = useState(false);
  const [fill, setFill] = useState(false);
  const [rate, setRate] = useState(1);
  const [tapHint, setTapHint] = useState(false);
  const [refused, setRefused] = useState(false);
  const [controlsShown, setControlsShown] = useState(true);
  const [captions, setCaptions] = useState(false);
  const captionsRef = useRef(false);
  const statusRef = useRef<Status>("loading");
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  // Captions can only be switched once a video has started, so the choice is applied at every start.
  const applyCaptions = useCallback((on: boolean) => {
    const p = player.current;
    if (!p) return;
    try {
      if (!on) {
        p.unloadModule("captions");
        return;
      }
      p.loadModule("captions");
      showCaptionTrack(p);
    } catch {
      /* this player has no captions part */
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const host = holder.current;
    if (!host) return;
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
          playerVars: { ...PLAYER_VARS, origin: window.location.origin, ...(storedCaptions() ? { cc_load_policy: 1 } : {}) },
          events: {
            onReady: () => {
              if (cancelled) return;
              const p = player.current!;
              p.getIframe().setAttribute("title", title);
              setDuration(p.getDuration() || 0);
              setMuted(p.isMuted());
              const loud = storedVolume();
              if (loud != null) p.setVolume(loud);
              setVolume(loud ?? p.getVolume() ?? 100);
              const wanted = storedRate();
              setRate(wanted);
              if (wanted !== 1) p.setPlaybackRate(wanted);
              captionsRef.current = storedCaptions();
              setCaptions(captionsRef.current);
              setStatus("ready");
            },
            onApiChange: () => {
              // The captions part reports here once it has loaded its list of languages.
              const p = player.current;
              if (cancelled || !p || !captionsRef.current) return;
              showCaptionTrack(p);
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
                applyCaptions(captionsRef.current);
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
  }, [videoId, title, applyCaptions]);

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

  // YouTube's player reports a jump a moment late. Several presses in a row add up from the last target.
  const lastSeek = useRef<{ to: number; at: number } | null>(null);
  const seekBy = useCallback((delta: number) => {
    const p = player.current;
    if (!p) return;
    const recent = lastSeek.current && Date.now() - lastSeek.current.at < 800 ? lastSeek.current.to : null;
    const next = Math.max(0, Math.min((p.getDuration() || 0) - 1, (recent ?? (p.getCurrentTime() || 0)) + delta));
    lastSeek.current = { to: next, at: Date.now() };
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

  const toggleCaptions = useCallback(() => {
    const next = !captionsRef.current;
    captionsRef.current = next;
    setCaptions(next);
    try {
      window.localStorage.setItem(CAPTIONS_KEY, next ? "1" : "0");
    } catch {
      /* private browsing: the choice lasts for this video only */
    }
    const st = statusRef.current;
    if (st === "playing" || st === "paused" || st === "buffering") applyCaptions(next);
  }, [applyCaptions]);

  const changeVolume = useCallback((v: number) => {
    const p = player.current;
    setVolume(v);
    if (!p) return;
    p.setVolume(v);
    if (v > 0 && p.isMuted()) {
      p.unMute();
      setMuted(false);
    }
    try {
      window.localStorage.setItem(VOLUME_KEY, String(v));
    } catch {
      /* private browsing: the choice lasts for this video only */
    }
  }, []);

  // Full screen holds the video and the controls together, so the way out is always on screen.
  // Where the browser refuses real full screen (iPhones, some embedded browsers), the player
  // fills the window instead. Both look the same and both leave through the same button.
  useEffect(() => {
    const onChange = () => {
      const real = document.fullscreenElement != null && document.fullscreenElement === shell.current;
      setIsFull(real);
      if (real) setFill(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  useEffect(() => {
    if (!fill) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFill(false);
    };
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", onKey);
    };
  }, [fill]);
  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
      return;
    }
    if (fill) {
      setFill(false);
      setRefused(false);
      return;
    }
    const el = shell.current;
    if (!el?.requestFullscreen) {
      setFill(true);
      return;
    }
    // Some browsers refuse, and some never answer at all. Either way the player fills the window.
    let answered = false;
    el.requestFullscreen()
      .then(() => {
        answered = true;
      })
      .catch(() => {
        answered = true;
        setRefused(true);
        setFill(true);
      });
    window.setTimeout(() => {
      if (!answered && !document.fullscreenElement) setFill(true);
    }, 700);
  }, [fill]);
  const big = isFull || fill;

  // A double click on the video switches full screen, as on YouTube. The same hook hands the
  // keyboard back to the page after every click on the video, so F and the other keys keep working.
  useVideoClicks(
    useCallback(
      (frame: HTMLIFrameElement) => {
        const st = statusRef.current;
        if (st === "loading" || st === "error" || !holder.current?.contains(frame)) return;
        toggleFullscreen();
      },
      [toggleFullscreen],
    ),
  );

  // In full screen the controls step aside while the video plays. They return when the mouse
  // moves over them or the strip at the bottom, on a tap outside the video, and on any key.
  // The app cannot see the mouse over the video itself, and may not cover the video to find out,
  // so a thin strip with the way out stays at the bottom edge.
  const playingNow = status === "playing" || status === "buffering";
  useEffect(() => {
    if (!big || !playingNow) return;
    let timer = window.setTimeout(() => setControlsShown(false), IDLE_MS);
    const wake = () => {
      setControlsShown(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setControlsShown(false), IDLE_MS);
    };
    window.addEventListener("pointermove", wake);
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      setControlsShown(true);
    };
  }, [big, playingNow]);
  const controlsVisible = !big || !playingNow || controlsShown;

  const chooseRate = useCallback((r: number) => {
    setRate(r);
    player.current?.setPlaybackRate(r);
    try {
      window.localStorage.setItem(RATE_KEY, String(r));
    } catch {
      /* private browsing: the choice lasts for this video only */
    }
  }, []);

  // YouTube's keyboard shortcuts. Typing in a field and keys with Ctrl, Cmd or Alt are left alone.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName ?? "";
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(el?.isContentEditable);
      const onControl = tag === "BUTTON" || tag === "A" || tag === "SUMMARY";
      const action = playerShortcut(e, { typing, onControl, big });
      if (!action) return;
      if (action.type === "next" || action.type === "previous") {
        const href = action.type === "next" ? nextHref : previousHref;
        if (!href) return;
        e.preventDefault();
        router.push(href);
        return;
      }
      const p = player.current;
      const st = statusRef.current;
      if (!p || st === "loading" || st === "error") return;
      e.preventDefault();
      if (action.type === "toggle") {
        if (st === "playing" || st === "buffering") pause();
        else play();
      } else if (action.type === "seek") seekBy(action.by);
      else if (action.type === "seekTo") {
        const length = p.getDuration() || 0;
        if (length <= 0) return;
        const to = Math.floor(length * action.fraction);
        lastSeek.current = { to, at: Date.now() };
        p.seekTo(to, true);
        setTime(to);
      } else if (action.type === "mute") toggleMute();
      else if (action.type === "fullscreen") toggleFullscreen();
      else if (action.type === "captions") toggleCaptions();
      else if (action.type === "rate") chooseRate(stepRate(RATES, rate, action.step));
      else if (action.type === "volume") changeVolume(Math.max(0, Math.min(100, volume + action.by)));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [big, rate, volume, nextHref, previousHref, router, play, pause, seekBy, toggleMute, toggleFullscreen, toggleCaptions, chooseRate, changeVolume]);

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
      <div ref={shell} className={big ? `fixed inset-0 z-50 flex flex-col ${controlsVisible ? "bg-bg" : "bg-black"}` : ""}>
        {/* The player. Nothing may be positioned over this box. */}
        <div
          ref={holder}
          className={`min-h-[200px] w-full min-w-[200px] overflow-hidden bg-black [&>iframe]:h-full [&>iframe]:w-full ${
            big ? "min-h-0 flex-1" : "aspect-video rounded-xl"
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
        ) : !controlsVisible ? (
          <div className="flex h-7 shrink-0 items-center gap-3 bg-black pl-3" aria-label="Video controls" role="group">
            <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-white/20" aria-hidden="true">
              <div className="h-full bg-white/70" style={{ width: `${duration > 0 ? Math.min(100, (time / duration) * 100) : 0}%` }} />
            </div>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label="Exit full screen"
              title="Exit full screen"
              className="flex h-7 w-10 items-center justify-center text-white/70 hover:text-white"
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
              </svg>
            </button>
          </div>
        ) : (
          <div className={big ? "shrink-0 px-4 pb-3 pt-1" : "mt-3"} aria-label="Video controls" role="group">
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
                onPointerUp={commitDrag}
                onKeyUp={commitDrag}
                onBlur={commitDrag}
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
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Playback speed">
                <span className="px-1 text-sm text-muted">Speed</span>
                {RATES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => chooseRate(r)}
                    disabled={!controlsReady}
                    aria-pressed={rate === r}
                    aria-label={`Speed ${r} times`}
                    className={`inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border px-2 text-sm font-medium tabular-nums disabled:opacity-50 ${
                      rate === r ? "border-accent bg-accent text-white" : "border-line bg-surface hover:bg-surface-2"
                    }`}
                  >
                    {r}×
                  </button>
                ))}
              </div>
              <label className="inline-flex min-h-12 min-w-44 flex-1 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm">
                <span className="text-muted">Volume</span>
                <input
                  type="range"
                  aria-label="Volume"
                  min={0}
                  max={100}
                  step={5}
                  value={muted ? 0 : volume}
                  disabled={!controlsReady}
                  onChange={(e) => changeVolume(Number(e.target.value))}
                  className="h-8 min-w-0 flex-1 accent-[var(--accent)]"
                />
              </label>
              <button
                type="button"
                onClick={toggleCaptions}
                disabled={!controlsReady}
                aria-pressed={captions}
                className={`inline-flex min-h-12 items-center justify-center rounded-xl border px-4 font-medium disabled:opacity-50 ${
                  captions ? "border-accent bg-accent text-white" : "border-line bg-surface hover:bg-surface-2"
                }`}
              >
                {captions ? "Captions on" : "Captions off"}
              </button>
              <Button variant="secondary" onClick={toggleFullscreen} disabled={!controlsReady}>
                {big ? "Exit full screen" : "Full screen"}
              </Button>
            </div>

            {refused && fill ? (
              <p className="mt-2 text-sm text-muted">
                Your browser did not allow full screen, so the video fills the window. F11 hides the browser bars too.
              </p>
            ) : null}
          </div>
        )}
      </div>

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

      {status !== "error" ? (
        <details className="mt-3 hidden rounded-xl border border-line bg-surface pointer-fine:block">
          <summary className="flex min-h-12 cursor-pointer items-center px-4 text-sm font-medium">Keyboard shortcuts</summary>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-line px-4 py-3 text-sm">
            {PLAYER_SHORTCUTS.map((s) => (
              <div key={s.keys} className="contents">
                <dt className="font-medium tabular-nums">{s.keys}</dt>
                <dd className="text-muted">{s.does}</dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}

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
