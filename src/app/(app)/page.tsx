import Link from "next/link";
import { format } from "date-fns";
import { db } from "@/lib/db";
import {
  brokersWithBalances,
  cashPositionPaisa,
  getSettings,
  partiesWithBalances,
  weavingsWithSummary,
} from "@/lib/queries";
import { DEAL_FLAG_PRIORITY, dealFlag } from "@/lib/deal-flags";
import { meterValuePaisa } from "@/lib/money";
import type { DealStatus } from "@/lib/enums";
import { Card, CardHeader, EmptyState, PageHeader, Stat, Table, Td, Th, Tr } from "@/components/ui";
import { Balance, BalanceLegend, Meters, Money } from "@/components/money-display";
import { FlagBadge } from "@/components/status-badge";

export default async function DashboardPage() {
  const settings = await getSettings();

  const [cash, parties, weavings, brokers, openDeals] = await Promise.all([
    cashPositionPaisa(),
    partiesWithBalances(),
    weavingsWithSummary(),
    brokersWithBalances(),
    db.deal.findMany({
      where: { deletedAt: null, status: { not: "CLOSED" } },
      include: {
        party: { select: { name: true } },
        lot: { select: { lotNo: true, weaving: { select: { name: true } } } },
      },
      orderBy: { dueDate: "asc" },
    }),
  ]);

  // Only positive balances are receivables; negative ones are what we owe.
  const receivable = sumPositive(parties.map((p) => p.balancePaisa));
  const payable =
    sumNegative(parties.map((p) => p.balancePaisa)) +
    sumNegative(weavings.map((w) => w.balancePaisa)) +
    sumNegative(brokers.map((b) => b.balancePaisa));

  const totalStock = weavings.reduce((sum, w) => sum + w.meterStock, 0);

  const flagged = openDeals
    .map((deal) => ({
      deal,
      flag: dealFlag({
        dispatchDate: deal.dispatchDate,
        dueDate: deal.dueDate,
        status: deal.status as DealStatus,
        reminderDays: settings.reminderFlagDays,
      }),
    }))
    .sort(
      (a, b) =>
        DEAL_FLAG_PRIORITY[a.flag] - DEAL_FLAG_PRIORITY[b.flag] ||
        a.deal.dueDate.getTime() - b.deal.dueDate.getTime(),
    );

  const overdueCount = flagged.filter((f) => f.flag === "OVERDUE").length;
  const needsAttention = flagged.filter((f) => f.flag !== "NONE");

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={format(new Date(), "EEEE, d MMMM yyyy")}
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Cash in hand"
          value={<Money paisa={cash} />}
          tone={cash < 0 ? "negative" : "neutral"}
          hint="Receipts less payments"
        />
        <Stat
          label="Owed to you"
          value={<Money paisa={receivable} />}
          tone="positive"
          hint={`${parties.filter((p) => p.balancePaisa > 0).length} parties`}
        />
        <Stat
          label="You owe"
          value={<Money paisa={Math.abs(payable)} />}
          tone="negative"
          hint="Weavings, brokers & advances"
        />
        <Stat
          label="Overdue deals"
          value={overdueCount}
          tone={overdueCount > 0 ? "negative" : "neutral"}
          hint={`Past ${settings.settlementCycleDays}-day cycle`}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Deals needing attention"
            subtitle={`${settings.reminderFlagDays}-day reminder and ${settings.settlementCycleDays}-day overdue flags`}
            action={
              <Link href="/deals" className="text-xs text-accent hover:underline">
                All deals →
              </Link>
            }
          />
          {needsAttention.length === 0 ? (
            <EmptyState
              title="Nothing pending"
              message="No dispatched deal has passed its reminder threshold."
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Deal</Th>
                  <Th>Party</Th>
                  <Th>Weaving / Lot</Th>
                  <Th numeric>Net meters</Th>
                  <Th numeric>Value</Th>
                  <Th>Due</Th>
                  <Th>Flag</Th>
                </tr>
              </thead>
              <tbody>
                {needsAttention.slice(0, 12).map(({ deal, flag }) => {
                  const net = deal.dispatchMeters - deal.rejectionMeters;
                  return (
                    <Tr key={deal.id}>
                      <Td>
                        <Link
                          href={`/deals/${deal.id}`}
                          className="font-medium text-accent hover:underline"
                        >
                          {deal.dealNo}
                        </Link>
                      </Td>
                      <Td>{deal.party.name}</Td>
                      <Td className="text-ink-muted">
                        {deal.lot.weaving.name} · {deal.lot.lotNo}
                      </Td>
                      <Td numeric>
                        <Meters meters={net} />
                      </Td>
                      <Td numeric>
                        <Money paisa={meterValuePaisa(net, deal.ratePaisa)} />
                      </Td>
                      <Td className="whitespace-nowrap text-ink-muted">
                        {format(deal.dueDate, "d MMM yyyy")}
                      </Td>
                      <Td>
                        <FlagBadge flag={flag} />
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Weaving stock"
            subtitle={`${weavings.length} weavings · ${totalStock.toLocaleString("en-US")} m on hand`}
            action={
              <Link href="/weavings" className="text-xs text-accent hover:underline">
                Open →
              </Link>
            }
          />
          {weavings.length === 0 ? (
            <EmptyState
              title="No weavings yet"
              message="Add a weaving to start recording lots."
            />
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>Weaving</Th>
                    <Th numeric>Stock</Th>
                    <Th numeric>Balance</Th>
                  </tr>
                </thead>
                <tbody>
                  {weavings.map((w) => (
                    <Tr key={w.id}>
                      <Td>
                        <Link
                          href={`/weavings/${w.id}`}
                          className="text-accent hover:underline"
                        >
                          {w.name}
                        </Link>
                      </Td>
                      <Td numeric>
                        <Meters meters={w.meterStock} showZero={false} />
                      </Td>
                      <Td numeric>
                        <Balance paisa={w.balancePaisa} />
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
              <div className="px-3 py-2">
                <BalanceLegend />
              </div>
            </>
          )}
        </Card>
      </div>
    </>
  );
}

function sumPositive(values: number[]): number {
  return values.reduce((sum, v) => (v > 0 ? sum + v : sum), 0);
}

function sumNegative(values: number[]): number {
  return values.reduce((sum, v) => (v < 0 ? sum + v : sum), 0);
}
