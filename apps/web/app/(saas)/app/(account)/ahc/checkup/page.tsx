import { CheckupsTabs } from "@saas/ahc/components/CheckupsTabs";
import { getSession } from "@saas/auth/lib/server";
import { redirect } from "next/navigation";

export default async function CheckupPage() {
	const session = await getSession();
	if (!session) redirect("/auth/login");
	return (
			<CheckupsTabs isAdmin={session.user?.role === "admin"} />
	);
}
