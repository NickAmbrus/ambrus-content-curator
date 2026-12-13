import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { Card, LinkButton, PageShell, PageTitle } from "@/components/ui";
import { SubmitButton } from "@/components/ui/pending";
import { createAdminClient } from "@/lib/supabase/server";
import { checkUnsubscribe } from "@/lib/unsubscribe";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

async function unsubscribe(formData: FormData) {
  "use server";
  const u = String(formData.get("u") ?? "");
  const t = String(formData.get("t") ?? "");
  if (!checkUnsubscribe(u, t)) redirect("/unsubscribe?state=invalid");
  const { error } = await createAdminClient().from("profiles").update({ email_digest: false }).eq("user_id", u);
  redirect(error ? "/unsubscribe?state=failed" : "/unsubscribe?state=done");
}

/** Reached from the Unsubscribe link in a digest email. One button, no sign-in. */
export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const u = typeof sp.u === "string" ? sp.u : "";
  const t = typeof sp.t === "string" ? sp.t : "";
  const state = typeof sp.state === "string" ? sp.state : checkUnsubscribe(u, t) ? "ask" : "invalid";

  return (
    <>
      <SiteHeader />
      <PageShell>
        <PageTitle>Digest emails</PageTitle>
        <Card>
          {state === "ask" ? (
            <form action={unsubscribe} className="flex flex-col gap-4">
              <input type="hidden" name="u" value={u} />
              <input type="hidden" name="t" value={t} />
              <p>Stop the emails that say a digest is ready? Your digests keep arriving in the app.</p>
              <SubmitButton pendingLabel="Unsubscribing">Unsubscribe</SubmitButton>
            </form>
          ) : state === "done" ? (
            <>
              <p className="text-lg font-semibold">Unsubscribed</p>
              <p className="mt-1 text-muted">No more digest emails. You can switch them on again in Settings.</p>
            </>
          ) : state === "failed" ? (
            <p>That did not work. Please try again, or switch the emails off in Settings.</p>
          ) : (
            <>
              <p>This link is not valid. You can switch the emails off in Settings.</p>
              <div className="mt-4">
                <LinkButton href="/settings#email" variant="secondary">
                  Open Settings
                </LinkButton>
              </div>
            </>
          )}
        </Card>
      </PageShell>
      <SiteFooter />
    </>
  );
}
