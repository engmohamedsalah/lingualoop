import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import type { Skill } from "@lingualoop/types";
import { SKILL_COLORS } from "@lingualoop/types";

/* ---------- primitives matching the mockup design system ---------- */

const inputBase =
  "min-h-11 w-full rounded-xl border border-outline-variant bg-surface-container-lowest/60 px-4 py-2.5 text-body-md text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 transition-colors";

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={[inputBase, props.className].filter(Boolean).join(" ")} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={[inputBase, props.className].filter(Boolean).join(" ")} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={[inputBase, props.className].filter(Boolean).join(" ")} />;
}

export function Label({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-label-caps font-semibold uppercase tracking-wider text-on-surface-variant">
      {children}
    </label>
  );
}

type ButtonVariant = "primary" | "ghost" | "danger" | "soft";

export function Button({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  const styles: Record<ButtonVariant, string> = {
    primary: "bg-primary text-on-primary shadow-pop active:translate-y-[4px] active:shadow-none",
    ghost: "text-on-surface-variant hover:bg-surface-container-high",
    danger: "bg-error text-on-error",
    soft: "bg-surface-container text-on-surface border border-outline-variant/40 hover:bg-surface-container-high",
  };
  return (
    <button
      {...props}
      className={[
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-label-caps font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50",
        styles[variant],
        className,
      ].filter(Boolean).join(" ")}
    />
  );
}

export function GlassCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={[
        "rounded-2xl border border-white/40 bg-white/70 shadow-glass backdrop-blur-md",
        className,
      ].filter(Boolean).join(" ")}
    >
      {children}
    </div>
  );
}

export function Chip({
  children,
  color,
  active,
  onClick,
  title,
}: {
  children: ReactNode;
  color?: string;
  active?: boolean;
  onClick?: () => void;
  title?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={active ?? undefined}
      onClick={onClick}
      className={[
        "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 py-1.5 text-body-sm font-semibold transition-colors",
        active ? "border-primary bg-primary text-on-primary" : "border-outline-variant text-on-surface-variant hover:border-primary",
      ].filter(Boolean).join(" ")}
      style={color && !active ? { color, borderColor: `${color}55`, background: `${color}14` } : undefined}
    >
      {children}
    </button>
  );
}

export function SkillDot({ skill }: { skill: Skill }) {
  return <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: SKILL_COLORS[skill] }} />;
}

export function SkillBadge({ skill }: { skill: Skill }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
      style={{ color: SKILL_COLORS[skill], background: `${SKILL_COLORS[skill]}1a` }}
    >
      {skill}
    </span>
  );
}

export function LevelBadge({ level }: { level: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-surface-container-high px-2.5 py-0.5 text-[11px] font-bold text-on-surface-variant">
      {level}
    </span>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="relative h-11 w-11 shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
    >
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 top-2.5 h-6 rounded-full transition-colors ${checked ? "bg-primary" : "bg-outline-variant"}`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "right-0.5" : "left-0.5"}`}
        />
      </span>
    </button>
  );
}

export function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <div className="fixed left-1/2 top-6 z-[110] -translate-x-1/2">
      <div className="flex items-center gap-2 rounded-xl bg-on-surface px-5 py-3 text-inverse-on-surface shadow-lg">
        <span className="material-symbols-outlined text-skill-listening" data-weight="fill">
          check_circle
        </span>
        <span className="text-body-sm font-semibold">{message}</span>
        <button onClick={onClose} className="ml-2 inline-flex min-h-11 min-w-11 items-center justify-center text-inverse-on-surface/70 hover:text-inverse-on-surface" aria-label="Dismiss">
          ✕
        </button>
      </div>
    </div>
  );
}
