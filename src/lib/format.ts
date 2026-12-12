import type { Reason } from "@/core/types";

export function formatDuration(seconds: number | null | undefined): string | null {
  if (seconds == null || seconds <= 0) return null;
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export function timeAgo(iso: string, now: Date = new Date()): string {
  const diff = Math.max(0, now.getTime() - new Date(iso).getTime());
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return minutes <= 1 ? "just now" : `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days < 14) return days === 1 ? "yesterday" : `${days} days ago`;
  const weeks = Math.floor(days / 7);
  return `${weeks} weeks ago`;
}

/** A short line that tells the reader why a video they do not follow is here. Null for followed channels. */
export function reasonLabel(reason: Reason | string, topicLabels: Record<string, string> = {}): string | null {
  if (reason === "following") return null;
  if (reason === "similar") return "Suggested: featured by a channel you follow";
  if (reason === "trending") return "Popular in your country";
  if (reason.startsWith("topic:")) {
    const id = reason.slice(6);
    return `Topic: ${topicLabels[id] ?? id}`;
  }
  return "Suggested";
}

export function plural(n: number, one: string, many: string = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
