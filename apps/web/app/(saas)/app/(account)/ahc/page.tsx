import { MyHealthDashboard } from "@saas/ahc/components/MyHealthDashboard";
import { getSession } from "@saas/auth/lib/server";
import { redirect } from "next/navigation";

export default async function AhcPage() {
	const session = await getSession();
	if (!session) redirect("/auth/login");
	return <MyHealthDashboard />;
}
