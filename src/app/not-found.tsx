import { Card, LinkButton, PageShell } from "@/components/ui";

export default function NotFound() {
  return (
    <PageShell width="sm">
      <Card className="text-center">
          <p className="text-xl font-semibold">Nothing here</p>
          <p className="mt-1 text-muted">This page does not exist, or the digest it belonged to has expired.</p>
          <div className="mt-4 flex justify-center">
            <LinkButton href="/home" variant="secondary">
              Go to your digests
            </LinkButton>
          </div>
      </Card>
    </PageShell>
  );
}
