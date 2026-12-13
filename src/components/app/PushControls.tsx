"use client";

import { useCallback, useEffect, useState } from "react";
import { removePushSubscription, savePushSubscription, sendTestPush } from "@/app/(app)/actions";
import { Button } from "@/components/ui";
import { Spinner } from "@/components/ui/pending";

type State = "checking" | "unsupported" | "needs_install" | "off" | "blocked" | "on";

function keyToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (!/Android/.test(navigator.userAgent) && navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function isInstalled(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

/** Switch notifications on or off for this device, and send a test. */
export function PushControls({ vapidKey }: { vapidKey: string }) {
  const [state, setState] = useState<State>("checking");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!vapidKey || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setState(isIos() && !isInstalled() ? "needs_install" : "unsupported");
      return;
    }
    if (isIos() && !isInstalled()) return setState("needs_install");
    if (Notification.permission === "denied") return setState("blocked");
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    setState(sub ? "on" : "off");
  }, [vapidKey]);

  useEffect(() => {
    // The answer depends on this device and browser, so it can only be read after loading.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const enable = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "off");
        return;
      }
      await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(vapidKey) }));
      const result = await savePushSubscription(sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } }, navigator.userAgent);
      if (!result.ok) {
        setMessage(result.error);
        await sub.unsubscribe().catch(() => {});
        setState("off");
        return;
      }
      setState("on");
      setMessage("Notifications are on for this device.");
    } catch {
      setMessage("This browser did not allow notifications. Try again, or check the browser's settings for this site.");
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
      setMessage("Notifications are off for this device.");
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    const r = await sendTestPush();
    setMessage(r.ok ? "Test sent. It should appear within a few seconds." : (r.error ?? "The test could not be sent."));
    setBusy(false);
  };

  return (
    <div>
      {state === "checking" ? <p className="text-sm text-muted">Checking this device.</p> : null}
      {state === "unsupported" ? (
        <p className="text-sm text-muted">This browser cannot show notifications from web apps. Email digests still work.</p>
      ) : null}
      {state === "needs_install" ? (
        <p className="text-sm text-muted">
          On iPhone and iPad, notifications work after you add the app to your home screen and open it from there.
        </p>
      ) : null}
      {state === "blocked" ? (
        <p className="text-sm text-muted">
          Notifications are blocked for this site in your browser settings. Allow them there, then come back.
        </p>
      ) : null}
      {state === "off" ? (
        <Button onClick={enable} disabled={busy} variant="secondary">
          {busy ? (
            <>
              <Spinner />
              One moment
            </>
          ) : (
            "Turn on notifications on this device"
          )}
        </Button>
      ) : null}
      {state === "on" ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button onClick={test} disabled={busy} variant="secondary">
            Send a test notification
          </Button>
          <Button onClick={disable} disabled={busy} variant="quiet">
            Turn off on this device
          </Button>
        </div>
      ) : null}
      {message ? (
        <p className="mt-2 text-sm" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}
