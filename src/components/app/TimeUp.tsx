import { Card, LinkButton } from "@/components/ui";
import { formatMinutes } from "@/core/budget";

/** Shown instead of a page or a video once today's minutes are used up. */
export function TimeUp({ limitSeconds }: { limitSeconds: number | null }) {
  return (
    <Card className="text-center">
      <p className="text-xl font-semibold">That&apos;s your time for today</p>
      <p className="mt-1 text-muted">
        {limitSeconds ? `You set a limit of ${formatMinutes(limitSeconds)} a day, and today's are used up.` : "Today's reading time is used up."}{" "}
        This digest keeps its place. It will be here tomorrow.
      </p>
      <div className="mt-4 flex flex-col items-center gap-2">
        <LinkButton href="/home" variant="secondary">
          Back to your digests
        </LinkButton>
        <LinkButton href="/settings#reading" variant="quiet">
          Change the limit
        </LinkButton>
      </div>
    </Card>
  );
}
