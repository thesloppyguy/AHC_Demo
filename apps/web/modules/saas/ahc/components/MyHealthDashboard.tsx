"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import { Skeleton } from "@repo/ui/skeleton";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useQuery } from "@tanstack/react-query";
import { MyHistoryTable } from "./MyHistoryTable";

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
			<div className="flex items-center justify-between gap-4">
				<div>
					<h1 className="font-semibold text-2xl">{me.fullName}</h1>
					<p className="text-foreground/60 text-sm">
						{me.employeeId} · {me.icDescription} ({me.ic})
					</p>
				</div>
			</div>

			<div className="grid gap-4 md:grid-cols-2">
				<Card>
					<CardHeader>
						<CardTitle>My Profile</CardTitle>
					</CardHeader>
					<CardContent className="text-sm">
						<Row k="Email" v={me.email ?? "-"} />
						<Row k="Phone" v={me.phoneNumber || "-"} />
						<Row k="Age / gender" v={`${me.age} / ${me.gender}`} />
						<Row k="IC" v={`${me.icDescription} (${me.ic})`} />
						<Row
							k="SBG"
							v={`${me.sbgDescription || me.sbg} (${me.sbg})`}
						/>
						<Row
							k="Business unit"
							v={`${me.businessUnitDescription} (${me.businessUnit})`}
						/>
						<Row
							k="Base location"
							v={`${me.baseLocationDescription} (${me.baseLocation})`}
						/>
						<Row k="Grade" v={`${me.grade} · ${me.payGrade}`} />
						<Row k="HR manager" v={me.hrmanagerName ?? "-"} />
						<Row k="Hired" v={me.hireDate ?? "-"} />
						<Row
							k="Last check-up"
							v={me.lastCheckupDate ?? "None on record"}
						/>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>Latest AHC</CardTitle>
					</CardHeader>
					<CardContent className="text-sm">
						{me.latestAppointment ? (
							<>
								<Row
									k="Date"
									v={me.latestAppointment.date ?? "-"}
								/>
								<Row
									k="Hospital"
									v={me.latestAppointment.hospitalName}
								/>
								<Row k="City" v={me.latestAppointment.city} />
								<Row
									k="Done for"
									v={me.latestAppointment.ahcDoneFor}
								/>
								<Row
									k="Source"
									v={me.latestAppointment.source}
								/>
							</>
						) : (
							<p className="text-foreground/60">
								No AHC history synced yet.
							</p>
						)}
					</CardContent>
				</Card>
			</div>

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
