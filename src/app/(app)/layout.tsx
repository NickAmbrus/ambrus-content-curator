import type { ReactNode } from "react";
import { AppNav } from "@/components/app/AppNav";
import { AutoTimezone } from "@/components/app/AutoTimezone";
import { getProfile } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const profile = await getProfile();
  return (
    <>
      {profile ? <AutoTimezone stored={profile.timezone} enabled={profile.timezone_auto} /> : null}
      <AppNav />
      {children}
    </>
  );
}
