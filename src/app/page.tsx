import { LinkButton, PageShell } from "@/components/ui";

export default function Home() {
  return (
    <PageShell width="md" className="flex flex-col justify-center">
      <p className="text-sm font-medium uppercase tracking-wide text-muted">Ambrus Content Curator</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">Your channels, on your schedule. Then it ends.</h1>
      <p className="mt-4 text-lg text-muted">
        A short digest of the YouTube channels you choose, delivered when you decide. No recommendations, no
        infinite scroll, no autoplay.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <LinkButton href="/demo">Try the demo</LinkButton>
      </div>
      <p className="mt-10 text-sm text-muted">This site is being built right now. More arrives soon.</p>
    </PageShell>
  );
}
