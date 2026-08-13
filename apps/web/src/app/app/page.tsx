import { requireUser } from "@/lib/auth";
import { StudentHome } from "@/features/student/home";

export default async function AppHomePage() {
  const user = await requireUser();
  return <StudentHome user={user} />;
}
