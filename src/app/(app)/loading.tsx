import { PageShell } from "@/components/ui";
import { Spinner } from "@/components/ui/pending";

/** Shown at once while any page of the app is being prepared. */
export default function Loading() {
  return (
    <PageShell>
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-muted" role="status">
        <Spinner className="size-8" />
        <p className="text-sm">Loading</p>
      </div>
    </PageShell>
  );
}
