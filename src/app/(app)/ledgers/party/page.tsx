import Link from "next/link";
import { format } from "date-fns";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { cashBasisPartyStatement } from "@/lib/books";
import { rangeParamsFrom, resolveRange } from "@/lib/range";
import { searchQueryFrom } from "@/lib/query-string";
import {
  Card,
  CardHeader,
  EmptyState,
  LinkButton,
  PageHeader,
  Select,
  Stat,
  Table,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { Balance, BalanceLegend } from "@/components/money-display";
import { formatMoneyLoose } from "@/lib/money";
import { CASHBOOK_STATUS_LABELS, type CashbookStatus } from "@/lib/enums";
import { DateRangeFilter } from "@/components/date-range-filter";
import { PrintButton } from "@/components/print-button";
import { PrintHeader } from "@/components/print-header";
import { ExportCsvButton } from "@/components/export-csv-button";

export const metadata: Metadata = { title: "Party Ledger" };

/**
 * Cash-basis Party Ledger — Total Balance is Cash In minus Cash Out, computed
 * directly from CashbookEntry (see src/lib/books.ts). No independent dataset:
 * every row here is a cashbook entry, and editing/deleting it in Cashbook
 * updates what's shown here on the next load.
 */
export default async function PartyLedgerPage({
  searchParams,
}: PageProps<"/ledgers/party">) {
  const params = await searchParams;
  const range = resolveRange(rangeParamsFrom(params));

  const parties = await db.party.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } });

  if (parties.length === 0) {
    return (
      <>
        <PageHeader title="Party Ledger" />
        <Card>
          <EmptyState
            title="No parties yet"
            message="Add a party from the Cashbook's Name column, or from the Parties page."
            action={
              <LinkButton href="/parties" variant="primary">
                Go to Parties
              </LinkButton>
            }
          />
        </Card>
      </>
    );
  }

  const requested = typeof params.account === "string" ? params.account : undefined;
  const selectedId = parties.some((p) => p.id === requested) ? (requested as string) : parties[0].id;

  const statement = await cashBasisPartyStatement(selectedId, { from: range.from, to: range.to });
  if (!statement) return null;

  const exportQuery = searchQueryFrom({ ...params, account: selectedId });

  return (
    <>
      <PrintHeader
        businessName="ALI SAPNA FABRICS"
        title={`Party Ledger — ${statement.partyName}`}
        subtitle={range.label}
      />

      <PageHeader
        title="Party Ledger"
        subtitle={`${statement.partyName} · ${range.label}`}
        actions={
          <>
            <ExportCsvButton href={`/api/export/party-ledger?${exportQuery}`} />
            <PrintButton />
          </>
        }
      />

      <div className="no-print mb-3 flex flex-wrap items-end gap-3">
        <form action="/ledgers/party" method="get" className="flex items-end gap-2">
          {range.preset && range.preset !== "all" ? (
            <input type="hidden" name="preset" value={range.preset} />
          ) : null}
          <label className="text-xs text-ink-muted">
            Party
            <Select name="account" defaultValue={selectedId} className="mt-0.5 w-56">
              {parties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </label>
          <button
            type="submit"
            className="rounded-md border border-edge-strong bg-panel px-3 py-1.5 text-sm text-ink hover:bg-panel-raised"
          >
            View
          </button>
        </form>
      </div>

      <DateRangeFilter basePath="/ledgers/party" range={range} extra={{ account: selectedId }} />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Stat label="Cash In" value={formatMoneyLoose(statement.totalInPaisa)} tone="positive" />
        <Stat label="Cash Out" value={formatMoneyLoose(statement.totalOutPaisa)} tone="negative" />
        <Stat
          label="Total Balance"
          value={<Balance paisa={statement.closingPaisa} showSuffix={false} />}
          tone={statement.closingPaisa > 0 ? "positive" : statement.closingPaisa < 0 ? "negative" : "neutral"}
          hint={
            statement.closingPaisa > 0
              ? "Party owes you (Receivable)"
              : statement.closingPaisa < 0
                ? "You owe this party (Payable)"
                : "Settled"
          }
        />
      </div>

      <Card>
        <CardHeader title="Transactions" subtitle={`${statement.rows.length} in this period`} />
        <Table>
          <thead>
            <tr>
              <Th>Date</Th>
              <Th>Notes</Th>
              <Th numeric>Cash In</Th>
              <Th numeric>Cash Out</Th>
              <Th>Due Date</Th>
              <Th>Status</Th>
              <Th numeric>Total Balance</Th>
            </tr>
          </thead>
          <tbody>
            {statement.rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-sm text-ink-faint">
                  No transactions in this period.
                </td>
              </tr>
            ) : (
              statement.rows.map((row) => (
                <Tr key={row.id}>
                  <Td className="whitespace-nowrap tnum font-mono text-ink-muted">
                    {format(row.date, "yyyy-MM-dd")}
                  </Td>
                  <Td>
                    <Link href="/cashbook" className="hover:underline">
                      {row.narration || "—"}
                    </Link>
                  </Td>
                  <Td numeric>{row.cashInPaisa > 0 ? formatMoneyLoose(row.cashInPaisa) : ""}</Td>
                  <Td numeric>{row.cashOutPaisa > 0 ? formatMoneyLoose(row.cashOutPaisa) : ""}</Td>
                  <Td className="whitespace-nowrap text-ink-muted">
                    {row.dueDate ? format(row.dueDate, "yyyy-MM-dd") : "—"}
                  </Td>
                  <Td className="text-ink-muted">
                    {row.status ? (CASHBOOK_STATUS_LABELS[row.status as CashbookStatus] ?? row.status) : "—"}
                  </Td>
                  <Td numeric className="font-semibold">
                    {formatMoneyLoose(row.runningBalancePaisa)}
                  </Td>
                </Tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-edge-strong font-semibold">
              <Td colSpan={2} className="text-ink-muted">
                Opening: {formatMoneyLoose(statement.openingPaisa)}
              </Td>
              <Td numeric>{formatMoneyLoose(statement.totalInPaisa)}</Td>
              <Td numeric>{formatMoneyLoose(statement.totalOutPaisa)}</Td>
              <Td colSpan={2} />
              <Td numeric>{formatMoneyLoose(statement.closingPaisa)}</Td>
            </tr>
          </tfoot>
        </Table>
      </Card>

      <BalanceLegend className="mt-4" />
    </>
  );
}
