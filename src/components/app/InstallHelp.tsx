"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui";

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Platform = "unknown" | "installed" | "ios" | "android" | "desktop";

/** Plain steps for putting the app on the home screen, matched to the device in hand. */
/**
 * How to put the app on the home screen of this device. With `card` it draws its own box and heading,
 * and shows nothing on a device that already runs the installed app.
 */
export function InstallHelp({ card = false }: { card?: boolean } = {}) {
  const body = InstallSteps({ quiet: card });
  if (!card) return body;
  if (!body) return null;
  return (
    <section className="mt-8 rounded-xl border border-line bg-surface p-4" aria-label="Install the app">
      <h2 className="mb-2 font-medium">Install the app on this device</h2>
      {body}
    </section>
  );
}

function InstallSteps({ quiet }: { quiet: boolean }) {
  const [platform, setPlatform] = useState<Platform>("unknown");
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [host, setHost] = useState("");

  useEffect(() => {
    const ua = navigator.userAgent;
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    const ios = /iPad|iPhone|iPod/.test(ua) || (!/Android/.test(ua) && navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    // Which device this is can only be known in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlatform(standalone ? "installed" : ios ? "ios" : /Android/.test(ua) ? "android" : "desktop");
    setHost(window.location.host);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPromptEvent);
    };
    const onInstalled = () => setPlatform("installed");
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (quiet && (platform === "installed" || platform === "unknown")) return null;
  if (platform === "installed") return <p className="text-sm">You are using the installed app.</p>;

  const installButton = prompt ? (
    <Button
      variant="secondary"
      onClick={async () => {
        await prompt.prompt();
        await prompt.userChoice;
        setPrompt(null);
      }}
    >
      {platform === "desktop" ? "Install on this computer" : "Install the app"}
    </Button>
  ) : null;

  return (
    <div className="text-sm">
      {platform === "ios" ? (
        <ol className="list-decimal space-y-1 pl-5">
          <li>Open this page in Safari.</li>
          <li>Tap the Share button (the square with an arrow).</li>
          <li>Choose &quot;Add to Home Screen&quot;, then &quot;Add&quot;.</li>
          <li>Open Curator from your home screen and sign in there.</li>
        </ol>
      ) : platform === "android" ? (
        <>
          {installButton ? <div className="mb-3">{installButton}</div> : null}
          <ol className="list-decimal space-y-1 pl-5">
            <li>Open this page in Chrome.</li>
            <li>Tap the menu (three dots) at the top right.</li>
            <li>Choose &quot;Add to Home screen&quot; or &quot;Install app&quot;.</li>
          </ol>
        </>
      ) : (
        <>
          <p>
            This part is for your phone. Open <span className="font-medium">{host || "this site"}</span> in your phone&apos;s
            browser, sign in with the same email, and the phone shows its own steps here.
          </p>
          <details className="mt-2">
            <summary className="min-h-11 cursor-pointer py-2 text-muted">Install on this computer instead</summary>
            {installButton ? (
              <>
                <p className="mb-3 text-muted">Your browser adds Curator as its own window, next to your other apps.</p>
                {installButton}
              </>
            ) : (
              <ol className="list-decimal space-y-1 pl-5 text-muted">
                <li>Use Chrome, Edge or Brave.</li>
                <li>Open the browser menu (three dots or lines at the top right).</li>
                <li>Choose &quot;Install Curator&quot;, or &quot;Save and share&quot; and then &quot;Install page as app&quot;.</li>
              </ol>
            )}
          </details>
        </>
      )}
    </div>
  );
}
