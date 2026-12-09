import { OutboundQueue } from "@saas/ahc/components/OutboundQueue";
import { getSession } from "@saas/auth/lib/server";
import { redirect } from "next/navigation";

export default async function OutboundQueuePage() {
	const session = await getSession();
	if (!session) redirect("/auth/login");
	if (session.user?.role !== "admin") redirect("/app/ahc");
	return <OutboundQueue />;
}
