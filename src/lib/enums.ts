/**
 * String-enum values.
 *
 * These are stored as plain `String` columns rather than native database enums
 * so the schema is portable between SQLite (development) and PostgreSQL
 * (production). Validity is enforced here in TypeScript instead.
 */

export const ACCOUNT_TYPES = ["PARTY", "WEAVING", "BROKER"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const DEAL_STATUSES = ["DISPATCHED", "SETTLED", "CLOSED"] as const;
export type DealStatus = (typeof DEAL_STATUSES)[number];

export const CASHBOOK_TYPES = ["RECEIPT", "PAYMENT"] as const;
export type CashbookType = (typeof CASHBOOK_TYPES)[number];

/**
 * What a cashbook entry was for.
 *
 * Categories are bound to a `type` — a receipt category can never be used on a
 * payment, which is checked on save. `PAKKI_PARCHI` additionally carries a link
 * to the specific bill the money was received against.
 */
export const CASHBOOK_CATEGORIES = [
  // Receipts
  "PAKKI_PARCHI",
  "ADVANCE",
  "DEAL_PAYMENT",
  "OTHER_RECEIPT",
  // Payments
  "WEAVING_PAYMENT",
  "BROKER_PAYMENT",
  "EXPENSE",
  "OTHER_PAYMENT",
] as const;
export type CashbookCategory = (typeof CASHBOOK_CATEGORIES)[number];

export const CASHBOOK_CATEGORY_META: Record<
  CashbookCategory,
  { label: string; type: CashbookType; hint?: string }
> = {
  PAKKI_PARCHI: {
    label: "Against Pakki Parchi",
    type: "RECEIPT",
    hint: "Money received against an issued bill.",
  },
  ADVANCE: {
    label: "Advance against dispatch",
    type: "RECEIPT",
    hint: "Upfront part-payment taken when goods were sent.",
  },
  DEAL_PAYMENT: {
    label: "Deal payment",
    type: "RECEIPT",
    hint: "Payment during the 15-day cycle, before the bill is raised.",
  },
  OTHER_RECEIPT: { label: "Other receipt", type: "RECEIPT" },

  WEAVING_PAYMENT: {
    label: "Payment to weaving",
    type: "PAYMENT",
    hint: "Settling what is owed to a loom.",
  },
  BROKER_PAYMENT: {
    label: "Payment to broker",
    type: "PAYMENT",
    hint: "Commission and checkry paid out.",
  },
  EXPENSE: { label: "Business expense", type: "PAYMENT" },
  OTHER_PAYMENT: { label: "Other payment", type: "PAYMENT" },
};

export function categoriesFor(type: CashbookType): CashbookCategory[] {
  return CASHBOOK_CATEGORIES.filter(
    (category) => CASHBOOK_CATEGORY_META[category].type === type,
  );
}

export function isCashbookCategory(value: string): value is CashbookCategory {
  return (CASHBOOK_CATEGORIES as readonly string[]).includes(value);
}

export const LEDGER_SOURCE_TYPES = [
  "OPENING",
  "CASHBOOK",
  "DEAL_DISPATCH",
  "SETTLEMENT",
  "PAKKI_PARCHI",
  "MANUAL",
] as const;
export type LedgerSourceType = (typeof LEDGER_SOURCE_TYPES)[number];

export const AUDIT_ACTIONS = ["CREATE", "UPDATE", "DELETE", "RESTORE"] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Ledger rows the user may edit directly; the rest are system-generated. */
export function isManualLedgerSource(source: string): boolean {
  return source === "MANUAL" || source === "OPENING";
}

export const DEAL_STATUS_LABELS: Record<DealStatus, string> = {
  DISPATCHED: "Dispatched",
  SETTLED: "Settled",
  CLOSED: "Closed",
};

export const CASHBOOK_TYPE_LABELS: Record<CashbookType, string> = {
  RECEIPT: "Receipt",
  PAYMENT: "Payment",
};

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  PARTY: "Party",
  WEAVING: "Weaving",
  BROKER: "Broker",
};

/**
 * Sentinel value used by the party and broker dropdowns to mean "create a new
 * one from the fields below".
 *
 * Lives here rather than beside the action that consumes it, because a
 * "use server" module may only export async functions.
 *
 * The new record is created inside the same transaction as the deal, so a
 * dispatch that fails validation never leaves a stray party behind.
 */
export const NEW_ACCOUNT = "__new__";
