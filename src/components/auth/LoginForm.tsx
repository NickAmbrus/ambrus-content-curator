"use client";

import { useActionState, useState } from "react";
import { requestCode, verifyCode, type LoginState } from "@/app/login/actions";
import { Button, Field, Input, Notice } from "@/components/ui";
import { Spinner } from "@/components/ui/pending";
import { Turnstile } from "./Turnstile";

/**
 * Two small steps: email, then the 6-digit code from the email.
 * Codes are used instead of links because a link opens the browser, while an
 * app installed on a phone's home screen needs the sign-in to happen inside it.
 */
export function LoginForm({
  siteKey,
  source = "login",
  cta = "Send me a code",
  startAtCode = false,
}: {
  siteKey: string;
  source?: string;
  cta?: string;
  startAtCode?: boolean;
}) {
  const initial: LoginState = { step: startAtCode ? "code" : "email", email: "", nonce: 0 };
  const [sent, sendAction, sending] = useActionState(requestCode, initial);
  const codeInitial: LoginState = { step: "code", email: "", nonce: 0 };
  const [checked, verifyAction, verifying] = useActionState(verifyCode, codeInitial);
  const [manualStep, setManualStep] = useState<"email" | "code" | null>(null);

  const step = manualStep ?? (startAtCode ? "code" : sent.step);
  const email = checked.email || sent.email;

  if (step === "email") {
    return (
      <form action={sendAction} onSubmit={() => setManualStep(null)} className="flex flex-col gap-4">
        <input type="hidden" name="source" value={source} />
        <Field label="Email address" error={sent.step === "email" ? sent.error : null}>
          <Input
            type="email"
            name="email"
            required
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
            defaultValue={sent.email}
          />
        </Field>
        <Turnstile siteKey={siteKey} resetKey={sent.nonce} />
        <Button type="submit" disabled={sending} full>
          {sending ? (
            <>
              <Spinner />
              Sending your code
            </>
          ) : (
            cta
          )}
        </Button>
        <p className="text-sm text-muted">
          There is no password. Each sign-in uses a new 6-digit code sent to your email. You stay signed in on this device
          afterwards.
        </p>
        <button type="button" onClick={() => setManualStep("code")} className="min-h-11 text-sm text-muted underline">
          I already have a code
        </button>
      </form>
    );
  }

  return (
    <form action={verifyAction} className="flex flex-col gap-4">
      {sent.notice && !checked.error ? <Notice>{sent.notice}</Notice> : null}
      <Field label="Email address">
        <Input type="email" name="email" required autoComplete="email" defaultValue={email} key={email} />
      </Field>
      <Field label="6-digit code" error={checked.error}>
        <Input
          name="code"
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,8}"
          maxLength={8}
          placeholder="123456"
          className="text-center font-mono text-2xl tracking-[0.3em]"
        />
      </Field>
      <p className="text-sm text-muted">
        The email arrives within a minute. If it is not in your inbox, look under Promotions and Spam.
      </p>
      <Button type="submit" disabled={verifying} full>
        {verifying ? (
          <>
            <Spinner />
            Signing you in
          </>
        ) : (
          "Sign in"
        )}
      </Button>
      <button type="button" onClick={() => setManualStep("email")} className="min-h-11 text-sm text-muted underline">
        Back: send a new code
      </button>
    </form>
  );
}
