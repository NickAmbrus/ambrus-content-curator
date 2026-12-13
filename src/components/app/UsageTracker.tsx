"use client";

import { useEffect, useRef, useState } from "react";
import { FLUSH_INTERVAL_SECONDS } from "@/core/budget";

/**
 * Counts the seconds a digest or a video is really on screen and reports them
 * to the server about twice a minute. The total feeds the daily limit and the
 * monthly report in the digest email. With a limit set, reaching it shows a
 * calm notice. A video that is already playing may finish; the server keeps
 * the next page and other videos closed.
 */
export function UsageTracker({ limited = true, initiallyExhausted = false }: { limited?: boolean; initiallyExhausted?: boolean }) {
  const pending = useRef(0);
  const [exhausted, setExhausted] = useState(initiallyExhausted);

  useEffect(() => {
    const flush = (useBeacon: boolean) => {
      const seconds = pending.current;
      if (seconds <= 0) return;
      pending.current = 0;
      const body = JSON.stringify({ seconds });
      if (useBeacon && navigator.sendBeacon) {
        navigator.sendBeacon("/api/usage", new Blob([body], { type: "text/plain" }));
        return;
      }
      fetch("/api/usage", { method: "POST", body, headers: { "content-type": "text/plain" }, keepalive: true })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { exhausted?: boolean } | null) => {
          if (j?.exhausted) setExhausted(true);
        })
        .catch(() => {
          pending.current += seconds; // try again with the next report
        });
    };

    const tick = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      pending.current += 1;
      if (pending.current >= FLUSH_INTERVAL_SECONDS) flush(false);
    }, 1000);
    const onHide = () => {
      if (document.visibilityState === "hidden") flush(true);
    };
    const onPageHide = () => flush(true);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      flush(true);
    };
  }, []);

  if (!limited || !exhausted) return null;
  return (
    <div role="status" className="mb-4 rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm">
      <strong>That&apos;s your time for today.</strong> You can finish what is playing.
    </div>
  );
}
