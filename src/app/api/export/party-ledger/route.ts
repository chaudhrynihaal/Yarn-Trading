import { NextRequest, NextResponse } from "next/server";
import { format } from "date-fns";
import { getSessionUser } from "@/lib/auth";
import { resolveRange } from "@/lib/range";
import { cashBasisPartyStatement } from "@/lib/books";
import { toCsv, csvResponseInit } from "@/lib/csv";
import { formatMoneyLoose } from "@/lib/money";

/** Downloads one party's cash-basis statement for the currently selected period. */
export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authorised." }, { status: 401 });

  const search = request.nextUrl.searchParams;
  const partyId = search.get("account");
  if (!partyId) return NextResponse.json({ error: "Missing account." }, { status: 400 });

  const range = resolveRange({
    from: search.get("from") ?? undefined,
    to: search.get("to") ?? undefined,
    preset: search.get("preset") ?? undefined,
  });

  const statement = await cashBasisPartyStatement(partyId, { from: range.from, to: range.to });
  if (!statement) return NextResponse.json({ error: "Party not found." }, { status: 404 });

  const rows = [
    ["", statement.openingLabel, "", "", formatMoneyLoose(statement.openingPaisa), "", ""],
    ...statement.rows.map((row) => [
      format(row.date, "yyyy-MM-dd"),
      row.narration,
      row.cashInPaisa > 0 ? formatMoneyLoose(row.cashInPaisa) : "",
      row.cashOutPaisa > 0 ? formatMoneyLoose(row.cashOutPaisa) : "",
      formatMoneyLoose(row.runningBalancePaisa),
      row.dueDate ? format(row.dueDate, "yyyy-MM-dd") : "",
      row.status ?? "",
    ]),
  ];

  const csv = toCsv(
    ["Date", "Notes", "Cash In", "Cash Out", "Total Balance", "Due Date", "Status"],
    rows,
  );

  return new NextResponse(
    csv,
    csvResponseInit(`party-ledger-${statement.partyName.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.csv`),
  );
}
