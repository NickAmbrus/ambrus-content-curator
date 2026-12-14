import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { completeOnboarding } from "@/app/(app)/actions";
import { InstallHelp } from "@/components/app/InstallHelp";
import { PushControls } from "@/components/app/PushControls";
import { ChannelsSection, TimesForm } from "@/components/app/sections";
import { LinkButton, Notice, PageShell, PageTitle, SectionTitle, ToggleRow } from "@/components/ui";
import { SubmitButton } from "@/components/ui/pending";
import { createClient, getProfile, requireUser } from "@/lib/supabase/server";

import { importMessage } from "@/core/google-text";
import { googleImportOn } from "@/lib/google";
export const metadata: Metadata = { title: "Set up" };

const ERRORS: Record<string, string> = {
  need_time: "Choose a digest time before you finish.",
  time: "Please choose a time.",
  days: "Choose at least one day.",
  duplicate: "You already have a digest at that time.",
  max_times: "You can have up to 3 digest times.",
  timezone: "That timezone was not recognised.",
  daily_minutes: "The daily limit must be between 1 and 600 minutes, or empty.",
  save: "That could not be saved. Please try again.",
};

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const user = await requireUser();
  const profile = await getProfile();
  const supabase = await createClient();
  const error = importMessage(sp) ?? (typeof sp.err === "string" ? ERRORS[sp.err] : undefined);
  const googleImport = await googleImportOn();

  const [{ data: follows }, { data: schedules }] = await Promise.all([
    supabase.from("follows").select("created_at, sources(id, title, handle)").eq("user_id", user.id).order("created_at"),
    supabase.from("schedules").select("id, local_time, weekdays").eq("user_id", user.id).order("local_time"),
  ]);
  const channels = (follows ?? []).flatMap((f) => (f.sources ? [f.sources] : []));

  // Someone who comes back later continues where they stopped.
  // The step is always written into the address, so a screen that refreshes itself stays on its step.
  if (sp.step !== "1" && sp.step !== "2" && sp.step !== "3") {
    const resume = channels.length === 0 ? 1 : (schedules ?? []).length === 0 ? 2 : 3;
    // With channels and a time in place there is nothing left that is required. Step 3 is all
    // optional and lives in Settings too, so a returning person goes straight to their digests.
    if (resume === 3 && profile) {
      await supabase.from("profiles").update({ onboarded_at: new Date().toISOString() }).eq("user_id", user.id);
      redirect("/home");
    }
    redirect(`/onboarding?step=${resume}`);
  }
  const step = Number(sp.step);

  if (!profile) {
    return (
      <PageShell>
        <Notice>Your account is still being prepared. Reload this page in a moment.</Notice>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <p className="mb-2 text-sm text-muted" aria-label={`Step ${step} of 3`}>
        Step {step} of 3
      </p>
      {error ? (
        <div className="mb-4">
          <Notice>{error}</Notice>
        </div>
      ) : null}

      {step === 1 ? (
        <>
          <PageTitle sub="Only these channels appear in your digests. You can change them any time.">
            Which channels do you want to hear from?
          </PageTitle>
          <ChannelsSection channels={channels} back="/onboarding?step=1" googleImport={googleImport ? "onboarding" : undefined} />
          <div className="mt-8">
            <LinkButton href="/onboarding?step=2" full>
              {channels.length > 0 ? "Next: choose your time" : "Skip for now"}
            </LinkButton>
          </div>
        </>
      ) : null}

      {step === 2 ? (
        <>
          <PageTitle sub="New videos wait until then.">When should your digest arrive?</PageTitle>
          <TimesForm profile={profile} schedules={schedules ?? []} />
          <div className="mt-3">
            <LinkButton href="/onboarding?step=1" variant="quiet" full>
              Back to channels
            </LinkButton>
          </div>
        </>
      ) : null}

      {step === 3 ? (
        <>
          <PageTitle sub="All three are optional.">How should a digest reach you?</PageTitle>
          <SectionTitle>1. On your phone&apos;s home screen</SectionTitle>
          <InstallHelp />
          <SectionTitle>2. Notifications on this device</SectionTitle>
          <PushControls vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
          <SectionTitle>3. Email</SectionTitle>
          <form action={completeOnboarding} className="flex flex-col gap-3">
            <input type="hidden" name="email_digest_present" value="1" />
            <ToggleRow
              name="email_digest"
              defaultChecked={profile.email_digest}
              label="Email me when a digest is ready"
              hint={`Sent to ${user.email}. It lists the titles and links to the digest.`}
            />
            <div className="mt-6">
              <SubmitButton full pendingLabel="Finishing" progress={{ label: "Setting up your digests", seconds: 4 }}>
                Finish
              </SubmitButton>
            </div>
          </form>
          <div className="mt-3">
            <LinkButton href="/onboarding?step=2" variant="quiet" full>
              Back to the time
            </LinkButton>
          </div>
        </>
      ) : null}
    </PageShell>
  );
}
