"use client";

import { useEffect, useState } from "react";
import { inputClass } from "@/components/ui";

/**
 * Timezone picker. The list comes from the device, and when the stored value
 * is still the default (UTC) the device's own timezone is preselected.
 */
export function TimezoneSelect({ current }: { current: string }) {
  const [zones, setZones] = useState<string[]>([current]);
  const [value, setValue] = useState(current);

  useEffect(() => {
    let detected = current;
    try {
      detected = Intl.DateTimeFormat().resolvedOptions().timeZone || current;
    } catch {
      /* keep the stored value */
    }
    let all: string[] = [];
    try {
      all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
    } catch {
      /* older browsers */
    }
    const list = [...new Set([current, detected, "UTC", ...all])].sort();
    // Reading the device's settings can only happen after the page has loaded in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setZones(list);
    if (current === "UTC" && detected !== "UTC") setValue(detected);
  }, [current]);

  return (
    <select name="timezone" value={value} onChange={(e) => setValue(e.target.value)} className={inputClass}>
      {zones.map((z) => (
        <option key={z} value={z}>
          {z.replace(/_/g, " ")}
        </option>
      ))}
    </select>
  );
}
