"use client";

import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@repo/ui/table";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	BookingsLine,
	ChartCard,
	CompletionBars,
	FunnelChart,
	OutreachBars,
	ShareDonut,
} from "./AhcCharts";
import { useAhcCopilot } from "./AhcCopilot";
import { KpiTile } from "./KpiTile";
import { StageBadge } from "./StageBadge";

const pct = (n: number) => `${Math.round(n * 100)}%`;

type Rollup = {
	name: string;
	eligible: number;
	completed: number;
};
/**
 * Largest groups first. Anything past `limit` is folded into one "Other" bar so
 * every bar stays readable and every label is shown.
 */
const toBars = (rows: Rollup[], limit = 8) => {
	const sorted = [...rows].sort((a, b) => b.eligible - a.eligible);
	const bars = (rs: Rollup[]) =>
		rs.map((r) => ({
			name: r.name,
			completed: r.completed,
			open: r.eligible - r.completed,
		}));
	if (sorted.length <= limit) {
		return bars(sorted);
	}
	const rest = sorted.slice(limit);
	return [
		...bars(sorted.slice(0, limit)),
		{
			name: `Other (${rest.length})`,
			completed: rest.reduce((n, r) => n + r.completed, 0),
			open: rest.reduce((n, r) => n + (r.eligible - r.completed), 0),
		},
	];
};

export function AhcDashboard() {
	const queryClient = useQueryClient();
	const { ask } = useAhcCopilot();
	const summary = useQuery(orpc.ahc.dashboard.summary.queryOptions());
	const statutory = useQuery(orpc.ahc.dashboard.statutory40.queryOptions());

	const refresh = () => queryClient.invalidateQueries();
	const advance = useMutation(
		orpc.ahc.demo.advanceClock.mutationOptions({ onSuccess: refresh }),
	);
	const feed = useMutation(
		orpc.ahc.demo.runProviderFeed.mutationOptions({ onSuccess: refresh }),
	);

	if (summary.isPending) {
		return (
			<div className="text-muted-foreground text-sm">
				Loading AHC dashboard...
			</div>
		);
	}
	if (summary.isError || !summary.data) {
		return (
			<div className="text-destructive text-sm">
				Could not load the AHC dashboard. Check the database connection
				and that the AHC migration and seed have run.
			</div>
		);
	}

	const d = summary.data;
	const { kpis, funnel, escalationLadder, effort } = d;
	const ttr = d.timeToRecord;

	return (
		<div className="space-y-6">
			{/* <Card>
				<CardContent className="flex flex-wrap items-center gap-2 pt-6">
					<span className="mr-2 font-medium text-sm">
						Demo controls
					</span>
					<Button
						size="sm"
						variant="outline"
						disabled={advance.isPending}
						onClick={() => advance.mutate({ days: 7 })}
					>
						Advance clock +7 days
					</Button>
					<Button
						size="sm"
						variant="outline"
						disabled={advance.isPending}
						onClick={() => advance.mutate({ days: 15 })}
					>
						Advance clock +15 days
					</Button>
					<Button
						size="sm"
						disabled={feed.isPending}
						onClick={() => feed.mutate({ count: 5 })}
					>
						Run provider feed (5 booked cases)
					</Button>
					<Button
						size="sm"
						variant="secondary"
						onClick={() =>
							ask(
								"Summarise the open statutory 40+ cases and what should happen next.",
							)
						}
					>
						Ask AHC agent
					</Button>
				</CardContent>
			</Card> */}

			<section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
				<KpiTile
					label="Completion rate"
					value={pct(kpis.completionRate)}
					hint={`${kpis.completed} of ${kpis.eligible} eligible`}
					tag="Calculated"
				/>
				{/* <KpiTile
					label="Statutory 40+ coverage"
					value={pct(kpis.statutory40Coverage)}
					hint={`${kpis.statutory40Completed} of ${kpis.statutory40Eligible} eligible aged 40+. Target 100%.`}
					tag="Target"
					tone={kpis.statutory40Coverage >= 1 ? "good" : "bad"}
				/> */}
				{/* <KpiTile
					label="Time to record"
					value={ttr.records ? `${ttr.averageDays} days` : "-"}
					hint={`Check-up to health record. ${pct(ttr.withinTwoDaysRate)} within 2 days. Target 2 days or less.`}
					tag="Target"
					tone={
						ttr.records === 0
							? undefined
							: ttr.averageDays <= 2
								? "good"
								: "warn"
					}
				/> */}
				<KpiTile
					label="Cashless Journey"
					value={pct(kpis.touchlessRate)}
					hint=""
					tag="Target"
					tone={kpis.touchlessRate >= 0.8 ? "good" : "warn"}
				/>
				<KpiTile
					label="Approval Queue"
					value={`${d.exceptions.open}`}
					hint={`${pct(d.exceptions.rate)} of ${d.exceptions.total} submitted bills need a person to review.`}
					tag="Calculated"
					tone={d.exceptions.open === 0 ? "good" : "warn"}
				/>
				<KpiTile
					label="Spouse coverage"
					value={`${d.spouse.booked} of ${d.spouse.eligible}`}
					hint="Eligible spouses with a booked check-up"
					tag="Calculated"
				/>
				{/* <KpiTile
					label="Lists reconciled by hand"
					value={`${effort.listsReconciled.before} to ${effort.listsReconciled.after}`}
					hint="Baseline 5 lists; the new process removes the reconciliation"
					tag="Baseline"
				/>
				<KpiTile
					label="Capacity released / 1,000 staff"
					value={`~${effort.hoursReleasedPer1000} h/yr`}
					hint="Redeploys to site camps and exception care, not headcount"
					tag="Assumption"
				/> */}
			</section>

			<section className="grid gap-4 lg:grid-cols-2">
				<ChartCard
					title="Completion funnel"
					takeaway={`${funnel.completed} of ${funnel.eligible} eligible employees have completed their check-up.`}
				>
					<FunnelChart
						data={[
							{ stage: "Eligible", value: funnel.eligible },
							{ stage: "Invited", value: funnel.invited },
							{ stage: "Booked", value: funnel.booked },
							{ stage: "Completed", value: funnel.completed },
						]}
					/>
				</ChartCard>

				<ChartCard
					title="Statutory 40+ coverage"
					takeaway={`${d.statutory40.completed} of ${kpis.statutory40Eligible} eligible employees aged 40+ have completed. Target 100%.`}
					height="h-52"
				>
					<ShareDonut
						solid
						data={[
							{
								name: "Completed",
								value: d.statutory40.completed,
							},
							{ name: "Still open", value: d.statutory40.open },
						]}
					/>
				</ChartCard>
			</section>

			{/* <Card>
				<CardHeader>
					<CardTitle>Escalation ladder</CardTitle>
					<p className="text-muted-foreground text-sm">
						Open cases at each stage. Stages trigger at fixed
						intervals after the window opens.
					</p>
				</CardHeader>
				<CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
					{escalationLadder.map((step) => (
						<div
							key={step.level}
							className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"
						>
							<div className="space-y-1">
								<StageBadge stage={step.label} />
								{step.statutoryOnly && (
									<Badge variant="secondary" className="ml-1">
										40+ only
									</Badge>
								)}
								<div className="text-muted-foreground text-xs">
									Owner: {step.ownerRole}
								</div>
								<div className="text-muted-foreground text-xs">
									Triggers {step.triggerDate}
								</div>
							</div>
							<div className="text-right">
								<div className="font-semibold text-xl">
									{step.open}
								</div>
								<Badge
									variant={
										step.triggered
											? "destructive"
											: "outline"
									}
								>
									{step.triggered ? "Triggered" : "Not yet"}
								</Badge>
							</div>
						</div>
					))}
				</CardContent>
			</Card> */}

			<section className="grid gap-4 lg:grid-cols-2">
				<ChartCard
					title="Completion by business unit"
					takeaway="Largest business units by eligible staff. The rest are grouped as Other."
					height="h-80"
				>
					<CompletionBars data={toBars(d.businessUnitRollup)} />
				</ChartCard>
				<ChartCard
					title="Completion by location"
					takeaway="Largest locations by eligible staff. The rest are grouped as Other."
					height="h-80"
				>
					<CompletionBars data={toBars(d.locationRollup, 9)} />
				</ChartCard>
			</section>

			<section className="grid gap-4 lg:grid-cols-2">
				<ChartCard
					title="Not booked yet, by reason"
					takeaway="Why these employees are eligible."
					height="h-52"
				>
					<ShareDonut data={d.notBookedByReason} />
				</ChartCard>
				{/* <ChartCard
					title="Centre visit or home collection"
					takeaway="How eligible employees prefer to be seen."
					height="h-52"
				>
					<ShareDonut data={d.deliveryMode} />
				</ChartCard> */}
				<ChartCard
					title="Invites by channel"
					takeaway="Where invites and nudges are sent."
					height="h-52"
				>
					<ShareDonut data={d.channelMix} />
				</ChartCard>
			</section>

			<section className="grid gap-4 lg:grid-cols-2">
				<ChartCard
					title="Bookings over time"
					takeaway="Running total of bookings across the check-up window."
				>
					<BookingsLine data={d.bookingsOverTime} />
				</ChartCard>
				<ChartCard
					title="Invites and nudges sent"
					takeaway="Nudges stop once an employee books."
				>
					<OutreachBars data={d.outreach} />
				</ChartCard>
			</section>

			{/* <ChartCard
				title="Centre capacity"
				takeaway="Share of seats booked at each centre, by day."
				height="h-96"
			>
				<SlotHeatmap data={d.slotUtilisation} />
			</ChartCard> */}

			{/* <ChartCard
				title="Effort per employee, before and after"
				takeaway={`About ${effort.minutesPerEmployee.before} minutes of SSC and HRBP time today, about ${effort.minutesPerEmployee.after} with the new process (assumption).`}
				height="h-56"
			>
				<EffortBars
					before={effort.minutesPerEmployee.before}
					after={effort.minutesPerEmployee.after}
				/>
			</ChartCard> */}

			<Card>
				<CardHeader>
					<CardTitle>Statutory 40+ view: open cases</CardTitle>
				</CardHeader>
				<CardContent>
					{statutory.isPending ? (
						<div className="text-muted-foreground text-sm">
							Loading...
						</div>
					) : statutory.data && statutory.data.length > 0 ? (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Employee</TableHead>
									<TableHead>Age</TableHead>
									<TableHead>Independent company</TableHead>
									<TableHead>City</TableHead>
									<TableHead>Status</TableHead>
									<TableHead>Escalation stage</TableHead>
									<TableHead />
								</TableRow>
							</TableHeader>
							<TableBody>
								{statutory.data.slice(0, 15).map((c) => (
									<TableRow key={c.employeeId}>
										<TableCell>
											<div className="font-medium">
												{c.fullName}
											</div>
											<div className="text-muted-foreground text-xs">
												{c.employeeId}
											</div>
										</TableCell>
										<TableCell>{c.age}</TableCell>
										<TableCell>{c.ic}</TableCell>
										<TableCell>{c.city}</TableCell>
										<TableCell>{c.statusLabel}</TableCell>
										<TableCell>
											{c.highestStage ? (
												<StageBadge
													stage={c.highestStage}
												/>
											) : (
												<Badge variant="outline">
													None
												</Badge>
											)}
										</TableCell>
										<TableCell>
											<Button
												size="sm"
												variant="outline"
												onClick={() =>
													ask(
														`Draft a WhatsApp invite for ${c.employeeId} and tell me the next step.`,
													)
												}
											>
												Ask agent
											</Button>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					) : (
						<div className="text-muted-foreground text-sm">
							No open statutory 40+ cases at the current demo
							date.
						</div>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>
						Completion by independent company (lowest first)
					</CardTitle>
				</CardHeader>
				<CardContent>
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Independent company</TableHead>
								<TableHead>Eligible</TableHead>
								<TableHead>Completed</TableHead>
								<TableHead>Rate</TableHead>
								<TableHead>Open 40+</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{d.icRollup.map((r) => (
								<TableRow key={r.name}>
									<TableCell>{r.name}</TableCell>
									<TableCell>{r.eligible}</TableCell>
									<TableCell>{r.completed}</TableCell>
									<TableCell>
										{pct(r.completionRate)}
									</TableCell>
									<TableCell>{r.statutory40Open}</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</CardContent>
			</Card>
		</div>
	);
}
