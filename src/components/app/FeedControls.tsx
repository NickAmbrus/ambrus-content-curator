import { CREATOR_GOAL, goalChoices, resolveRule } from "@/core/modes";
import type { Profile } from "@/lib/supabase/server";
import { QuickChoice } from "./QuickChoice";

/**
 * The bar above the digests: what the feed is for, and how many suggestions a
 * page gets. Both can be changed here with one press, without opening Settings.
 */
export function FeedControls({ profile, hasChannels }: { profile: Profile; hasChannels: boolean }) {
  const goals = goalChoices(profile.custom_modes, profile.hidden_modes).filter((g) => !g.hidden || g.mode === profile.feed_mode);
  const rule = resolveRule(profile.feed_mode, profile.custom_modes);
  const most = Math.max(0, Math.min(3, 12 - profile.page_size));
  const counts = [...new Set([...Array.from({ length: most + 1 }, (_, i) => i), profile.suggest_per_page])].sort((a, b) => a - b);

  if (!hasChannels) return null;
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="mb-2 text-sm font-medium">Goal</p>
        <QuickChoice
          name="mode"
          current={profile.feed_mode}
          options={[
            ...goals.map((g) => ({
              value: g.mode,
              label: g.label,
              title: g.description,
              setupHref: g.ready ? undefined : `/settings?edit=${g.mode}#goal`,
            })),
            { value: "creator", label: CREATOR_GOAL.label, title: CREATOR_GOAL.description, href: CREATOR_GOAL.href },
          ]}
        />
        <p className="mt-2 text-sm text-muted">{rule.description}</p>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Suggested videos per page</p>
        {rule.suggestions === "none" ? (
          <p className="text-sm text-muted">This goal shows your channels only.</p>
        ) : (
          <QuickChoice
            name="suggest"
            current={String(profile.suggest_per_page)}
            options={counts.map((n) => ({ value: String(n), label: n === 0 ? "None" : String(n) }))}
          />
        )}
      </div>
      <p className="text-sm text-muted">A change here builds today&apos;s digest again. Today&apos;s time limit stays as it is.</p>
    </div>
  );
}
