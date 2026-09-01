import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getLedgerStatement } from "@/lib/ledger";
import {
  Card,
  CardHeader,
  LinkButton,
  PageHeader,
  Stat,
} from "@/components/ui";
import { Balance, Money } from "@/components/money-display";
import { TAccountLedger } from "@/components/t-account-ledger";

export async function generateMetadata({
  params,
}: PageProps<"/brokers/[id]">): Promise<Metadata> {
  const { id } = await params;
  const broker = await db.broker.findFirst({ where: { id, deletedAt: null } });
  return { title: broker?.name ?? "Broker" };
}

export default async function BrokerDetailPage({
  params,
}: PageProps<"/brokers/[id]">) {
  const { id } = await params;

  const broker = await db.broker.findFirst({ where: { id, deletedAt: null } });
  if (!broker) notFound();

  const [statement, totals] = await Promise.all([
    getLedgerStatement("BROKER", id),
    db.deal.aggregate({
      where: { brokerId: id, deletedAt: null },
      _sum: { commissionPaisa: true, checkryPaisa: true },
      _count: { _all: true },
    }),
  ]);
  if (!statement) notFound();

  const commission = totals._sum.commissionPaisa ?? 0;
  const checkry = totals._sum.checkryPaisa ?? 0;

  return (
    <>
      <PageHeader
        title={broker.name}
        subtitle={broker.phone || undefined}
        actions={
          <>
            <LinkButton href={`/ledgers/broker?account=${broker.id}`}>
              Full ledger
            </LinkButton>
            <LinkButton href={`/brokers/${broker.id}/edit`}>Edit</LinkButton>
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Balance"
          value={<Balance paisa={statement.closingPaisa} showSuffix={false} />}
          tone={statement.closingPaisa < 0 ? "negative" : "neutral"}
          hint={
            statement.closingPaisa < 0 ? "You owe this broker" : "Nothing outstanding"
          }
        />
        <Stat label="Deals" value={totals._count._all} hint="Settled through this broker" />
        <Stat label="Commission charged" value={<Money paisa={commission} />} />
        <Stat label="Checkry charged" value={<Money paisa={checkry} />} />
      </div>

      <Card>
        <CardHeader
          title="Ledger"
          subtitle="Charges raised and payments made"
          action={
            <Link
              href={`/ledgers/broker?account=${broker.id}`}
              className="text-xs text-accent hover:underline"
            >
              Open full ledger →
            </Link>
          }
        />
        <TAccountLedger statement={statement} accountName={broker.name} />
      </Card>

      {broker.notes ? (
        <Card className="mt-4 p-4">
          <h2 className="mb-1 text-sm font-semibold text-ink">Notes</h2>
          <p className="whitespace-pre-wrap text-sm text-ink-muted">{broker.notes}</p>
        </Card>
      ) : null}
    </>
  );
}
