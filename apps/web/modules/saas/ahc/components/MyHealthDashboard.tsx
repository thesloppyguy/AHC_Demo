"use client";

import { Badge } from "@repo/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import { Skeleton } from "@repo/ui/skeleton";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useQuery } from "@tanstack/react-query";
import { packageLabel } from "./ahc-ui";
import { CurrentCycleCard } from "./CurrentCycleCard";
import { HistoryTable } from "./HistoryTable";

export function MyHealthDashboard() {
	const { data: me, isLoading } = useQuery(orpc.ahc.me.get.queryOptions());

	if (isLoading) return <Skeleton className="h-64 w-full" />;
	if (!me) {
		return (
			<Card>
				<CardContent className="p-6 text-sm">
					No AHC employee record is linked to your account yet.
				</CardContent>
			</Card>
		);
	}

	const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (
		<div className="flex justify-between gap-4 py-1">
			<span className="text-foreground/60">{k}</span>
			<span className="text-right font-medium">{v}</span>
		</div>
	);

	return (
		<div className="space-y-6">
			<div>
				<h1 className="font-semibold text-2xl">My Health</h1>
				<p className="text-foreground/70 text-sm">
					Annual Health Check-up status for {me.fullName} (
					{me.employeeId}). As of {me.demoDate}. Demo data.
				</p>
			</div>

			<div className="grid gap-4 md:grid-cols-2">
				<CurrentCycleCard me={me} />

				<Card>
					<CardHeader>
						<CardTitle>Profile and eligibility</CardTitle>
					</CardHeader>
					<CardContent className="text-sm">
						<Row k="Department" v={`${me.department} · ${me.ic}`} />
						<Row k="Location" v={me.address ?? me.city} />
						<Row k="Age" v={me.age} />
						<Row k="Hired" v={me.hireDate} />
						<Row
							k="Last check-up"
							v={me.lastCheckupDate ?? "None on record"}
						/>
						<Row
							k="Eligibility"
							v={
								<span className="flex items-center gap-2">
									{me.isEligible
										? "Eligible"
										: "Not eligible"}
									{me.isStatutory40Plus && (
										<Badge>Statutory 40+</Badge>
									)}
								</span>
							}
						/>
						<Row
							k="Rule"
							v={me.eligibilityRule.replace(/_/g, " ")}
						/>
						<Row k="Package" v={packageLabel(me.packageTier)} />
						{me.spouse && (
							<Row
								k="Spouse"
								v={`${me.spouse.name}, ${me.spouse.age} (${me.spouse.eligible ? "eligible" : "not eligible"})`}
							/>
						)}
					</CardContent>
				</Card>
			</div>

			<Card>
				<CardHeader>
					<CardTitle>Previous check-ups</CardTitle>
				</CardHeader>
				<CardContent>
					<HistoryTable rows={me.history} />
				</CardContent>
			</Card>
		</div>
	);
}
