"use client";

import { MaterialsManager } from "@/components/academics/materials-manager";
import { PageHeader } from "@/components/portal/ui";

export default function TeacherMaterialsManagerPage() {
  return (
    <div>
      <PageHeader title="Study materials" description="Students open a subject, then a folder such as Textbook or Class Notes, and see its files in order." />
      <MaterialsManager />
    </div>
  );
}
