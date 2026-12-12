import type { ReactNode } from "react";
import { HeaderLink, SiteHeader } from "@/components/SiteHeader";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader homeHref="/home">
        <HeaderLink href="/home">Digests</HeaderLink>
        <HeaderLink href="/settings">Settings</HeaderLink>
      </SiteHeader>
      {children}
    </>
  );
}
