"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import { Skeleton } from "@repo/ui/skeleton";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useQuery } from "@tanstack/react-query";
import { MyHistoryTable } from "./MyHistoryTable";

export function MyCheckups() {
	const { data: me, isLoading } = useQuery(orpc.ahc.me.get.queryOptions());
	if (isLoading) return <Skeleton className="h-64 w-full" />;
	if (!me) {
		return (
			<p className="text-sm">
				No AHC employee record is linked to your account.
			</p>
		);
	}
	return (
		<div className="space-y-6">
			<Card>
				<CardHeader>
					<CardTitle>Latest check-up</CardTitle>
				</CardHeader>
				<CardContent className="text-sm">
					{me.latestAppointment ? (
						<p>
							{me.latestAppointment.date} ·{" "}
							{me.latestAppointment.hospitalName} ·{" "}
							{me.latestAppointment.city}
						</p>
					) : (
						<p className="text-foreground/60">
							No AHC history synced yet.
						</p>
					)}
				</CardContent>
			</Card>
			<Card>
				<CardHeader>
					<CardTitle>Previous check-ups</CardTitle>
				</CardHeader>
				<CardContent>
					<MyHistoryTable rows={me.history} />
				</CardContent>
			</Card>
		</div>
	);
}
