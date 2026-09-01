"use client";

import { useActionState } from "react";
import { cancelPakkiParchiAction } from "@/app/actions/deals";
import { IDLE } from "@/lib/form";
import { Button } from "@/components/ui";

/**
 * Cancels an issued bill and reopens the deal for correction. The weaving
 * credit that issuing created is reversed, and the parchi number is retired
 * rather than reused.
 */
export function CancelParchiForm({ dealId }: { dealId: string }) {
  const [state, formAction, pending] = useActionState(
    cancelPakkiParchiAction,
    IDLE,
  );

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (
          !window.confirm(
            "Cancel this Pakki Parchi? The weaving credit is reversed and the deal reopens for correction.",
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={dealId} />
      <Button type="submit" variant="danger" disabled={pending}>
        {pending ? "Cancelling…" : "Cancel Pakki Parchi"}
      </Button>
      {state.error ? (
        <p role="alert" className="mt-1 text-xs text-negative">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
