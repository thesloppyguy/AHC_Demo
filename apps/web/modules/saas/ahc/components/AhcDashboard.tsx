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
	Bar,
	BarChart,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";
import { useAhcCopilot } from "./AhcCopilot";

const pct = (n: number) => `${Math.round(n * 100)}%`;

function KpiTile({
	label,
	value,
	hint,
	tag,
}: {
	label: string;
	value: string;
	hint: string;
	tag: "Baseline" | "Estimate" | "Assumption" | "Target" | "Calculated";
}) {
	return (
		<Card>
			<CardContent className="space-y-1 pt-6">
				<div className="flex items-center justify-between gap-2">
					<span className="text-muted-foreground text-sm">
						{label}
					</span>
					<Badge variant="outline">{tag}</Badge>
				</div>
				<div className="font-semibold text-3xl">{value}</div>
				<div className="text-muted-foreground text-xs">{hint}</div>
			</CardContent>
		</Card>
	);
}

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
	const { kpis, funnel, escalationLadder, effort, icRollup } = d;

	return (
		<div className="space-y-6">
			<header className="space-y-1">
				<h1 className="font-semibold text-2xl">
					Annual Health Check-up (AHC): AI-first future state
				</h1>
				<p className="text-muted-foreground text-sm">
					Dummy data for demo. Demo date {d.cycle.demoDate}, window
					opens {d.cycle.windowStart}. Labels follow the
					transformation pack: Baseline, Estimate, Assumption, Target.
				</p>
			</header>

			<Card>
				<CardContent className="flex flex-wrap items-center gap-2 pt-6">
					<span className="mr-2 text-sm font-medium">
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
			</Card>

			<section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
				<KpiTile
					label="Completion rate"
					value={pct(kpis.completionRate)}
					hint={`${kpis.completed} of ${kpis.eligible} eligible`}
					tag="Calculated"
				/>
				<KpiTile
					label="Statutory 40+ coverage"
					value={pct(kpis.statutory40Coverage)}
					hint={`${kpis.statutory40Completed} of ${kpis.statutory40Eligible} eligible aged 40+`}
					tag="Target"
				/>
				<KpiTile
					label="Touchless records"
					value={pct(kpis.touchlessRate)}
					hint="Completed with no human touch, over eligible. Target 80%+."
					tag="Target"
				/>
				<KpiTile
					label="Lists reconciled by hand"
					value={`${effort.listsReconciled.before} to ${effort.listsReconciled.after}`}
					hint="Baseline 5 lists; future state removes the reconciliation"
					tag="Baseline"
				/>
				<KpiTile
					label="Active steps"
					value={`${effort.steps.before} to ${effort.steps.after}`}
					hint="Mapped in the process pack"
					tag="Estimate"
				/>
				<KpiTile
					label="Manual steps"
					value={`${effort.manualSteps.before} to ${effort.manualSteps.after}`}
					hint="HUMAN-type steps before and after"
					tag="Estimate"
				/>
				<KpiTile
					label="SSC + HRBP effort per case"
					value={`${effort.minutesPerEmployee.before} to ${effort.minutesPerEmployee.after} min`}
					hint="Per eligible employee per cycle"
					tag="Assumption"
				/>
				<KpiTile
					label="Capacity released / 1,000 staff"
					value={`~${effort.hoursReleasedPer1000} h/yr`}
					hint="Redeploys to site camps and exception care, not headcount"
					tag="Assumption"
				/>
			</section>

			<section className="grid gap-4 lg:grid-cols-2">
				<Card>
					<CardHeader>
						<CardTitle>Completion funnel</CardTitle>
					</CardHeader>
					<CardContent className="h-64">
						<ResponsiveContainer width="100%" height="100%">
							<BarChart
								data={[
									{
										stage: "Eligible",
										value: funnel.eligible,
									},
									{ stage: "Invited", value: funnel.invited },
									{ stage: "Booked", value: funnel.booked },
									{
										stage: "Completed",
										value: funnel.completed,
									},
								]}
							>
								<XAxis dataKey="stage" />
								<YAxis allowDecimals={false} />
								<Tooltip />
								<Bar
									dataKey="value"
									fill="var(--primary)"
									radius={6}
								/>
							</BarChart>
						</ResponsiveContainer>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>Escalation ladder (T1 to T4)</CardTitle>
					</CardHeader>
					<CardContent className="space-y-3">
						{escalationLadder.map((step) => (
							<div
								key={step.level}
								className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"
							>
								<div className="space-y-0.5">
									<div className="flex items-center gap-2 font-medium">
										{step.level}
										{step.statutoryOnly && (
											<Badge variant="secondary">
												40+ only
											</Badge>
										)}
									</div>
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
										{step.triggered
											? "Triggered"
											: "Not yet"}
									</Badge>
								</div>
							</div>
						))}
					</CardContent>
				</Card>
			</section>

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
									<TableHead>IC</TableHead>
									<TableHead>City</TableHead>
									<TableHead>Status</TableHead>
									<TableHead>Highest level</TableHead>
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
											{c.highestLevel ? (
												<Badge variant="destructive">
													{c.highestLevel}
												</Badge>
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
					<CardTitle>Completion by IC (lowest first)</CardTitle>
				</CardHeader>
				<CardContent>
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>IC</TableHead>
								<TableHead>Eligible</TableHead>
								<TableHead>Completed</TableHead>
								<TableHead>Rate</TableHead>
								<TableHead>Open 40+</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{icRollup.map((r) => (
								<TableRow key={r.ic}>
									<TableCell>{r.ic}</TableCell>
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
