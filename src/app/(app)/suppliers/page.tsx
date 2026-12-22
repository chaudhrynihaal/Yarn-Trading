import Link from "next/link";
import type { Metadata } from "next";
import { suppliersWithBalances } from "@/lib/queries";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { Balance, BalanceLegend } from "@/components/money-display";
import { SupplierForm } from "@/components/forms/supplier-form";

export const metadata: Metadata = { title: "Suppliers" };

export default async function SuppliersPage() {
  const suppliers = await suppliersWithBalances();

  return (
    <>
      <PageHeader
        title="Suppliers"
        subtitle={`${suppliers.length} supplier${suppliers.length === 1 ? "" : "s"} on record`}
      />

      {/* Suppliers are set up rarely — inline like the Party page, rather
          than a separate route, since there is no in-flow that needs one. */}
      <details className="no-print mb-4 rounded-lg border border-edge bg-panel">
        <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium text-accent">
          + Add a supplier
        </summary>
        <div className="border-t border-edge p-4">
          <SupplierForm />
        </div>
      </details>

      {suppliers.length === 0 ? (
        <Card>
          <EmptyState
            title="No suppliers yet"
            message="Add a yarn supplier to track what's owed to them on credit purchases."
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {suppliers.map((supplier) => (
              <Link
                key={supplier.id}
                href={`/suppliers/${supplier.id}`}
                className="rounded-lg border border-edge bg-panel p-4 shadow-sm
                           transition-colors hover:border-accent hover:bg-panel-raised"
              >
                <h2 className="truncate font-semibold text-ink">{supplier.name}</h2>

                {supplier.contact ? (
                  <p className="mt-0.5 truncate text-xs text-ink-muted">
                    {supplier.contact}
                  </p>
                ) : null}
                {supplier.address ? (
                  <p className="mt-0.5 line-clamp-2 text-xs text-ink-faint">
                    {supplier.address}
                  </p>
                ) : null}

                <div className="mt-3 flex items-baseline justify-between gap-2 border-t border-edge pt-2">
                  <span className="text-xs text-ink-muted">Balance</span>
                  <Balance paisa={supplier.balancePaisa} />
                </div>
              </Link>
            ))}
          </div>

          <BalanceLegend className="mt-4" />
        </>
      )}
    </>
  );
}
