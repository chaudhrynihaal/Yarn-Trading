import Link from "next/link";
import type { Metadata } from "next";
import { brokersWithBalances } from "@/lib/queries";
import { db } from "@/lib/db";
import {
  Card,
  CardHeader,
  EmptyState,
  LinkButton,
  PageHeader,
  Table,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { Balance, BalanceLegend, Money } from "@/components/money-display";
import { BrokerForm } from "@/components/forms/broker-form";

export const metadata: Metadata = { title: "Brokers" };

/**
 * Brokers receive commission and checkry, and which broker is involved varies
 * per deal — so each one carries its own ledger, like parties and weavings.
 */
export default async function BrokersPage() {
  const [brokers, charges] = await Promise.all([
    brokersWithBalances(),
    db.deal.groupBy({
      by: ["brokerId"],
      where: { deletedAt: null, brokerId: { not: null } },
      _sum: { commissionPaisa: true, checkryPaisa: true },
      _count: { _all: true },
    }),
  ]);

  const byBroker = new Map(
    charges.map((c) => [
      c.brokerId as string,
      {
        deals: c._count._all,
        commission: c._sum.commissionPaisa ?? 0,
        checkry: c._sum.checkryPaisa ?? 0,
      },
    ]),
  );

  return (
    <>
      <PageHeader
        title="Brokers"
        subtitle="Agents who receive commission and checkry"
      />

      {/*
        Inline, matching Parties. A broker is normally created while settling a
        deal, so this is only for adding one ahead of time.
      */}
      <details className="no-print mb-4 rounded-lg border border-edge bg-panel">
        <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium text-accent">
          + Add a broker
        </summary>
        <div className="border-t border-edge p-4">
          <BrokerForm />
        </div>
      </details>

      <Card>
        <CardHeader title="All brokers" subtitle={`${brokers.length} on record`} />
        {brokers.length === 0 ? (
          <EmptyState
            title="No brokers yet"
            message="Add one above, or create it as you settle a deal — commission and checkry are assigned at that point."
            action={
              <LinkButton href="/deals" variant="primary">
                Go to deals
              </LinkButton>
            }
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Broker</Th>
                <Th numeric>Deals</Th>
                <Th numeric>Commission</Th>
                <Th numeric>Checkry</Th>
                <Th numeric>Balance</Th>
              </tr>
            </thead>
            <tbody>
              {brokers.map((broker) => {
                const totals = byBroker.get(broker.id);
                return (
                  <Tr key={broker.id}>
                    <Td>
                      <Link
                        href={`/brokers/${broker.id}`}
                        className="font-medium text-accent hover:underline"
                      >
                        {broker.name}
                      </Link>
                    </Td>
                    <Td numeric className="text-ink-muted">
                      {totals?.deals ?? 0}
                    </Td>
                    <Td numeric>
                      <Money paisa={totals?.commission ?? 0} showZero={false} />
                    </Td>
                    <Td numeric>
                      <Money paisa={totals?.checkry ?? 0} showZero={false} />
                    </Td>
                    <Td numeric>
                      <Balance paisa={broker.balancePaisa} />
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      <BalanceLegend className="mt-3" />
    </>
  );
}
