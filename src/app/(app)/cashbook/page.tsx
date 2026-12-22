import Link from "next/link";
import { format } from "date-fns";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { cashPositionPaisa } from "@/lib/queries";
import { rangeParamsFrom, resolveRange } from "@/lib/range";
import { searchQueryFrom } from "@/lib/query-string";
import {
  Card,
  CardHeader,
  PageHeader,
  Stat,
  Table,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { Money } from "@/components/money-display";
import { formatMoneyLoose } from "@/lib/money";
import { DateRangeFilter } from "@/components/date-range-filter";
import { PrintButton } from "@/components/print-button";
import { DeleteForm } from "@/components/action-form";
import {
  CashbookEntryFormProvider,
  CashbookRowForm,
  EditEntryButton,
  type AccountOption,
  type EditableEntry,
} from "@/components/forms/cashbook-row-form";
import { deleteCashbookAction } from "@/app/actions/cashbook";
import { PrintHeader } from "@/components/print-header";
import { ExportCsvButton } from "@/components/export-csv-button";
import {
  CASHBOOK_CATEGORIES,
  CASHBOOK_CATEGORY_META,
  CASHBOOK_STATUS_LABELS,
  isCashbookCategory,
  type CashbookStatus,
} from "@/lib/enums";

export const metadata: Metadata = { title: "Cashbook" };

export default async function CashbookPage({ searchParams }: PageProps<"/cashbook">) {
  const params = await searchParams;
  const range = resolveRange(rangeParamsFrom(params));

  const categoryFilter =
    typeof params.category === "string" && isCashbookCategory(params.category)
      ? params.category
      : undefined;

  const dateWhere =
    range.from || range.to
      ? {
          date: {
            ...(range.from && { gte: range.from }),
            ...(range.to && { lte: range.to }),
          },
        }
      : {};

  const where = {
    deletedAt: null,
    ...dateWhere,
    ...(categoryFilter ? { category: categoryFilter } : {}),
  };

  const [entries, parties, weavings, suppliers, parchiRows, openingPaisa, settings] =
    await Promise.all([
      db.cashbookEntry.findMany({
        where,
        include: {
          party: { select: { id: true, name: true } },
          weaving: { select: { id: true, name: true } },
          supplier: { select: { id: true, name: true } },
          deal: { select: { id: true, dealNo: true } },
          pakkiParchi: { select: { id: true, parchiNo: true } },
        },
        orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      }),
      db.party.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
      db.weaving.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
      db.supplier.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
      db.pakkiParchi.findMany({
        where: { deletedAt: null },
        select: { id: true, parchiNo: true, partyNameSnapshot: true },
        orderBy: { issueDate: "desc" },
      }),
      // Anything before the window is the balance the period opens with.
      range.from
        ? cashPositionPaisa({ to: new Date(range.from.getTime() - 1) })
        : Promise.resolve(0),
      db.settings.findUnique({ where: { id: "singleton" } }),
    ]);

  // One selector covers parties, weavings and unpaid bills — see the action
  // for how each kind maps to a category automatically.
  const accounts: AccountOption[] = [
    ...parties.map((p) => ({ value: `PARTY:${p.id}`, label: p.name, group: "Parties" })),
    ...weavings.map((w) => ({ value: `WEAVING:${w.id}`, label: w.name, group: "Weavings" })),
    ...suppliers.map((s) => ({
      value: `SUPPLIER:${s.id}`,
      label: s.name,
      group: "Suppliers",
    })),
    ...parchiRows.map((p) => ({
      value: `PARCHI:${p.id}`,
      label: `${p.parchiNo} — ${p.partyNameSnapshot}`,
      group: "Bills",
    })),
  ];

  const categoryLinks = [
    { label: "All categories", href: hrefWith(params, { category: undefined }), active: !categoryFilter },
    ...CASHBOOK_CATEGORIES.map((category) => ({
      label: CASHBOOK_CATEGORY_META[category].label,
      href: hrefWith(params, { category }),
      active: categoryFilter === category,
    })),
  ];

  // Running balance has to be built oldest-first — each row's figure is only
  // meaningful as "opening plus everything up to and including this row".
  // `entries` itself is fetched in that order for exactly this reason.
  // Folded rather than accumulated into an outer variable, so nothing is
  // mutated while the component renders.
  const rows = entries.reduce<
    { entry: (typeof entries)[number]; balancePaisa: number }[]
  >((acc, entry) => {
    const previous = acc.at(-1)?.balancePaisa ?? openingPaisa;
    const delta = entry.type === "RECEIPT" ? entry.amountPaisa : -entry.amountPaisa;
    acc.push({ entry, balancePaisa: previous + delta });
    return acc;
  }, []);

  const closingPaisa = rows.at(-1)?.balancePaisa ?? openingPaisa;

  // Newest first for READING — a register is worked chronologically, but it's
  // read starting from what just happened. Each row keeps the balance figure
  // computed above, which still means "as of this row's own date".
  const displayRows = [...rows].reverse();

  const totalIn = entries
    .filter((e) => e.type === "RECEIPT")
    .reduce((s, e) => s + e.amountPaisa, 0);
  const totalOut = entries
    .filter((e) => e.type === "PAYMENT")
    .reduce((s, e) => s + e.amountPaisa, 0);

  // A running cash balance is only meaningful across every category, so the
  // Balance column is dropped when the list is filtered to one.
  const showBalanceColumn = !categoryFilter;
  // Date, Name, In, Out, Notes, Due date, Status, [Balance], Action.
  const columnCount = 8 + (showBalanceColumn ? 1 : 0);

  return (
    <>
      <PrintHeader
        businessName={settings?.businessName ?? "ALI SAPNA FABRICS"}
        title="Cashbook"
        subtitle={range.label}
      />

      <PageHeader
        title="Cashbook"
        subtitle={
          categoryFilter
            ? `${CASHBOOK_CATEGORY_META[categoryFilter].label} · ${range.label}`
            : `${range.label} · single combined cash position`
        }
        actions={
          <>
            <ExportCsvButton
              href={`/api/export/cashbook?${searchQueryFrom(params)}`}
            />
            <PrintButton />
          </>
        }
      />

      <DateRangeFilter
        basePath="/cashbook"
        range={range}
        extra={{ category: categoryFilter }}
      />

      <div className="no-print mb-3 flex flex-wrap gap-1.5">
        {categoryLinks.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={
              "rounded-md px-2.5 py-1 text-xs font-medium transition-colors " +
              (link.active
                ? "bg-accent text-accent-ink"
                : "border border-edge-strong text-ink-muted hover:bg-panel-raised hover:text-ink")
            }
          >
            {link.label}
          </Link>
        ))}
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        {categoryFilter ? (
          <>
            <Stat
              label="Entries"
              value={entries.length}
              hint={CASHBOOK_CATEGORY_META[categoryFilter].label}
            />
            <Stat label="Received" value={<Money paisa={totalIn} />} tone="positive" />
            <Stat label="Paid" value={<Money paisa={totalOut} />} tone="negative" />
            <Stat
              label="Net"
              value={<Money paisa={totalIn - totalOut} />}
              hint="This category only"
            />
          </>
        ) : (
          <>
            <Stat label="Opening" value={<Money paisa={openingPaisa} />} hint="Brought forward" />
            <Stat label="Received" value={<Money paisa={totalIn} />} tone="positive" />
            <Stat label="Paid" value={<Money paisa={totalOut} />} tone="negative" />
            <Stat
              label="Closing balance"
              value={<Money paisa={closingPaisa} />}
              tone={closingPaisa < 0 ? "negative" : "neutral"}
              hint="Cash in hand"
            />
          </>
        )}
      </div>

      {/* The entry form is one row of this table, not a separate form
          alongside it — see cashbook-row-form.tsx for why the <form> tag
          itself has to live outside the table. */}
      <CashbookEntryFormProvider>
        <Card>
          <CardHeader
            title="Entries"
            subtitle={`${entries.length} in this period · fill in the top row to add one`}
          />
          <Table>
            <thead>
              <tr>
                <Th className="w-28">Date</Th>
                <Th className="w-44">Party Name</Th>
                <Th numeric className="w-28">Cash In</Th>
                <Th numeric className="w-28">Cash Out</Th>
                <Th>Notes</Th>
                <Th className="w-28">Due Date</Th>
                <Th className="w-24">Status</Th>
                {showBalanceColumn ? <Th numeric className="w-36">Total Balance</Th> : null}
                <Th className="no-print w-20" />
              </tr>
            </thead>
            <tbody>
              <CashbookRowForm
                accounts={accounts}
                columnCount={columnCount}
                showBalanceColumn={showBalanceColumn}
              />

              {rows.length === 0 ? (
                <tr>
                  <td colSpan={columnCount} className="px-3 py-8 text-center text-sm text-ink-faint">
                    No entries yet — add one above.
                  </td>
                </tr>
              ) : (
                displayRows.map(({ entry, balancePaisa }) => {
                  const account = entry.party ?? entry.weaving ?? entry.supplier;
                  const accountHref = entry.party
                    ? `/parties/${entry.party.id}`
                    : entry.weaving
                      ? `/weavings/${entry.weaving.id}`
                      : entry.supplier
                        ? `/suppliers/${entry.supplier.id}`
                        : null;

                  const categoryLabel =
                    CASHBOOK_CATEGORY_META[
                      entry.category as keyof typeof CASHBOOK_CATEGORY_META
                    ]?.label ?? entry.category;

                  // Deal-generated narrations ("D-0003 · advance against
                  // dispatch") only restate the category and the deal chip
                  // shown alongside, so they are dropped in favour of the
                  // category label for those rows.
                  const description = entry.systemGenerated
                    ? categoryLabel
                    : entry.narration || categoryLabel;

                  // Reconstructs the AccountCombobox selector this row was
                  // originally saved with, so Edit reloads the same account.
                  const accountValue = entry.pakkiParchiId
                    ? `PARCHI:${entry.pakkiParchiId}`
                    : entry.partyId
                      ? `PARTY:${entry.partyId}`
                      : entry.weavingId
                        ? `WEAVING:${entry.weavingId}`
                        : entry.supplierId
                          ? `SUPPLIER:${entry.supplierId}`
                          : "";
                  const accountLabel = entry.pakkiParchi
                    ? `${entry.pakkiParchi.parchiNo} — ${account?.name ?? ""}`
                    : (account?.name ?? "");

                  const editableEntry: EditableEntry = {
                    id: entry.id,
                    date: entry.date,
                    account: accountValue,
                    accountLabel,
                    type: entry.type as "RECEIPT" | "PAYMENT",
                    amountPaisa: entry.amountPaisa,
                    narration: entry.narration,
                    dueDate: entry.dueDate,
                    status: entry.status,
                  };

                  return (
                    <Tr key={entry.id}>
                      <Td className="whitespace-nowrap tnum font-mono text-ink-muted">
                        {format(entry.date, "yyyy-MM-dd")}
                      </Td>

                      <Td>
                        {account ? (
                          accountHref ? (
                            <Link href={accountHref} className="text-accent hover:underline">
                              {account.name}
                            </Link>
                          ) : (
                            account.name
                          )
                        ) : (
                          <span className="text-ink-faint">Cash only</span>
                        )}
                      </Td>

                      <Td numeric>
                        {entry.type === "RECEIPT"
                          ? formatMoneyLoose(entry.amountPaisa)
                          : null}
                      </Td>
                      <Td numeric>
                        {entry.type === "PAYMENT"
                          ? formatMoneyLoose(entry.amountPaisa)
                          : null}
                      </Td>

                      <Td>
                        <span className={entry.narration ? "text-ink" : "text-ink-muted"}>
                          {description}
                        </span>
                        {entry.deal ? (
                          <Link
                            href={`/deals/${entry.deal.id}`}
                            className="ml-1.5 text-[11px] text-accent hover:underline"
                          >
                            {entry.deal.dealNo}
                          </Link>
                        ) : null}
                        {entry.pakkiParchi ? (
                          <Link
                            href={`/pakki-parchi/${entry.pakkiParchi.id}`}
                            className="ml-1.5 text-[11px] text-accent hover:underline"
                          >
                            {entry.pakkiParchi.parchiNo}
                          </Link>
                        ) : null}
                      </Td>

                      <Td className="whitespace-nowrap text-ink-muted">
                        {entry.dueDate ? format(entry.dueDate, "yyyy-MM-dd") : "—"}
                      </Td>
                      <Td className="text-ink-muted">
                        {entry.status
                          ? (CASHBOOK_STATUS_LABELS[entry.status as CashbookStatus] ?? entry.status)
                          : "—"}
                      </Td>

                      {showBalanceColumn ? (
                        <Td numeric className="font-semibold">
                          {formatMoneyLoose(balancePaisa)}
                        </Td>
                      ) : null}

                      <Td className="no-print">
                        <div className="flex items-center gap-2">
                          <EditEntryButton entry={editableEntry} />
                          <DeleteForm
                            action={deleteCashbookAction}
                            id={entry.id}
                            label="Delete"
                            confirm={
                              entry.systemGenerated
                                ? "This entry was created by a deal — deleting it here also reverses its ledger posting, but does not update the deal's own recorded figures. Delete anyway?"
                                : "Delete this cashbook entry? Its ledger posting is reversed too."
                            }
                          />
                        </div>
                      </Td>
                    </Tr>
                  );
                })
              )}

              {/* Chronologically the oldest line on the page, so — reading
                  newest-first — it belongs at the bottom, right above the
                  totals it feeds into. */}
              {categoryFilter || openingPaisa === 0 ? null : (
                <Tr className="bg-panel-raised">
                  <Td className="text-ink-muted">—</Td>
                  <Td colSpan={2} className="italic text-ink-muted">
                    Opening balance
                  </Td>
                  <Td numeric className="text-ink-faint">—</Td>
                  <Td className="italic text-ink-muted" />
                  <Td className="text-ink-faint">—</Td>
                  <Td className="text-ink-faint">—</Td>
                  <Td numeric className="font-semibold">
                    {formatMoneyLoose(openingPaisa)}
                  </Td>
                  <Td className="no-print" />
                </Tr>
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-edge-strong font-semibold">
                <Td colSpan={2} className="text-right text-ink-muted">
                  Totals
                </Td>
                <Td numeric>{formatMoneyLoose(totalIn)}</Td>
                <Td numeric>{formatMoneyLoose(totalOut)}</Td>
                <Td />
                <Td />
                <Td />
                {showBalanceColumn ? (
                  <Td numeric>{formatMoneyLoose(closingPaisa)}</Td>
                ) : null}
                <Td className="no-print" />
              </tr>
            </tfoot>
          </Table>
        </Card>
      </CashbookEntryFormProvider>
    </>
  );
}

/**
 * Builds a cashbook URL from the current query string with some keys replaced,
 * so switching category keeps the selected period and vice versa.
 */
function hrefWith(
  params: Record<string, string | string[] | undefined>,
  overrides: Record<string, string | undefined>,
): string {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (key in overrides) continue;
    if (typeof value === "string" && value) search.set(key, value);
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (value) search.set(key, value);
  }

  const query = search.toString();
  return query ? `/cashbook?${query}` : "/cashbook";
}
