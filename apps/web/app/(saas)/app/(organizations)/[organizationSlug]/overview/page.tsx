import { AhcDashboard } from "@saas/ahc/components/AhcDashboard";
import { getSession } from "@saas/auth/lib/server";
import { redirect } from "next/navigation";

export default async function Page({
	params,
}: {
	params: Promise<{ organizationSlug: string }>;
}) {
	const { organizationSlug } = await params;
	const session = await getSession();
	if (!session) redirect("/auth/login");
	if (session.user?.role !== "admin") redirect(`/app/${organizationSlug}`);
	return <AhcDashboard />;
}
