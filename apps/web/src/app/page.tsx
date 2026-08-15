import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { sessionDestination } from "@/features/class-context/service";

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  redirect(sessionDestination(user));
}
