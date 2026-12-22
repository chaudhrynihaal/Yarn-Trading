import type { Metadata } from "next";
import { LedgerView } from "@/components/ledger-view";

export const metadata: Metadata = { title: "Supplier Ledger" };

export default async function SupplierLedgerPage({
  searchParams,
}: PageProps<"/ledgers/supplier">) {
  return <LedgerView accountType="SUPPLIER" searchParams={await searchParams} />;
}
