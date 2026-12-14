/** What the page says after "Import my YouTube subscriptions". Undefined when the address carries no such result. */
export function importMessage(sp: Record<string, string | string[] | undefined>): string | undefined {
  const num = (key: string) => {
    const n = Number.parseInt(typeof sp[key] === "string" ? (sp[key] as string) : "0", 10);
    return Number.isInteger(n) && n > 0 ? n : 0;
  };
  if (sp.ok === "imported") {
    const added = num("n");
    const had = num("had");
    const over = num("over");
    const missed = num("missed");
    if (added + had + over + missed === 0) return "YouTube shows no subscriptions for this Google account.";
    const parts = [`Imported from YouTube: ${added} ${added === 1 ? "channel" : "channels"} added.`];
    if (had > 0) parts.push(`${had} you followed already.`);
    if (over > 0) parts.push(`${over} left out, because 150 channels is the most.`);
    if (missed > 0) parts.push(`${missed} could not be read.`);
    return parts.join(" ");
  }
  switch (sp.err) {
    case "google_denied":
      return "Google did not give the app permission to read your subscriptions. Nothing was changed.";
    case "google_limit":
      return "You have imported 5 times today. Try again tomorrow.";
    case "google_quota":
      return "Today's YouTube allowance is used up. Try again tomorrow.";
    case "google_off":
    case "google_failed":
      return "The import did not work. Nothing was changed. Please try again.";
    default:
      return undefined;
  }
}
