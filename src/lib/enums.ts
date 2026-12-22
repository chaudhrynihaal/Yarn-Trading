/**
 * String-enum values.
 *
 * These are stored as plain `String` columns rather than native database enums
 * so the schema is portable between SQLite (development) and PostgreSQL
 * (production). Validity is enforced here in TypeScript instead.
 */

export const ACCOUNT_TYPES = ["PARTY", "WEAVING", "SUPPLIER"] as const;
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
  "SUPPLIER_PAYMENT",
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
  SUPPLIER_PAYMENT: {
    label: "Payment to supplier",
    type: "PAYMENT",
    hint: "Settling what is owed to a yarn supplier.",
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
  "CONVERSION_LOT",
  "YARN_PURCHASE",
  "MANUAL",
] as const;
export type LedgerSourceType = (typeof LEDGER_SOURCE_TYPES)[number];

/**
 * Manually-set credit-terms status for a cashbook row. Not auto-computed —
 * the client's own reference sheet left this column blank rather than derive
 * it from a rule, so this app doesn't invent one either.
 */
export const CASHBOOK_STATUSES = ["PENDING", "PAID", "OVERDUE"] as const;
export type CashbookStatus = (typeof CASHBOOK_STATUSES)[number];

export const CASHBOOK_STATUS_LABELS: Record<CashbookStatus, string> = {
  PENDING: "Pending",
  PAID: "Paid",
  OVERDUE: "Overdue",
};

export function isCashbookStatus(value: string): value is CashbookStatus {
  return (CASHBOOK_STATUSES as readonly string[]).includes(value);
}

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
  SUPPLIER: "Supplier",
};

/**
 * Yarn types tracked on a weaving quality's purchase log and conversion
 * lots. TANA = warp, BANA = weft, DORA = binding/selvedge thread — the
 * client's own terms, kept verbatim rather than translated.
 */
export const YARN_TYPES = ["TANA", "BANA", "DORA"] as const;
export type YarnType = (typeof YARN_TYPES)[number];

export const YARN_TYPE_LABELS: Record<YarnType, string> = {
  TANA: "Tana (warp)",
  BANA: "Bana (weft)",
  DORA: "Dora",
};

export function isYarnType(value: string): value is YarnType {
  return (YARN_TYPES as readonly string[]).includes(value);
}

/**
 * Sentinel value used by the party dropdown to mean "create a new one from
 * the fields below".
 *
 * Lives here rather than beside the action that consumes it, because a
 * "use server" module may only export async functions.
 *
 * The new record is created inside the same transaction as the deal, so a
 * dispatch that fails validation never leaves a stray party behind.
 */
export const NEW_ACCOUNT = "__new__";

/**
 * Sentinels for the cashbook row's account combobox, which — unlike the
 * dispatch form's party-only dropdown — covers both parties and weavings, so
 * a single NEW_ACCOUNT sentinel would not say which kind to create. Both
 * created the same way: inside the cashbook entry's own transaction, so a
 * failed entry never leaves a stray party or weaving behind.
 */
export const NEW_PARTY = "__new_party__";
export const NEW_WEAVING = "__new_weaving__";
