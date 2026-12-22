import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getLedgerStatement } from "@/lib/ledger";
import { YARN_TYPE_LABELS, type YarnType } from "@/lib/enums";
import {
  Card,
  CardHeader,
  EmptyState,
  LinkButton,
  PageHeader,
  Stat,
  Table,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { Balance, Money } from "@/components/money-display";
import { TAccountLedger } from "@/components/t-account-ledger";

export async function generateMetadata({
  params,
}: PageProps<"/suppliers/[id]">): Promise<Metadata> {
  const { id } = await params;
  const supplier = await db.supplier.findFirst({ where: { id, deletedAt: null } });
  return { title: supplier?.name ?? "Supplier" };
}

export default async function SupplierDetailPage({
  params,
}: PageProps<"/suppliers/[id]">) {
  const { id } = await params;

  const supplier = await db.supplier.findFirst({ where: { id, deletedAt: null } });
  if (!supplier) notFound();

  const [statement, purchases] = await Promise.all([
    getLedgerStatement("SUPPLIER", id),
    db.yarnPurchase.findMany({
      where: { supplierId: id, deletedAt: null },
      include: { quality: { select: { name: true, weaving: { select: { name: true } } } } },
      orderBy: { date: "desc" },
    }),
  ]);
  if (!statement) notFound();

  return (
    <>
      <PageHeader
        title={supplier.name}
        subtitle={[supplier.contact, supplier.address].filter(Boolean).join(" · ") || undefined}
        actions={
          <>
            <LinkButton href={`/ledgers/supplier?account=${supplier.id}`}>
              Full ledger
            </LinkButton>
            <LinkButton href={`/suppliers/${supplier.id}/edit`}>Edit</LinkButton>
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <Stat
          label="Balance"
          value={<Balance paisa={statement.closingPaisa} showSuffix={false} />}
          tone={
            statement.closingPaisa > 0
              ? "positive"
              : statement.closingPaisa < 0
                ? "negative"
                : "neutral"
          }
          hint={
            statement.closingPaisa > 0
              ? "Supplier owes you"
              : statement.closingPaisa < 0
                ? "You owe this supplier"
                : "Settled"
          }
        />
        <Stat label="Purchases" value={purchases.length} />
      </div>

      <Card className="mb-4">
        <CardHeader title="Yarn purchases" subtitle="Every purchase bought from this supplier" />
        {purchases.length === 0 ? (
          <EmptyState
            title="No purchases yet"
            message="Log a yarn purchase against this supplier from a weaving's Conversion page."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Weaving · Quality</Th>
                <Th>Type</Th>
                <Th numeric>Bags</Th>
                <Th numeric>Amount</Th>
              </tr>
            </thead>
            <tbody>
              {purchases.map((purchase) => (
                <Tr key={purchase.id}>
                  <Td className="whitespace-nowrap text-ink-muted">
                    {format(purchase.date, "d MMM yyyy")}
                  </Td>
                  <Td className="text-ink-muted">
                    {purchase.quality.weaving.name} · {purchase.quality.name}
                  </Td>
                  <Td>{YARN_TYPE_LABELS[purchase.yarnType as YarnType] ?? purchase.yarnType}</Td>
                  <Td numeric className="tnum font-mono">
                    {purchase.bags}
                  </Td>
                  <Td numeric>
                    <Money paisa={purchase.amountPaisa} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Ledger"
          subtitle="All movements on this account"
          action={
            <Link
              href={`/ledgers/supplier?account=${supplier.id}`}
              className="text-xs text-accent hover:underline"
            >
              Open full ledger →
            </Link>
          }
        />
        <TAccountLedger statement={statement} accountName={supplier.name} />
      </Card>

      {supplier.notes ? (
        <Card className="mt-4 p-4">
          <h2 className="mb-1 text-sm font-semibold text-ink">Notes</h2>
          <p className="whitespace-pre-wrap text-sm text-ink-muted">{supplier.notes}</p>
        </Card>
      ) : null}
    </>
  );
}
