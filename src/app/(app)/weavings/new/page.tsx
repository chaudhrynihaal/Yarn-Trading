import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui";
import { WeavingForm } from "@/components/forms/weaving-form";

export const metadata: Metadata = { title: "Add weaving" };

export default function NewWeavingPage() {
  return (
    <div className="max-w-2xl">
      <PageHeader title="Add weaving" subtitle="A loom unit that produces fabric for you" />
      <Card className="p-4">
        <WeavingForm />
      </Card>
    </div>
  );
}
