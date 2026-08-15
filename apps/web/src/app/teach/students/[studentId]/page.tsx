import { notFound } from "next/navigation";
import { prisma } from "@lingualoop/db";
import { requireTeachingContext } from "@/lib/auth";
import { StudentDetail } from "@/features/teacher/students/student-detail";
import { createPrismaTeacherStudentsRepository, getStudentDetail } from "@/features/teacher/students/service";

export default async function StudentDetailPage({ params }: { params: Promise<{ studentId: string }> }) {
  const actor = await requireTeachingContext();
  const { studentId } = await params;
  const result = await getStudentDetail(createPrismaTeacherStudentsRepository(prisma), actor, studentId);
  if (!result.ok) notFound();
  return <StudentDetail student={result.student} />;
}
