import type { ReactNode } from "react";
import { AutoTimezone } from "@/components/app/AutoTimezone";
import { HeaderLink, SiteHeader } from "@/components/SiteHeader";
import { getProfile } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const profile = await getProfile();
  return (
    <>
      {profile ? <AutoTimezone stored={profile.timezone} enabled={profile.timezone_auto} /> : null}
      <SiteHeader homeHref="/home">
        <HeaderLink href="/home">Digests</HeaderLink>
        <HeaderLink href="/settings">Settings</HeaderLink>
      </SiteHeader>
      {children}
    </>
  );
}
