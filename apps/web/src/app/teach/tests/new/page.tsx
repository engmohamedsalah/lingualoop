import { requireRole } from "@/lib/auth";
import { TestBuilder } from "@/features/teacher/test-builder";

export default async function TestBuilderPage() {
  await requireRole("teacher", "admin");
  return <TestBuilder />;
}
