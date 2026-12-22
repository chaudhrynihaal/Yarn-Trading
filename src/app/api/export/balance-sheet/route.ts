import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { resolveRange } from "@/lib/range";
import { cashBasisPartiesWithBalances } from "@/lib/books";
import { toCsv, csvResponseInit } from "@/lib/csv";
import { formatMoneyLoose } from "@/lib/money";

/** Downloads every party's cash-basis balance as at the selected date. */
export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authorised." }, { status: 401 });

  const search = request.nextUrl.searchParams;
  // A balance sheet is a position at a point in time — only "to" matters.
  const range = resolveRange({ to: search.get("to") ?? undefined, preset: search.get("preset") ?? undefined });

  const parties = await cashBasisPartiesWithBalances({ to: range.to });

  const rows = parties.map((p) => [
    p.name,
    formatMoneyLoose(p.cashInPaisa),
    formatMoneyLoose(p.cashOutPaisa),
    formatMoneyLoose(p.balancePaisa),
    p.balancePaisa > 0 ? "Receivable" : p.balancePaisa < 0 ? "Payable" : "Settled",
  ]);

  const csv = toCsv(["Party Name", "Cash In", "Cash Out", "Total Balance", "Type"], rows);

  return new NextResponse(csv, csvResponseInit("balance-sheet.csv"));
}
