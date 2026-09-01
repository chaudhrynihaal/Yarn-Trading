import Link from "next/link";
import { format } from "date-fns";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { balanceSheet, type BalanceSheetAccount } from "@/lib/reports";
import { rangeParamsFrom, resolveRange } from "@/lib/range";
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
import { DateRangeFilter } from "@/components/date-range-filter";
import { PrintButton } from "@/components/print-button";
import { PrintHeader } from "@/components/print-header";

export const metadata: Metadata = { title: "Balance Sheet" };

export default async function BalanceSheetPage({
  searchParams,
}: PageProps<"/balance-sheet">) {
  const params = await searchParams;
  // Only the end of the range matters — a balance sheet is a position at a
  // point in time, not a movement over a period.
  const range = resolveRange(rangeParamsFrom(params));

  const [sheet, settings] = await Promise.all([
    balanceSheet(range.to),
    db.settings.findUnique({ where: { id: "singleton" } }),
  ]);

  return (
    <>
      <PrintHeader
        businessName={settings?.businessName ?? "ALI SAPNA FABRICS"}
        title="Balance Sheet"
        subtitle={`As at ${format(sheet.asOf, "d MMMM yyyy")}`}
      />

      <PageHeader
        title="Balance Sheet"
        subtitle={`As at ${format(sheet.asOf, "d MMMM yyyy")}`}
        actions={<PrintButton />}
      />

      <DateRangeFilter basePath="/balance-sheet" range={range} />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Cash in hand" value={<Money paisa={sheet.cashPaisa} />} />
        <Stat
          label="Debtors"
          value={<Money paisa={sheet.totalDebtorsPaisa} />}
          tone="positive"
          hint={`${sheet.debtors.length} accounts`}
        />
        <Stat
          label="Creditors"
          value={<Money paisa={sheet.totalCreditorsPaisa} />}
          tone="negative"
          hint={`${sheet.creditors.length} accounts`}
        />
        <Stat
          label="Capital"
          value={<Money paisa={sheet.capitalPaisa} />}
          tone={sheet.capitalPaisa >= 0 ? "positive" : "negative"}
          hint="Assets less liabilities"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Assets" subtitle="Cash and everything owed to you" />
          <Table>
            <thead>
              <tr>
                <Th>Account</Th>
                <Th>Type</Th>
                <Th numeric>Amount</Th>
              </tr>
            </thead>
            <tbody>
              <Tr>
                <Td className="font-medium">Cash in hand</Td>
                <Td className="text-ink-muted">Cash</Td>
                <Td numeric>
                  <Money paisa={sheet.cashPaisa} />
                </Td>
              </Tr>
              {sheet.debtors.map((account) => (
                <AccountRow key={account.id} account={account} />
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-edge-strong font-semibold">
                <Td colSpan={2} className="text-ink-muted">
                  Total assets
                </Td>
                <Td numeric>
                  <Money paisa={sheet.totalAssetsPaisa} />
                </Td>
              </tr>
            </tfoot>
          </Table>
        </Card>

        <Card>
          <CardHeader title="Liabilities" subtitle="Everything you owe" />
          <Table>
            <thead>
              <tr>
                <Th>Account</Th>
                <Th>Type</Th>
                <Th numeric>Amount</Th>
              </tr>
            </thead>
            <tbody>
              {sheet.creditors.length === 0 ? (
                <Tr>
                  <Td colSpan={3} className="py-6 text-center text-ink-faint">
                    Nothing outstanding
                  </Td>
                </Tr>
              ) : (
                sheet.creditors.map((account) => (
                  <AccountRow key={account.id} account={account} absolute />
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-edge-strong font-semibold">
                <Td colSpan={2} className="text-ink-muted">
                  Total liabilities
                </Td>
                <Td numeric>
                  <Money paisa={sheet.totalLiabilitiesPaisa} />
                </Td>
              </tr>
              <tr className="font-semibold">
                <Td colSpan={2} className="text-ink-muted">
                  Capital
                </Td>
                <Td numeric>
                  <Money paisa={sheet.capitalPaisa} />
                </Td>
              </tr>
              <tr className="border-t border-edge-strong font-semibold">
                <Td colSpan={2} className="text-ink-muted">
                  Liabilities + capital
                </Td>
                <Td numeric>
                  <Money
                    paisa={sheet.totalLiabilitiesPaisa + sheet.capitalPaisa}
                  />
                </Td>
              </tr>
            </tfoot>
          </Table>
        </Card>
      </div>

      <p className="mt-3 text-xs text-ink-faint">
        Every account with a debit balance is shown as a debtor and every credit
        balance as a creditor, whether it is a party, a weaving or a broker.
        Liabilities plus capital equals total assets by construction.
      </p>
    </>
  );
}

function AccountRow({
  account,
  absolute = false,
}: {
  account: BalanceSheetAccount;
  absolute?: boolean;
}) {
  const href =
    account.accountType === "PARTY"
      ? `/parties/${account.id}`
      : account.accountType === "WEAVING"
        ? `/weavings/${account.id}`
        : `/brokers/${account.id}`;

  const label =
    account.accountType.charAt(0) + account.accountType.slice(1).toLowerCase();

  return (
    <Tr>
      <Td>
        <Link href={href} className="text-accent hover:underline">
          {account.name}
        </Link>
      </Td>
      <Td className="text-ink-muted">{label}</Td>
      <Td numeric>
        <Money
          paisa={absolute ? Math.abs(account.balancePaisa) : account.balancePaisa}
        />
      </Td>
    </Tr>
  );
}
