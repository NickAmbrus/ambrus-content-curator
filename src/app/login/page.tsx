import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/LoginForm";
import { HeaderLink, SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { Notice, PageShell, PageTitle } from "@/components/ui";
import { TURNSTILE_SITE_KEY, hasSupabase } from "@/lib/env";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <>
      <SiteHeader>
        <HeaderLink href="/demo">Demo</HeaderLink>
      </SiteHeader>
      <PageShell width="sm">
        <PageTitle sub="No password. We email you a 6-digit code.">Sign in</PageTitle>
        {hasSupabase() ? (
          <LoginForm siteKey={TURNSTILE_SITE_KEY} />
        ) : (
          <Notice>Sign-in is not set up on this copy of the app. The demo works without it.</Notice>
        )}
        <p className="mt-6 text-sm text-muted">New here? The same form creates your account.</p>
      </PageShell>
      <SiteFooter />
    </>
  );
}
