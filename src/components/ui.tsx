import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

/**
 * Shared UI primitives.
 *
 * The whole app is deliberately dense — this is a ledger tool that is read the
 * way a register is read, so padding is tight and rows are short. Amber is
 * reserved for the primary action and the active nav item; using it elsewhere
 * would dilute what it signals.
 */

/* ------------------------------------------------------------------ Button */

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export const BUTTON_BASE =
  "inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 " +
  "text-sm font-medium transition-colors disabled:pointer-events-none " +
  "disabled:opacity-50 whitespace-nowrap";

export const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-ink hover:bg-accent-hover",
  secondary:
    "border border-edge-strong bg-panel text-ink hover:bg-panel-raised",
  ghost: "text-ink-muted hover:bg-panel-raised hover:text-ink",
  danger: "border border-negative/40 text-negative hover:bg-negative-soft",
};

export function Button({
  variant = "secondary",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant }) {
  return (
    <button
      className={clsx(BUTTON_BASE, BUTTON_VARIANTS[variant], className)}
      {...props}
    />
  );
}

export function LinkButton({
  variant = "secondary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return (
    <Link
      className={clsx(BUTTON_BASE, BUTTON_VARIANTS[variant], className)}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------- Card */

export function Card({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      // Radius, border and shadow come from the theme's card tokens rather
      // than Tailwind defaults, so restyling the theme restyles every panel.
      className={clsx(
        "rounded-[var(--radius-card)] border border-edge bg-panel",
        "shadow-[var(--shadow-card)]",
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-edge px-4 py-2.5">
      <div className="min-w-0">
        <h2 className="truncate text-sm font-semibold text-ink">{title}</h2>
        {subtitle ? (
          <p className="mt-0.5 truncate text-xs text-ink-muted">{subtitle}</p>
        ) : null}
      </div>
      {action ? <div className="no-print shrink-0">{action}</div> : null}
    </div>
  );
}

/* -------------------------------------------------------------- PageHeader */

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-ink">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-0.5 text-sm text-ink-muted">{subtitle}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="no-print flex flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ Inputs */

export function Label({ className, ...props }: ComponentProps<"label">) {
  return (
    <label
      className={clsx(
        "mb-1 block text-xs font-medium text-ink-muted",
        className,
      )}
      {...props}
    />
  );
}

const FIELD_BASE =
  "w-full rounded-md border border-edge-strong bg-panel px-2.5 py-1.5 " +
  "text-sm text-ink placeholder:text-ink-faint " +
  "disabled:cursor-not-allowed disabled:bg-panel-raised disabled:text-ink-muted";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={clsx(FIELD_BASE, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={clsx(FIELD_BASE, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea className={clsx(FIELD_BASE, "min-h-16", className)} {...props} />
  );
}

/** Label + field + optional hint/error, the standard form row. */
export function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
  className,
}: {
  label: string;
  hint?: string;
  error?: string;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? (
        <p className="mt-1 text-xs text-negative">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-xs text-ink-faint">{hint}</p>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------- Badge */

export function Badge({
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium",
        className,
      )}
      {...props}
    />
  );
}

/* ------------------------------------------------------------------- Table */

export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <div className="overflow-x-auto">
      <table
        className={clsx("w-full border-collapse text-sm", className)}
        {...props}
      />
    </div>
  );
}

export function Th({
  className,
  numeric,
  ...props
}: ComponentProps<"th"> & { numeric?: boolean }) {
  return (
    <th
      className={clsx(
        "border-b border-edge bg-panel-raised px-3 py-2 text-xs font-semibold " +
          "uppercase tracking-wide text-ink-muted",
        numeric ? "text-right" : "text-left",
        className,
      )}
      {...props}
    />
  );
}

export function Td({
  className,
  numeric,
  ...props
}: ComponentProps<"td"> & { numeric?: boolean }) {
  return (
    <td
      className={clsx(
        "border-b border-edge px-3 py-1.5 align-top",
        numeric && "text-right tnum font-mono",
        className,
      )}
      {...props}
    />
  );
}

export function Tr({ className, ...props }: ComponentProps<"tr">) {
  return (
    <tr className={clsx("hover:bg-panel-raised", className)} {...props} />
  );
}

/* -------------------------------------------------------------- EmptyState */

export function EmptyState({
  title,
  message,
  action,
}: {
  title: string;
  message?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
      <p className="text-sm font-medium text-ink">{title}</p>
      {message ? (
        <p className="max-w-md text-sm text-ink-muted">{message}</p>
      ) : null}
      {action ? <div className="no-print mt-2">{action}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------- Stat / KPI */

export function Stat({
  label,
  value,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "neutral" | "positive" | "negative" | "accent";
}) {
  const toneClass = {
    neutral: "text-ink",
    positive: "text-positive",
    negative: "text-negative",
    accent: "text-accent",
  }[tone];

  return (
    <Card className="px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
        {label}
      </p>
      <p className={clsx("mt-1 text-xl font-semibold tnum", toneClass)}>
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-xs text-ink-faint">{hint}</p> : null}
    </Card>
  );
}
