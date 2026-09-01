import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { Card, PageHeader } from "@/components/ui";
import { DeleteForm } from "@/components/action-form";
import { WeavingForm } from "@/components/forms/weaving-form";
import { deleteWeavingAction } from "@/app/actions/weavings";

export const metadata: Metadata = { title: "Edit weaving" };

export default async function EditWeavingPage({ params }: PageProps<"/weavings/[id]/edit">) {
  const { id } = await params;
  const weaving = await db.weaving.findFirst({ where: { id, deletedAt: null } });
  if (!weaving) notFound();

  return (
    <div className="max-w-2xl">
      <PageHeader title={`Edit ${weaving.name}`} />

      <Card className="p-4">
        <WeavingForm value={weaving} />
      </Card>

      <Card className="mt-4 p-4">
        <h2 className="text-sm font-semibold text-ink">Delete weaving</h2>
        <p className="mt-1 mb-3 text-xs text-ink-muted">
          Only possible while the weaving has no lots. The record is kept in the
          audit trail.
        </p>
        <DeleteForm
          action={deleteWeavingAction}
          id={weaving.id}
          label="Delete weaving"
          confirm={`Delete "${weaving.name}"? It will be hidden from the books but kept in the audit trail.`}
        />
      </Card>
    </div>
  );
}
