import { ExceptionsQueue } from "@saas/ahc/components/ExceptionsQueue";
import { getSession } from "@saas/auth/lib/server";
import { redirect } from "next/navigation";

export default async function Page() {
	const session = await getSession();
	if (!session) redirect("/auth/login");
	if (session.user?.role !== "admin") redirect("/app/ahc");
	return <ExceptionsQueue />;
}
