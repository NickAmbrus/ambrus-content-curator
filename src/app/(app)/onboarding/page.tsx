import type { Metadata } from "next";
import { completeOnboarding } from "@/app/(app)/actions";
import { InstallHelp } from "@/components/app/InstallHelp";
import { PushControls } from "@/components/app/PushControls";
import { ChannelsSection, ReadingForm, ScheduleSection } from "@/components/app/sections";
import { Button, LinkButton, Notice, PageShell, PageTitle, SectionTitle, ToggleRow } from "@/components/ui";
import { createClient, getProfile, requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Set up" };

const ERRORS: Record<string, string> = {
  need_time: "Add at least one digest time before you finish.",
  time: "Please choose a time.",
  days: "Choose at least one day.",
  duplicate: "You already have a digest at that time.",
  max_times: "You can have up to 3 digest times.",
  timezone: "That timezone was not recognised.",
  daily_minutes: "The daily limit must be between 5 and 600 minutes, or empty.",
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
  const step = sp.step === "2" ? 2 : sp.step === "3" ? 3 : 1;
  const error = typeof sp.err === "string" ? ERRORS[sp.err] : undefined;

  const [{ data: follows }, { data: schedules }] = await Promise.all([
    supabase.from("follows").select("created_at, sources(id, title, handle)").eq("user_id", user.id).order("created_at"),
    supabase.from("schedules").select("id, local_time, weekdays").eq("user_id", user.id).order("local_time"),
  ]);
  const channels = (follows ?? []).flatMap((f) => (f.sources ? [f.sources] : []));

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
          <ChannelsSection channels={channels} back="/onboarding" />
          <div className="mt-8">
            <LinkButton href="/onboarding?step=2" full>
              {channels.length > 0 ? "Next: choose your times" : "Skip for now"}
            </LinkButton>
          </div>
        </>
      ) : null}

      {step === 2 ? (
        <>
          <PageTitle sub="New videos wait until then. Between digests there is nothing to check.">
            When should your digest arrive?
          </PageTitle>
          <ScheduleSection schedules={schedules ?? []} back="/onboarding?step=2" />
          <SectionTitle>Your limits</SectionTitle>
          <ReadingForm profile={profile} back="/onboarding?step=3" submitLabel="Save and continue" compact />
          <div className="mt-3">
            <LinkButton href="/onboarding" variant="quiet" full>
              Back to channels
            </LinkButton>
          </div>
        </>
      ) : null}

      {step === 3 ? (
        <>
          <PageTitle sub="So a digest can tell you when it is ready. Both parts are optional.">
            How should it reach you?
          </PageTitle>
          <SectionTitle>1. Put the app on your home screen</SectionTitle>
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
              <Button type="submit" full>
                Finish
              </Button>
            </div>
          </form>
          <div className="mt-3">
            <LinkButton href="/onboarding?step=2" variant="quiet" full>
              Back to times
            </LinkButton>
          </div>
        </>
      ) : null}
    </PageShell>
  );
}
