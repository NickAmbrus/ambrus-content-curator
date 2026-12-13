/* Button looks, shared by the server-side and the browser-side building blocks. */

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

const buttonBase =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-base font-medium transition-colors disabled:opacity-60 disabled:pointer-events-none";

const buttonVariants = {
  primary: "bg-accent text-accent-text hover:opacity-90",
  secondary: "border border-line bg-surface text-text hover:bg-surface-2",
  quiet: "text-muted hover:text-text hover:bg-surface-2",
} as const;

export type ButtonVariant = keyof typeof buttonVariants;

export function buttonClass(variant: ButtonVariant = "primary", full?: boolean, className?: string): string {
  return cx(buttonBase, buttonVariants[variant], full && "w-full", className);
}
