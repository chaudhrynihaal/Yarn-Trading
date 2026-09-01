import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { formatMoney, formatPaisa } from "@/lib/money";
import { amountInWords } from "@/lib/amount-words";
import { signatureImageUrl } from "@/lib/signature";
import { CASHBOOK_CATEGORY_META } from "@/lib/enums";
import { Card, LinkButton } from "@/components/ui";
import { PrintButton } from "@/components/print-button";

export async function generateMetadata({
  params,
}: PageProps<"/pakki-parchi/[id]">): Promise<Metadata> {
  const { id } = await params;
  const parchi = await db.pakkiParchi.findFirst({ where: { id, deletedAt: null } });
  return { title: parchi ? `Pakki Parchi ${parchi.parchiNo}` : "Pakki Parchi" };
}

/**
 * The bill itself.
 *
 * Every value printed here comes from the snapshot taken when the parchi was
 * issued, never from the live master records — a bill in a client's hands must
 * not change because a name or address was edited afterwards.
 *
 * The layout is built for A4: the print stylesheet strips the navigation and
 * flattens it to black-on-white, so "Print / PDF" produces the document exactly
 * as shown.
 */
export default async function PakkiParchiPage({
  params,
}: PageProps<"/pakki-parchi/[id]">) {
  const { id } = await params;

  const [parchi, settings] = await Promise.all([
    db.pakkiParchi.findFirst({
      where: { id, deletedAt: null },
      include: {
        deal: {
          include: {
            broker: { select: { name: true } },
            lot: { select: { lotNo: true } },
            // Every receipt taken against this deal, for the payment
            // breakdown printed below the total.
            cashbook: {
              where: { deletedAt: null, type: "RECEIPT" },
              orderBy: [{ date: "asc" }, { createdAt: "asc" }],
            },
          },
        },
      },
    }),
    db.settings.findUnique({ where: { id: "singleton" } }),
  ]);
  if (!parchi) notFound();

  const business = settings ?? {
    businessName: "ALI SAPNA FABRICS",
    businessAddress: "",
    businessPhone: "",
    businessEmail: "",
  };

  const deal = parchi.deal;
  const signatureUrl = signatureImageUrl();

  const payments = deal.cashbook;
  const receivedPaisa = payments.reduce((sum, p) => sum + p.amountPaisa, 0);
  // Should be zero on an issued bill — a Pakki Parchi is only raised once the
  // deal is fully paid. Printed regardless, so the figure is on the record.
  const balancePaisa = parchi.amountPaisa - receivedPaisa;

  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/pakki-parchi" className="text-sm text-accent hover:underline">
          ← All bills
        </Link>
        <div className="flex gap-2">
          <LinkButton href={`/deals/${deal.id}`}>Open deal</LinkButton>
          <PrintButton label="Print / Save as PDF" />
        </div>
      </div>

      <Card className="mx-auto max-w-3xl p-8 print-full print:border-0 print:shadow-none">
        {/* Letterhead */}
        <header className="border-b-2 border-ink pb-3 text-center">
          <h1 className="text-2xl font-bold uppercase tracking-[0.2em] text-ink">
            {business.businessName}
          </h1>
          {business.businessAddress ? (
            <p className="mt-1 text-xs text-ink-muted">{business.businessAddress}</p>
          ) : null}
          <p className="text-xs text-ink-muted">
            {[business.businessPhone, business.businessEmail]
              .filter(Boolean)
              .join("  ·  ")}
          </p>
        </header>

        <p className="my-4 text-center text-base font-semibold uppercase tracking-[0.3em] text-ink">
          Pakki Parchi
        </p>

        {/* Bill meta */}
        <div className="mb-5 flex flex-wrap justify-between gap-4 text-sm">
          <div className="min-w-56">
            <p className="text-[11px] uppercase tracking-wide text-ink-muted">
              Billed to
            </p>
            <p className="font-semibold text-ink">{parchi.partyNameSnapshot}</p>
            {parchi.partyAddressSnapshot ? (
              <p className="whitespace-pre-wrap text-xs text-ink-muted">
                {parchi.partyAddressSnapshot}
              </p>
            ) : null}
          </div>

          <dl className="text-sm">
            <Meta label="Bill No." value={parchi.parchiNo} />
            <Meta label="Date" value={format(parchi.issueDate, "d MMMM yyyy")} />
            <Meta label="Deal No." value={deal.dealNo} />
            <Meta
              label="Dispatched"
              value={format(deal.dispatchDate, "d MMMM yyyy")}
            />
          </dl>
        </div>

        {/* Goods */}
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <Cell head>Weaving</Cell>
              <Cell head>Lot</Cell>
              <Cell head numeric>Dispatch m</Cell>
              <Cell head numeric>Rejection m</Cell>
              <Cell head numeric>Net m</Cell>
              <Cell head numeric>Rate</Cell>
              <Cell head numeric>Amount</Cell>
            </tr>
          </thead>
          <tbody>
            <tr>
              <Cell>{parchi.weavingNameSnapshot}</Cell>
              <Cell>{parchi.lotNoSnapshot}</Cell>
              <Cell numeric>{deal.dispatchMeters}</Cell>
              <Cell numeric>{deal.rejectionMeters}</Cell>
              <Cell numeric>{parchi.netMeters}</Cell>
              <Cell numeric>{formatPaisa(parchi.ratePaisa)}</Cell>
              <Cell numeric>{formatPaisa(parchi.amountPaisa)}</Cell>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <Cell colSpan={6} className="text-right font-semibold">
                Total
              </Cell>
              <Cell numeric className="font-semibold">
                {formatMoney(parchi.amountPaisa)}
              </Cell>
            </tr>
          </tfoot>
        </table>

        <p className="mt-3 text-sm">
          <span className="text-ink-muted">Amount in words: </span>
          <span className="font-medium text-ink">
            {amountInWords(parchi.amountPaisa)}
          </span>
        </p>

        {/* How the bill was paid. The party's own record of instalments, so
            there is no argument later about what was received and when. */}
        {payments.length > 0 ? (
          <div className="mt-5">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              Payment breakdown
            </p>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <Cell head>Date</Cell>
                  <Cell head>Particulars</Cell>
                  <Cell head numeric>Amount</Cell>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <Cell>{format(payment.date, "d MMM yyyy")}</Cell>
                    <Cell>
                      {CASHBOOK_CATEGORY_META[
                        payment.category as keyof typeof CASHBOOK_CATEGORY_META
                      ]?.label ?? payment.narration}
                    </Cell>
                    <Cell numeric>{formatPaisa(payment.amountPaisa)}</Cell>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <Cell colSpan={2} className="text-right font-semibold">
                    Total received
                  </Cell>
                  <Cell numeric className="font-semibold">
                    {formatPaisa(receivedPaisa)}
                  </Cell>
                </tr>
                <tr>
                  <Cell colSpan={2} className="text-right font-semibold">
                    Balance
                  </Cell>
                  <Cell numeric className="font-semibold">
                    {formatPaisa(balancePaisa)}
                  </Cell>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : null}

        {/* Deal charges — shown for the record, not added to the bill total. */}
        {(deal.commissionPaisa > 0 || deal.checkryPaisa > 0) && (
          <div className="mt-5 border-t border-edge pt-3 text-xs text-ink-muted">
            <p className="mb-1 font-medium text-ink">For record</p>
            <div className="flex flex-wrap gap-x-6 gap-y-1">
              <span>
                Commission: {formatMoney(deal.commissionPaisa)}
                {deal.commissionPercentUsed
                  ? ` (${deal.commissionPercentUsed}% of net value)`
                  : ""}
              </span>
              <span>Checkry: {formatMoney(deal.checkryPaisa)}</span>
              {deal.broker ? <span>Broker: {deal.broker.name}</span> : null}
            </div>
          </div>
        )}

        {/* Signatures */}
        <div className="mt-12 flex justify-between gap-8 text-xs">
          <div className="flex-1">
            {/* Matches the height the signature image occupies opposite, so
                both rules sit on the same line. */}
            <div className="h-14" />
            <div className="border-t border-ink pt-1 text-center text-ink-muted">
              Receiver&rsquo;s signature
            </div>
          </div>

          <div className="flex-1">
            <div className="flex h-14 items-end justify-center">
              {signatureUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={signatureUrl}
                  alt={`Authorised signature for ${business.businessName}`}
                  className="max-h-14 w-auto max-w-[80%] object-contain
                             dark:invert print:invert-0"
                />
              ) : null}
            </div>
            <div className="border-t border-ink pt-1 text-center text-ink-muted">
              For {business.businessName}
            </div>
          </div>
        </div>
      </Card>
    </>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-6">
      <dt className="text-[11px] uppercase tracking-wide text-ink-muted">
        {label}
      </dt>
      <dd className="tnum font-mono font-medium text-ink">{value}</dd>
    </div>
  );
}

function Cell({
  head,
  numeric,
  className,
  colSpan,
  children,
}: {
  head?: boolean;
  numeric?: boolean;
  className?: string;
  colSpan?: number;
  children?: React.ReactNode;
}) {
  const base = `border border-edge-strong px-2 py-1.5 ${
    numeric ? "text-right tnum font-mono" : "text-left"
  } ${className ?? ""}`;

  return head ? (
    <th
      colSpan={colSpan}
      className={`${base} bg-panel-raised text-[11px] font-semibold uppercase tracking-wide`}
    >
      {children}
    </th>
  ) : (
    <td colSpan={colSpan} className={base}>
      {children}
    </td>
  );
}
