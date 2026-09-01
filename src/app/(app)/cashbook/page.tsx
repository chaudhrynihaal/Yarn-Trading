import Link from "next/link";
import { format } from "date-fns";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { cashPositionPaisa } from "@/lib/queries";
import { rangeParamsFrom, resolveRange } from "@/lib/range";
import {
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  Stat,
  Table,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { Money } from "@/components/money-display";
import { DateRangeFilter } from "@/components/date-range-filter";
import { PrintButton } from "@/components/print-button";
import { DeleteForm } from "@/components/action-form";
import {
  CashbookForm,
  type CounterpartyOption,
  type ParchiOption,
} from "@/components/forms/cashbook-form";
import { deleteCashbookAction } from "@/app/actions/cashbook";
import { PrintHeader } from "@/components/print-header";
import {
  CASHBOOK_CATEGORIES,
  CASHBOOK_CATEGORY_META,
  isCashbookCategory,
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

  const [entries, parties, weavings, brokers, parchiRows, openingPaisa, settings] =
    await Promise.all([
      db.cashbookEntry.findMany({
        where,
        include: {
          party: { select: { id: true, name: true } },
          weaving: { select: { id: true, name: true } },
          broker: { select: { id: true, name: true } },
          deal: { select: { id: true, dealNo: true } },
          pakkiParchi: { select: { id: true, parchiNo: true } },
        },
        orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      }),
      db.party.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
      db.weaving.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
      db.broker.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
      db.pakkiParchi.findMany({
        where: { deletedAt: null },
        select: { id: true, parchiNo: true, amountPaisa: true, partyNameSnapshot: true },
        orderBy: { issueDate: "desc" },
      }),
      // Anything before the window is the balance the period opens with.
      range.from
        ? cashPositionPaisa({ to: new Date(range.from.getTime() - 1) })
        : Promise.resolve(0),
      db.settings.findUnique({ where: { id: "singleton" } }),
    ]);

  const counterparties: CounterpartyOption[] = [
    ...parties.map((p) => ({ value: `PARTY:${p.id}`, label: p.name, group: "Parties" })),
    ...weavings.map((w) => ({ value: `WEAVING:${w.id}`, label: w.name, group: "Weavings" })),
    ...brokers.map((b) => ({ value: `BROKER:${b.id}`, label: b.name, group: "Brokers" })),
  ];

  const parchiOptions: ParchiOption[] = parchiRows.map((p) => ({
    id: p.id,
    label: p.parchiNo,
    partyName: p.partyNameSnapshot,
    outstandingPaisa: p.amountPaisa,
  }));

  const categoryLinks = [
    { label: "All categories", href: hrefWith(params, { category: undefined }), active: !categoryFilter },
    ...CASHBOOK_CATEGORIES.map((category) => ({
      label: CASHBOOK_CATEGORY_META[category].label,
      href: hrefWith(params, { category }),
      active: categoryFilter === category,
    })),
  ];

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

  const totalIn = entries
    .filter((e) => e.type === "RECEIPT")
    .reduce((s, e) => s + e.amountPaisa, 0);
  const totalOut = entries
    .filter((e) => e.type === "PAYMENT")
    .reduce((s, e) => s + e.amountPaisa, 0);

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
        actions={<PrintButton />}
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

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Entries" subtitle={`${entries.length} in this period`} />
          {rows.length === 0 ? (
            <EmptyState
              title="No entries"
              message="Add a receipt or payment using the form alongside."
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th className="w-24">Date</Th>
                  <Th>Particulars</Th>
                  <Th>Category</Th>
                  <Th>Account</Th>
                  <Th numeric>In</Th>
                  <Th numeric>Out</Th>
                  {/* A running cash balance is only meaningful across every
                      category, so it is dropped when the list is filtered. */}
                  {categoryFilter ? null : <Th numeric>Balance</Th>}
                  <Th className="no-print" />
                </tr>
              </thead>
              <tbody>
                {categoryFilter ? null : (
                  <Tr className="bg-panel-raised">
                    <Td className="text-ink-muted">—</Td>
                    <Td colSpan={3} className="italic text-ink-muted">
                      Opening balance
                    </Td>
                    <Td numeric className="text-ink-faint">—</Td>
                    <Td numeric className="text-ink-faint">—</Td>
                    <Td numeric>
                      <Money paisa={openingPaisa} />
                    </Td>
                    <Td className="no-print" />
                  </Tr>
                )}

                {rows.map(({ entry, balancePaisa }) => {
                  const account = entry.party ?? entry.weaving ?? entry.broker;
                  const accountHref = entry.party
                    ? `/parties/${entry.party.id}`
                    : entry.weaving
                      ? `/weavings/${entry.weaving.id}`
                      : entry.broker
                        ? `/brokers/${entry.broker.id}`
                        : null;

                  return (
                    <Tr key={entry.id}>
                      <Td className="whitespace-nowrap text-ink-muted">
                        {format(entry.date, "d MMM yy")}
                      </Td>
                      <Td>
                        {entry.narration || (
                          <span className="text-ink-faint">—</span>
                        )}
                        {entry.deal ? (
                          <Link
                            href={`/deals/${entry.deal.id}`}
                            className="ml-1.5 text-[11px] text-accent hover:underline"
                          >
                            {entry.deal.dealNo}
                          </Link>
                        ) : null}
                      </Td>
                      <Td className="text-ink-muted">
                        <span className="text-xs">
                          {CASHBOOK_CATEGORY_META[
                            entry.category as keyof typeof CASHBOOK_CATEGORY_META
                          ]?.label ?? entry.category}
                        </span>
                        {entry.pakkiParchi ? (
                          <Link
                            href={`/pakki-parchi/${entry.pakkiParchi.id}`}
                            className="ml-1.5 text-[11px] text-accent hover:underline"
                          >
                            {entry.pakkiParchi.parchiNo}
                          </Link>
                        ) : null}
                      </Td>
                      <Td className="text-ink-muted">
                        {account && accountHref ? (
                          <Link href={accountHref} className="hover:underline">
                            {account.name}
                          </Link>
                        ) : (
                          <span className="text-ink-faint">Cash only</span>
                        )}
                      </Td>
                      <Td numeric>
                        {entry.type === "RECEIPT" ? (
                          <Money paisa={entry.amountPaisa} />
                        ) : (
                          <span className="text-ink-faint">—</span>
                        )}
                      </Td>
                      <Td numeric>
                        {entry.type === "PAYMENT" ? (
                          <Money paisa={entry.amountPaisa} />
                        ) : (
                          <span className="text-ink-faint">—</span>
                        )}
                      </Td>
                      {categoryFilter ? null : (
                        <Td numeric>
                          <Money paisa={balancePaisa} />
                        </Td>
                      )}
                      <Td className="no-print">
                        {entry.systemGenerated ? (
                          <span
                            className="text-[11px] text-ink-faint"
                            title="Created by a deal — edit it from the deal page"
                          >
                            deal
                          </span>
                        ) : (
                          <DeleteForm
                            action={deleteCashbookAction}
                            id={entry.id}
                            label="Delete"
                            confirm="Delete this cashbook entry? Its ledger posting is reversed too."
                          />
                        )}
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-edge-strong font-semibold">
                  <Td colSpan={4} className="text-right text-ink-muted">
                    Totals
                  </Td>
                  <Td numeric>
                    <Money paisa={totalIn} />
                  </Td>
                  <Td numeric>
                    <Money paisa={totalOut} />
                  </Td>
                  {categoryFilter ? null : (
                    <Td numeric>
                      <Money paisa={closingPaisa} />
                    </Td>
                  )}
                  <Td className="no-print" />
                </tr>
              </tfoot>
            </Table>
          )}
        </Card>

        <Card className="no-print h-fit">
          <CardHeader
            title="New entry"
            subtitle="Naming an account posts to its ledger too"
          />
          <div className="p-4">
            <CashbookForm
              counterparties={counterparties}
              parchis={parchiOptions}
            />
          </div>
        </Card>
      </div>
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
