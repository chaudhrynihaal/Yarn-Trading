import { rupeesToPaisa } from "./money";

/**
 * FormData parsing.
 *
 * Server actions receive everything as strings. These helpers turn that into
 * trusted values and collect field-level errors, so an action never half-writes
 * a record on bad input.
 */

export type ActionState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
};

export const IDLE: ActionState = {};

export class FieldErrors {
  private errors: Record<string, string> = {};

  add(field: string, message: string): void {
    // Keep the first message per field — it is closest to the root cause.
    if (!this.errors[field]) this.errors[field] = message;
  }

  get any(): boolean {
    return Object.keys(this.errors).length > 0;
  }

  toState(message = "Please correct the highlighted fields."): ActionState {
    return { error: message, fieldErrors: this.errors };
  }
}

export function str(form: FormData, key: string): string {
  return String(form.get(key) ?? "").trim();
}

export function requiredStr(
  form: FormData,
  key: string,
  errors: FieldErrors,
  label: string,
): string {
  const value = str(form, key);
  if (!value) errors.add(key, `${label} is required.`);
  return value;
}

export function optionalId(form: FormData, key: string): string | null {
  const value = str(form, key);
  return value === "" ? null : value;
}

/** A quantity of meters. Rejects negatives; blank counts as 0. */
export function meters(
  form: FormData,
  key: string,
  errors: FieldErrors,
  label: string,
  opts?: { required?: boolean },
): number {
  const raw = str(form, key);
  if (raw === "") {
    if (opts?.required) errors.add(key, `${label} is required.`);
    return 0;
  }
  const value = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(value)) {
    errors.add(key, `${label} must be a number.`);
    return 0;
  }
  if (value < 0) {
    errors.add(key, `${label} cannot be negative.`);
    return 0;
  }
  return Math.round(value * 1000) / 1000;
}

/** A money field typed in rupees, stored as integer paisa. */
export function money(
  form: FormData,
  key: string,
  errors: FieldErrors,
  label: string,
  opts?: { required?: boolean; allowNegative?: boolean },
): number {
  const raw = str(form, key);
  if (raw === "") {
    if (opts?.required) errors.add(key, `${label} is required.`);
    return 0;
  }
  const value = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(value)) {
    errors.add(key, `${label} must be an amount.`);
    return 0;
  }
  if (value < 0 && !opts?.allowNegative) {
    errors.add(key, `${label} cannot be negative.`);
    return 0;
  }
  return rupeesToPaisa(value);
}

/** A date field. Blank falls back to today unless the field is required. */
export function date(
  form: FormData,
  key: string,
  errors: FieldErrors,
  label: string,
  opts?: { required?: boolean },
): Date {
  const raw = str(form, key);
  if (raw === "") {
    if (opts?.required) errors.add(key, `${label} is required.`);
    return new Date();
  }
  // `yyyy-MM-dd` from a date input is parsed as UTC midnight; anchor it to
  // local noon so the displayed day never shifts by a timezone offset.
  const parsed = new Date(`${raw}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    errors.add(key, `${label} is not a valid date.`);
    return new Date();
  }
  return parsed;
}

/** A percentage, e.g. commission. */
export function percent(
  form: FormData,
  key: string,
  errors: FieldErrors,
  label: string,
): number {
  const raw = str(form, key);
  if (raw === "") return 0;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    errors.add(key, `${label} must be between 0 and 100.`);
    return 0;
  }
  return value;
}

/** Value for an <input type="date">. */
export function toDateInput(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
