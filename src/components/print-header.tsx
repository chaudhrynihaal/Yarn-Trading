/**
 * Letterhead that appears only on paper.
 *
 * On screen the page already has its own heading and the sidebar gives context;
 * a printed ledger has neither, so it needs the business name, what the
 * document is, and the period it covers.
 */
export function PrintHeader({
  businessName,
  title,
  subtitle,
  address,
}: {
  businessName: string;
  title: string;
  subtitle?: string;
  address?: string;
}) {
  return (
    <div className="print-only mb-4 border-b-2 border-black pb-2 text-center">
      <h1 className="text-base font-bold uppercase tracking-wide">
        {businessName}
      </h1>
      {address ? <p className="text-[10px]">{address}</p> : null}
      <p className="mt-1 text-sm font-semibold">{title}</p>
      {subtitle ? <p className="text-[10px]">{subtitle}</p> : null}
      <p className="mt-0.5 text-[9px]">
        Printed {new Date().toLocaleString("en-GB")}
      </p>
    </div>
  );
}
