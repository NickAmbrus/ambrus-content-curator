"use server";

import { redirect } from "next/navigation";
import { TURNSTILE_SITE_KEY } from "@/lib/env";
import { allow, clientIp } from "@/lib/rate-limit";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export interface LoginState {
  step: "email" | "code";
  email: string;
  error?: string;
  notice?: string;
  /** Changes on every answer so the bot check can reset itself. */
  nonce: number;
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const TOO_MANY = "Too many attempts. Please wait a few minutes and try again.";

function cleanEmail(raw: FormDataEntryValue | null): string | null {
  const email = String(raw ?? "").trim().toLowerCase();
  return email.length <= 254 && EMAIL.test(email) ? email : null;
}

/** Step 1: send a 6-digit code. The answer is the same whether or not the address has an account. */
export async function requestCode(prev: LoginState, formData: FormData): Promise<LoginState> {
  const nonce = prev.nonce + 1;
  const email = cleanEmail(formData.get("email"));
  if (!email) return { step: "email", email: String(formData.get("email") ?? ""), error: "Please enter a valid email address.", nonce };

  const captchaToken = String(formData.get("cf-turnstile-response") ?? "");
  if (TURNSTILE_SITE_KEY && !captchaToken) {
    return { step: "email", email, error: "Please wait for the quick check below the form to finish, then try again.", nonce };
  }

  const admin = createAdminClient();
  const ip = await clientIp();
  const okIp = await allow(admin, `otp-ip:${ip}`, 3600, 12);
  const okEmail = await allow(admin, `otp-email:${email}`, 3600, 5);
  if (!okIp || !okEmail) return { step: "email", email, error: TOO_MANY, nonce };

  // The landing page promise: one email list, used for sign-in and nothing else.
  await admin.from("leads").upsert({ email, source: String(formData.get("source") ?? "login").slice(0, 20) }, { onConflict: "email", ignoreDuplicates: true });

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, captchaToken: captchaToken || undefined },
  });
  if (error && /captcha/i.test(error.message)) {
    return { step: "email", email, error: "The quick check did not pass. Please try again.", nonce };
  }
  // Every other outcome looks the same from outside, so nobody can test which addresses have accounts.
  return {
    step: "code",
    email,
    notice: "If that address can sign in, a 6-digit code is on its way. It can take a minute. Check spam too.",
    nonce,
  };
}

/** Step 2: check the code and start the session. */
export async function verifyCode(prev: LoginState, formData: FormData): Promise<LoginState> {
  const nonce = prev.nonce + 1;
  const email = cleanEmail(formData.get("email"));
  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  if (!email) return { step: "code", email: "", error: "Please enter the email address the code was sent to.", nonce };
  if (code.length !== 6) return { step: "code", email, error: "The code has 6 digits.", nonce };

  const admin = createAdminClient();
  const ip = await clientIp();
  const okIp = await allow(admin, `verify-ip:${ip}`, 900, 20);
  const okEmail = await allow(admin, `verify-email:${email}`, 900, 8);
  if (!okIp || !okEmail) return { step: "code", email, error: TOO_MANY, nonce };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  if (error || !data.user) {
    return { step: "code", email, error: "That code did not work. Check the digits, or ask for a new code.", nonce };
  }

  const { data: profile } = await supabase.from("profiles").select("onboarded_at").eq("user_id", data.user.id).maybeSingle();
  redirect(profile?.onboarded_at ? "/home" : "/onboarding");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
