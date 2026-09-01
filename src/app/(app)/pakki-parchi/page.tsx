import Link from "next/link";
import { format } from "date-fns";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { rangeParamsFrom, resolveRange } from "@/lib/range";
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
import { Meters, Money } from "@/components/money-display";
import { DateRangeFilter } from "@/components/date-range-filter";
import { PrintButton } from "@/components/print-button";
import { PrintHeader } from "@/components/print-header";

export const metadata: Metadata = { title: "Pakki Parchi" };

export default async function PakkiParchiListPage({
  searchParams,
}: PageProps<"/pakki-parchi">) {
  const params = await searchParams;
  const range = resolveRange(rangeParamsFrom(params));

  const [parchis, settings] = await Promise.all([
    db.pakkiParchi.findMany({
      where: {
        deletedAt: null,
        ...(range.from || range.to
          ? {
              issueDate: {
                ...(range.from && { gte: range.from }),
                ...(range.to && { lte: range.to }),
              },
            }
          : {}),
      },
      include: { deal: { select: { id: true, dealNo: true } } },
      orderBy: { issueDate: "desc" },
    }),
    db.settings.findUnique({ where: { id: "singleton" } }),
  ]);

  const totalPaisa = parchis.reduce((s, p) => s + p.amountPaisa, 0);
  const totalMeters = parchis.reduce((s, p) => s + p.netMeters, 0);

  return (
    <>
      <PrintHeader
        businessName={settings?.businessName ?? "ALI SAPNA FABRICS"}
        title="Pakki Parchi Register"
        subtitle={range.label}
      />

      <PageHeader
        title="Pakki Parchi"
        subtitle={`Issued bills · ${range.label}`}
        actions={<PrintButton />}
      />

      <DateRangeFilter basePath="/pakki-parchi" range={range} />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Stat label="Bills issued" value={parchis.length} />
        <Stat label="Meters billed" value={<Meters meters={totalMeters} />} />
        <Stat label="Value billed" value={<Money paisa={totalPaisa} />} />
      </div>

      <Card>
        <CardHeader title="Register" subtitle="Newest first" />
        {parchis.length === 0 ? (
          <EmptyState
            title="No bills issued yet"
            message="A Pakki Parchi is generated once a deal is fully paid and closed."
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
                <Th>Bill No.</Th>
                <Th>Date</Th>
                <Th>Party</Th>
                <Th>Weaving / Lot</Th>
                <Th>Deal</Th>
                <Th numeric>Net meters</Th>
                <Th numeric>Rate</Th>
                <Th numeric>Amount</Th>
              </tr>
            </thead>
            <tbody>
              {parchis.map((parchi) => (
                <Tr key={parchi.id}>
                  <Td>
                    <Link
                      href={`/pakki-parchi/${parchi.id}`}
                      className="font-medium text-accent hover:underline"
                    >
                      {parchi.parchiNo}
                    </Link>
                  </Td>
                  <Td className="whitespace-nowrap text-ink-muted">
                    {format(parchi.issueDate, "d MMM yyyy")}
                  </Td>
                  <Td>{parchi.partyNameSnapshot}</Td>
                  <Td className="text-ink-muted">
                    {parchi.weavingNameSnapshot} · {parchi.lotNoSnapshot}
                  </Td>
                  <Td>
                    <Link
                      href={`/deals/${parchi.deal.id}`}
                      className="text-accent hover:underline"
                    >
                      {parchi.deal.dealNo}
                    </Link>
                  </Td>
                  <Td numeric>
                    <Meters meters={parchi.netMeters} />
                  </Td>
                  <Td numeric className="text-ink-muted">
                    <Money paisa={parchi.ratePaisa} />
                  </Td>
                  <Td numeric>
                    <Money paisa={parchi.amountPaisa} />
                  </Td>
                </Tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-edge-strong font-semibold">
                <Td colSpan={5} className="text-right text-ink-muted">
                  Total
                </Td>
                <Td numeric>
                  <Meters meters={totalMeters} />
                </Td>
                <Td />
                <Td numeric>
                  <Money paisa={totalPaisa} />
                </Td>
              </tr>
            </tfoot>
          </Table>
        )}
      </Card>
    </>
  );
}
