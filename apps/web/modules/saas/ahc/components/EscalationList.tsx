"use client";

import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useQuery } from "@tanstack/react-query";
import { useAhcCopilot } from "./AhcCopilot";
import { StageBadge } from "./StageBadge";

/** Response-time countdown for the HRBP stage: 7 days to resolve. */
function Countdown({ days }: { days: number | null }) {
	if (days === null) return <span className="text-muted-foreground">-</span>;
	if (days < 0)
		return (
			<Badge variant="destructive">{Math.abs(days)} days overdue</Badge>
		);
	return <Badge variant="outline">{days} days left</Badge>;
}

export function EscalationList() {
	const { ask } = useAhcCopilot();
	const { data, isPending } = useQuery(
		orpc.ahc.escalations.list.queryOptions(),
	);

	const stages = [...new Set((data ?? []).map((r) => r.stage))];
	const byStage = (stage: string) =>
		(data ?? []).filter((r) => r.stage === stage);

	return (
		<div className="space-y-6">
			<header className="space-y-1">
				<h1 className="font-semibold text-2xl">
					Pending and escalations
				</h1>
				<p className="text-muted-foreground text-sm">
					Employees whose check-up is still open, grouped by the stage
					they have reached. The HRBP has 7 days to resolve a case
					once it reaches them.
				</p>
			</header>

			{isPending ? (
				<div className="text-muted-foreground text-sm">Loading...</div>
			) : stages.length === 0 ? (
				<Card>
					<CardContent className="p-6 text-sm">
						No open escalations at the current demo date.
					</CardContent>
				</Card>
			) : (
				[...stages]
					.sort(
						(a, b) =>
							(byStage(b)[0]?.stageOrder ?? 0) -
							(byStage(a)[0]?.stageOrder ?? 0),
					)
					.map((stage) => (
						<Card key={stage}>
							<CardHeader className="flex flex-row items-center justify-between">
								<CardTitle className="flex items-center gap-2">
									<StageBadge stage={stage} />
									<span className="text-muted-foreground text-sm font-normal">
										{byStage(stage).length} open
									</span>
								</CardTitle>
								<span className="text-muted-foreground text-xs">
									Owner: {byStage(stage)[0]?.ownerRole}
								</span>
							</CardHeader>
							<CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
								{byStage(stage)
									.slice(0, 12)
									.map((r) => (
										<div
											key={r.id}
											className="space-y-2 rounded-lg border p-3 text-sm"
										>
											<div className="flex items-start justify-between gap-2">
												<div>
													<div className="font-medium">
														{r.employee.fullName}
													</div>
													<div className="text-muted-foreground text-xs">
														{r.employee.city} ·{" "}
														{r.employee.ic}
													</div>
												</div>
												{r.employee
													.isStatutory40Plus && (
													<Badge>Statutory 40+</Badge>
												)}
											</div>
											<div className="flex items-center justify-between text-xs">
												<span className="text-muted-foreground">
													Open {r.daysOpen} days
												</span>
												<Countdown
													days={r.daysToDeadline}
												/>
											</div>
											<div className="text-muted-foreground text-xs">
												HRBP: {r.employee.hrbpName}
											</div>
											<Button
												size="sm"
												variant="outline"
												onClick={() =>
													ask(
														`Draft a WhatsApp reminder for ${r.employee.employeeId} and tell me the next step.`,
													)
												}
											>
												Contact via agent
											</Button>
										</div>
									))}
								{byStage(stage).length > 12 && (
									<p className="text-muted-foreground text-xs">
										Showing 12 of {byStage(stage).length}.
									</p>
								)}
							</CardContent>
						</Card>
					))
			)}
		</div>
	);
}
