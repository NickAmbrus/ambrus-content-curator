"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { syncTimezone } from "@/app/(app)/actions";

/**
 * Keeps the stored timezone equal to the device's, as long as the person has
 * left the timezone on automatic. Draws nothing.
 */
export function AutoTimezone({ stored, enabled }: { stored: string; enabled: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!enabled) return;
    let device = "";
    try {
      device = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch {
      return;
    }
    if (!device || device === stored) return;
    let cancelled = false;
    syncTimezone(device)
      .then((r) => {
        if (!cancelled && r.changed) router.refresh();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [stored, enabled, router]);
  return null;
}
