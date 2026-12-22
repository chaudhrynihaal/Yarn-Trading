"use client";

import { useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { NEW_PARTY, NEW_WEAVING } from "@/lib/enums";
import type { AccountOption } from "./cashbook-row-form";

/**
 * Search-to-filter account picker for the cashbook row, with an "add as new
 * party/weaving" affordance when nothing matches what was typed.
 *
 * The text the user sees and types (`query`) is local, uncontrolled-feeling
 * state; the value actually submitted lives in two hidden inputs pointed at
 * the row's external <form> — see cashbook-row-form.tsx for why the form
 * lives outside the table. `selection` mirrors what those hidden inputs hold,
 * lifted to the parent so a successful save can clear it along with every
 * other field in the row.
 */
export function AccountCombobox({
  formId,
  options,
  selection,
  query,
  onChange,
}: {
  formId: string;
  options: AccountOption[];
  /** The value that will be submitted: "" | "PARTY:<id>" | "WEAVING:<id>" | "PARCHI:<id>" | NEW_PARTY | NEW_WEAVING */
  selection: string;
  /** What is shown/typed in the box. */
  query: string;
  onChange: (next: { selection: string; query: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const trimmed = query.trim();
  const needle = trimmed.toLowerCase();

  const filtered = useMemo(
    () => (needle ? options.filter((o) => o.label.toLowerCase().includes(needle)) : options),
    [options, needle],
  );

  const exactMatch = filtered.some((o) => o.label.toLowerCase() === needle);

  const groups = ["Parties", "Weavings", "Suppliers", "Bills"] as const;
  const grouped = groups
    .map((group) => ({ group, items: filtered.filter((o) => o.group === group) }))
    .filter((g) => g.items.length > 0);

  // "Create new" rows only make sense once there's something typed that
  // doesn't already exist — no point offering to add a blank or a duplicate.
  //
  // The plain "Add <name>" row creates a party — by far the more common
  // counterparty in a cashbook (most named entries are clients paying money
  // in). Weaving stays as an explicit second choice for the less common case,
  // rather than a third "as a new party" row that would just say the same
  // thing the plain row already does.
  const createRows =
    trimmed && !exactMatch
      ? ([
          { key: NEW_PARTY, label: `Add "${trimmed}"` },
          { key: NEW_WEAVING, label: `Add "${trimmed}" as a new weaving` },
        ] as const)
      : [];

  // Flattened for keyboard navigation, in the same order they're rendered.
  const flatOptions = [...grouped.flatMap((g) => g.items), ...createRows.map((c) => ({ value: c.key, label: c.label }))];

  function select(value: string, label: string) {
    onChange({ selection: value, query: label });
    setOpen(false);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!open && (e.key === "ArrowDown" || e.key === "Enter")) {
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, flatOptions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const picked = flatOptions[highlight];
      if (picked) select(picked.value, picked.label);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div
      ref={rootRef}
      className="relative"
      onBlur={(e) => {
        // Only close once focus has actually left the whole combobox — a
        // click inside (e.g. on an option) fires blur before its own click.
        if (!rootRef.current?.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <input type="hidden" form={formId} name="account" value={selection} readOnly />
      <input
        type="hidden"
        form={formId}
        name="newAccountName"
        value={selection === NEW_PARTY || selection === NEW_WEAVING ? trimmed : ""}
        readOnly
      />

      <input
        type="text"
        value={query}
        placeholder="Cash only…"
        onFocus={() => {
          setOpen(true);
          setHighlight(0);
        }}
        onChange={(e) => {
          // Typing invalidates whatever was previously selected until the
          // user picks again — matches how a search box normally behaves.
          onChange({ selection: "", query: e.target.value });
          setOpen(true);
          setHighlight(0);
        }}
        onKeyDown={handleKeyDown}
        className={clsx(
          "w-full min-w-0 border-0 bg-transparent p-0 text-sm text-ink",
          "placeholder:text-ink-faint focus:outline-none focus:ring-0",
        )}
      />

      {open ? (
        <div
          className="absolute left-0 top-full z-20 mt-1 max-h-64 w-56 overflow-y-auto
                     rounded-md border border-edge-strong bg-panel py-1 shadow-lg"
        >
          <ComboRow
            active={highlight === -1}
            onMouseEnter={() => setHighlight(-1)}
            onMouseDown={(e) => {
              e.preventDefault();
              select("", "");
            }}
          >
            <span className="text-ink-muted">Cash only…</span>
          </ComboRow>

          {grouped.map((g) => (
            <div key={g.group}>
              <p className="px-3 pb-0.5 pt-1.5 text-[10px] font-semibold uppercase tracking-widest text-ink-faint">
                {g.group}
              </p>
              {g.items.map((item) => {
                const index = flatOptions.findIndex((f) => f.value === item.value);
                return (
                  <ComboRow
                    key={item.value}
                    active={index === highlight}
                    onMouseEnter={() => setHighlight(index)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      select(item.value, item.label);
                    }}
                  >
                    {item.label}
                  </ComboRow>
                );
              })}
            </div>
          ))}

          {filtered.length === 0 && createRows.length === 0 ? (
            <p className="px-3 py-2 text-xs text-ink-faint">No matches</p>
          ) : null}

          {createRows.length > 0 ? (
            <div className="border-t border-edge">
              {createRows.map((row) => {
                const index = flatOptions.findIndex((f) => f.value === row.key);
                return (
                  <ComboRow
                    key={row.key}
                    active={index === highlight}
                    onMouseEnter={() => setHighlight(index)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      select(row.key, trimmed);
                    }}
                  >
                    <span className="flex items-center gap-2 text-accent">
                      <PlusBadge />
                      {row.label}
                    </span>
                  </ComboRow>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** The round "+" badge in front of each "create new" row. */
function PlusBadge() {
  return (
    <span
      aria-hidden
      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full
                 border border-accent text-[11px] leading-none"
    >
      +
    </span>
  );
}

function ComboRow({
  active,
  onMouseEnter,
  onMouseDown,
  children,
}: {
  active: boolean;
  onMouseEnter: () => void;
  onMouseDown: (e: React.MouseEvent) => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onMouseEnter={onMouseEnter}
      onMouseDown={onMouseDown}
      className={clsx(
        "block w-full truncate px-3 py-1.5 text-left text-sm",
        active ? "bg-accent-soft text-accent" : "text-ink hover:bg-panel-raised",
      )}
    >
      {children}
    </button>
  );
}
