"use client";

import { useActionState } from "react";
import type { ReactNode } from "react";
import clsx from "clsx";
import { IDLE, type ActionState } from "@/lib/form";
import { Button } from "./ui";

type ServerAction = (
  prev: ActionState,
  form: FormData,
) => Promise<ActionState>;

/**
 * Wraps a server action with pending state and error reporting, so individual
 * pages only have to lay out their fields.
 *
 * Field errors are listed together above the submit button rather than shown
 * inline. These are short forms, and one list keeps the layout stable instead
 * of shifting rows as messages appear and disappear.
 */
export function ActionForm({
  action,
  children,
  submitLabel = "Save",
  pendingLabel,
  variant = "primary",
  className,
  footer,
  onDoneMessage,
}: {
  action: ServerAction;
  children: ReactNode;
  submitLabel?: string;
  pendingLabel?: string;
  variant?: "primary" | "secondary" | "danger";
  className?: string;
  footer?: ReactNode;
  /** Shown after a successful action that stays on the same page. */
  onDoneMessage?: string;
}) {
  const [state, formAction, pending] = useActionState(action, IDLE);
  const fieldErrors = Object.entries(state.fieldErrors ?? {});

  return (
    <form action={formAction} className={clsx("space-y-3", className)}>
      {children}

      {state.error ? (
        <div
          role="alert"
          className="rounded-md border border-negative/40 bg-negative-soft px-3 py-2"
        >
          <p className="text-xs font-medium text-negative">{state.error}</p>
          {fieldErrors.length > 0 ? (
            <ul className="mt-1 list-inside list-disc text-xs text-negative">
              {fieldErrors.map(([field, message]) => (
                <li key={field}>{message}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {state.ok && onDoneMessage ? (
        <p role="status" className="text-xs text-positive">
          {onDoneMessage}
        </p>
      ) : null}

      <div className="flex items-center gap-2">
        <Button type="submit" variant={variant} disabled={pending}>
          {pending ? (pendingLabel ?? "Saving…") : submitLabel}
        </Button>
        {footer}
      </div>
    </form>
  );
}

/**
 * Destructive action behind a confirmation. Everything here is a soft delete,
 * but it still moves balances, so it should never be one stray click.
 */
export function DeleteForm({
  action,
  id,
  label = "Delete",
  confirm = "Delete this record? It will be hidden from the books but kept in the audit trail.",
}: {
  action: ServerAction;
  id: string;
  label?: string;
  confirm?: string;
}) {
  const [state, formAction, pending] = useActionState(action, IDLE);

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm(confirm)) event.preventDefault();
      }}
      className="inline-flex flex-col items-start gap-1"
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="danger" disabled={pending}>
        {pending ? "Deleting…" : label}
      </Button>
      {state.error ? (
        <p role="alert" className="max-w-xs text-xs text-negative">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
