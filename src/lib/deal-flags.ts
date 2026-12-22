import { addDays, differenceInCalendarDays, startOfDay } from "date-fns";
import type { DealStatus } from "./enums";

/**
 * Ageing flags for unsettled deals.
 *
 * Two thresholds are in use:
 *   REMINDER (day 7)  — soft nudge that a deal is approaching its cycle end
 *   OVERDUE  (day 15) — the primary flag; the payment cycle has elapsed
 */

export type DealFlag = "NONE" | "REMINDER" | "DUE_SOON" | "OVERDUE";

export const DEAL_FLAG_LABELS: Record<DealFlag, string> = {
  NONE: "On track",
  REMINDER: "7-day reminder",
  DUE_SOON: "Due soon",
  OVERDUE: "Overdue",
};

/** Standard due date for a dispatch. */
export function dueDateFor(dispatchDate: Date, cycleDays: number): Date {
  return addDays(startOfDay(dispatchDate), cycleDays);
}

export function dealFlag(input: {
  dispatchDate: Date;
  dueDate: Date;
  status: DealStatus;
  reminderDays: number;
  asOf?: Date;
}): DealFlag {
  // A closed deal is fully paid and billed — it can never be overdue.
  if (input.status === "CLOSED") return "NONE";

  const asOf = startOfDay(input.asOf ?? new Date());
  const daysSinceDispatch = differenceInCalendarDays(
    asOf,
    startOfDay(input.dispatchDate),
  );
  const daysUntilDue = differenceInCalendarDays(
    startOfDay(input.dueDate),
    asOf,
  );

  if (daysUntilDue < 0) return "OVERDUE";
  if (daysUntilDue <= 2) return "DUE_SOON";
  if (daysSinceDispatch >= input.reminderDays) return "REMINDER";
  return "NONE";
}

/**
 * Theme tokens for each flag, kept next to the logic that produces them.
 *
 * The ramp escalates informational -> warning -> danger, so urgency is legible
 * from colour alone without needing to read the label.
 */
export const DEAL_FLAG_STYLES: Record<DealFlag, string> = {
  NONE: "bg-panel-raised text-ink-muted",
  REMINDER: "bg-info-soft text-info",
  DUE_SOON: "bg-warning-soft text-warning",
  OVERDUE: "bg-negative-soft text-negative",
};

/** Sort order for dashboards: most urgent first. */
export const DEAL_FLAG_PRIORITY: Record<DealFlag, number> = {
  OVERDUE: 0,
  DUE_SOON: 1,
  REMINDER: 2,
  NONE: 3,
};
