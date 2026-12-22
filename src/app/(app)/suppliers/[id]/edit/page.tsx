import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { Card, PageHeader } from "@/components/ui";
import { DeleteForm } from "@/components/action-form";
import { SupplierForm } from "@/components/forms/supplier-form";
import { deleteSupplierAction } from "@/app/actions/suppliers";

export const metadata: Metadata = { title: "Edit supplier" };

export default async function EditSupplierPage({
  params,
}: PageProps<"/suppliers/[id]/edit">) {
  const { id } = await params;
  const supplier = await db.supplier.findFirst({ where: { id, deletedAt: null } });
  if (!supplier) notFound();

  return (
    <div className="max-w-2xl">
      <PageHeader title={`Edit ${supplier.name}`} />

      <Card className="p-4">
        <SupplierForm value={supplier} />
      </Card>

      <Card className="mt-4 p-4">
        <h2 className="text-sm font-semibold text-ink">Delete supplier</h2>
        <p className="mt-1 mb-3 text-xs text-ink-muted">
          Only possible while the supplier has no yarn purchases against it. The
          record is kept in the audit trail.
        </p>
        <DeleteForm
          action={deleteSupplierAction}
          id={supplier.id}
          label="Delete supplier"
          confirm={`Delete "${supplier.name}"?`}
        />
      </Card>
    </div>
  );
}
