import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { AuditAction } from "./enums";

/**
 * Audit trail.
 *
 * Nothing financial is ever hard-deleted; records are marked with `deletedAt`
 * and every create/update/delete writes a row here with a JSON snapshot of the
 * state before and after. This is what makes "who changed this balance, and
 * when" answerable months later.
 *
 * Always called with the SAME transaction client as the change it records, so
 * an audit row can never exist for a change that was rolled back — or vice
 * versa.
 */

export async function writeAudit(
  tx: Prisma.TransactionClient,
  input: {
    entityType: string;
    entityId: string;
    action: AuditAction;
    before?: unknown;
    after?: unknown;
    summary?: string;
    userId?: string;
  },
): Promise<void> {
  await tx.auditLog.create({
    data: {
      entityType: input.entityType,
      entityId: input.entityId,
      action: input.action,
      beforeJson: input.before ? safeStringify(input.before) : null,
      afterJson: input.after ? safeStringify(input.after) : null,
      summary: input.summary ?? "",
      userId: input.userId ?? null,
    },
  });
}

/** Dates serialise to ISO; anything non-serialisable is dropped rather than thrown. */
function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value, (_key, v) =>
      v instanceof Date ? v.toISOString() : v,
    );
  } catch {
    return '{"error":"could not serialise snapshot"}';
  }
}
