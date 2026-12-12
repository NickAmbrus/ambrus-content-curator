"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui";

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Platform = "unknown" | "installed" | "ios" | "android" | "desktop";

/** Plain steps for putting the app on the home screen, matched to the device in hand. */
export function InstallHelp() {
  const [platform, setPlatform] = useState<Platform>("unknown");
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    const ua = navigator.userAgent;
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    const ios = /iPad|iPhone|iPod/.test(ua) || (!/Android/.test(ua) && navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    // Which device this is can only be known in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlatform(standalone ? "installed" : ios ? "ios" : /Android/.test(ua) ? "android" : "desktop");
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

  if (platform === "installed") return <p className="text-sm">The app is installed on this device.</p>;

  return (
    <div className="text-sm">
      {prompt ? (
        <div className="mb-3">
          <Button
            variant="secondary"
            onClick={async () => {
              await prompt.prompt();
              await prompt.userChoice;
              setPrompt(null);
            }}
          >
            Install the app
          </Button>
        </div>
      ) : null}
      {platform === "ios" ? (
        <ol className="list-decimal space-y-1 pl-5">
          <li>Open this page in Safari.</li>
          <li>Tap the Share button (the square with an arrow).</li>
          <li>Choose &quot;Add to Home Screen&quot;, then &quot;Add&quot;.</li>
          <li>Open Curator from your home screen and sign in there.</li>
        </ol>
      ) : platform === "android" ? (
        <ol className="list-decimal space-y-1 pl-5">
          <li>Open this page in Chrome.</li>
          <li>Tap the menu (three dots) at the top right.</li>
          <li>Choose &quot;Add to Home screen&quot; or &quot;Install app&quot;.</li>
        </ol>
      ) : (
        <p className="text-muted">
          On a phone, open this page there to add it to the home screen. On a computer, Chrome and Edge show an install
          icon at the right end of the address bar.
        </p>
      )}
    </div>
  );
}
