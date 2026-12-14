import type { ReactNode } from "react";
import { AppNav } from "@/components/app/AppNav";
import { AutoTimezone } from "@/components/app/AutoTimezone";
import { OwnerFlag } from "@/components/TextOverrides";
import { getProfile } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const profile = await getProfile();
  return (
    <>
      {profile ? <AutoTimezone stored={profile.timezone} enabled={profile.timezone_auto} /> : null}
      {profile ? <OwnerFlag owner={Boolean(process.env.OWNER_USER_ID) && profile.user_id === process.env.OWNER_USER_ID} /> : null}
      <AppNav focus={Boolean(profile?.focus_enabled)} />
      {children}
    </>
  );
}
