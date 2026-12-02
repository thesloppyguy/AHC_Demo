import { AhcDashboard } from "@saas/ahc/components/AhcDashboard";
import { MyHealthDashboard } from "@saas/ahc/components/MyHealthDashboard";
import { getSession } from "@saas/auth/lib/server";
import { redirect } from "next/navigation";

export default async function AhcPage() {
	const session = await getSession();
	if (!session) redirect("/auth/login");
	const isAdmin = session.user?.role === "admin";
	return (
		<div className="space-y-10">
			<MyHealthDashboard />
			{isAdmin && (
				<section>
					<h2 className="mb-4 font-semibold text-xl">
						Company overview
					</h2>
					<AhcDashboard />
				</section>
			)}
		</div>
	);
}
