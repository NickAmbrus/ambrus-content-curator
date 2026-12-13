"use client";

import { useEffect, useState } from "react";
import { inputClass } from "@/components/ui";

/**
 * Timezone choice. "Automatic" follows the device, which is what almost
 * everyone wants. A fixed zone is for people who want digests on home time
 * while travelling.
 */
export function TimezoneSelect({ current, auto, form }: { current: string; auto: boolean; form?: string }) {
  const [zones, setZones] = useState<string[]>([current]);
  const [device, setDevice] = useState("");
  const [value, setValue] = useState(auto ? "auto" : current);

  useEffect(() => {
    let detected = "";
    try {
      detected = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch {
      /* keep the stored value */
    }
    let all: string[] = [];
    try {
      all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
    } catch {
      /* older browsers */
    }
    // Reading the device's settings can only happen after the page has loaded in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setZones([...new Set([current, detected, "UTC", ...all].filter(Boolean))].sort());
    setDevice(detected);
  }, [current]);

  const shown = (device || current).replace(/_/g, " ");
  return (
    <>
      <input type="hidden" name="device_timezone" value={device} form={form} />
      <select name="timezone" form={form} value={value} onChange={(e) => setValue(e.target.value)} className={inputClass}>
        <option value="auto">Automatic ({shown})</option>
        {zones.map((z) => (
          <option key={z} value={z}>
            {z.replace(/_/g, " ")}
          </option>
        ))}
      </select>
    </>
  );
}
