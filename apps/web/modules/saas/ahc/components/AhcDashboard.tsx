"use client";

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
	ActivityIcon,
	HeartPulseIcon,
	RefreshCwIcon,
	UserRoundXIcon,
	UsersIcon,
} from "lucide-react";
import { toast } from "sonner";
import { ChartCard, CompletionBars } from "./AhcCharts";
import { KpiTile } from "./KpiTile";

const formatCount = (n: number) => n.toLocaleString("en-IN");

type Rollup = {
	key: string;
	label: string;
	headcount: number;
	withAhc: number;
};

const toBars = (rows: Rollup[], limit = 8) => {
	const sorted = [...rows].sort((a, b) => b.headcount - a.headcount);
	const bars = (rs: Rollup[]) =>
		rs.map((r) => ({
			name: r.label || r.key,
			completed: r.withAhc,
			open: Math.max(0, r.headcount - r.withAhc),
		}));
	if (sorted.length <= limit) return bars(sorted);
	const rest = sorted.slice(limit);
	return [
		...bars(sorted.slice(0, limit)),
		{
			name: `Other (${rest.length})`,
			completed: rest.reduce((n, r) => n + r.withAhc, 0),
			open: rest.reduce(
				(n, r) => n + Math.max(0, r.headcount - r.withAhc),
				0,
			),
		},
	];
};

export function AhcDashboard() {
	const queryClient = useQueryClient();
	const summary = useQuery(orpc.ahc.dashboard.summary.queryOptions());
	const syncEmployees = useMutation(
		orpc.ahc.dashboard.syncEmployees.mutationOptions(),
	);

	const onSyncEmployees = async () => {
		try {
			const result = await syncEmployees.mutateAsync({});
			toast.success(
				result.jobId
					? `Employee sync queued (job ${result.jobId})`
					: "Employee sync queued",
			);
			void queryClient.invalidateQueries({
				queryKey: orpc.ahc.dashboard.summary.key(),
			});
		} catch (e) {
			toast.error(
				e instanceof Error
					? e.message
					: "Could not start employee sync",
			);
		}
	};

	const header = (
		<div className="flex flex-wrap items-start justify-between gap-3">
			<div>
				<h1 className="font-semibold text-2xl">Company Overview</h1>
				<p className="text-foreground/60 text-sm">
					Employee master headcount and AHC history coverage
				</p>
			</div>
			<Button
				type="button"
				onClick={onSyncEmployees}
				loading={syncEmployees.isPending}
			>
				<RefreshCwIcon className="mr-2 size-4" />
				Sync Employees
			</Button>
		</div>
	);

	if (summary.isPending) {
		return (
			<div className="space-y-6">
				{header}
				<div className="text-muted-foreground text-sm">
					Loading AHC dashboard...
				</div>
			</div>
		);
	}
	if (summary.isError || !summary.data) {
		return (
			<div className="space-y-6">
				{header}
				<div className="text-destructive text-sm">
					Could not load the AHC dashboard. Confirm the
					employee-master schema is pushed and the daily sync has run.
				</div>
			</div>
		);
	}

	const d = summary.data;

	return (
		<div className="space-y-6">
			{header}

			<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
				<KpiTile
					label="Employees"
					value={formatCount(d.headcount)}
					icon={UsersIcon}
				/>
				<KpiTile
					label="With AHC history"
					value={formatCount(d.withAhcHistory)}
					icon={HeartPulseIcon}
					tone="good"
				/>
				<KpiTile
					label="Without AHC history"
					value={formatCount(d.withoutAhcHistory)}
					icon={UserRoundXIcon}
					tone="warn"
				/>
				<KpiTile
					label="Coverage"
					value={`${d.coveragePct}%`}
					icon={ActivityIcon}
					progress={d.coveragePct}
				/>
			</div>

			{/* <div className="grid gap-4 lg:grid-cols-2">
				<ChartCard title="By Independent Company">
					<CompletionBars data={toBars(d.byIc)} />
				</ChartCard>
				<ChartCard title="By business unit">
					<CompletionBars data={toBars(d.byBusinessUnit)} />
				</ChartCard>
			</div> */}

			{/* <ChartCard title="By base location">
				<CompletionBars data={toBars(d.byLocation)} />
			</ChartCard> */}

			<Card>
				<CardHeader>
					<CardTitle>IC rollup</CardTitle>
				</CardHeader>
				<CardContent>
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>IC</TableHead>
								<TableHead>Headcount</TableHead>
								<TableHead>With AHC</TableHead>
								<TableHead>Coverage</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{d.byIc.map((row) => (
								<TableRow key={row.key}>
									<TableCell>
										<div className="font-medium">
											{row.label}
										</div>
										<div className="text-foreground/60 text-xs">
											{row.key}
										</div>
									</TableCell>
									<TableCell>{row.headcount}</TableCell>
									<TableCell>{row.withAhc}</TableCell>
									<TableCell>
										{row.headcount === 0
											? "0%"
											: `${Math.round((row.withAhc / row.headcount) * 100)}%`}
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</CardContent>
			</Card>

			{/* <Card>
				<CardHeader>
					<CardTitle>Worker audit trail</CardTitle>
				</CardHeader>
				<CardContent>
					{d.auditTrail.length === 0 ? (
						<p className="text-muted-foreground text-sm">
							No worker events yet. Run employee-sync to populate
							this trail.
						</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>When (IST)</TableHead>
									<TableHead>Actor</TableHead>
									<TableHead>Action</TableHead>
									<TableHead>Subject</TableHead>
									<TableHead>Detail</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{d.auditTrail.map((row) => (
									<TableRow key={row.id}>
										<TableCell className="whitespace-nowrap text-xs">
											{row.createdAt
												? new Date(
														row.createdAt,
													).toLocaleString("en-IN", {
														timeZone: "Asia/Kolkata",
													})
												: "—"}
										</TableCell>
										<TableCell className="text-xs">
											{row.actor}
										</TableCell>
										<TableCell className="font-medium text-xs">
											{row.action}
										</TableCell>
										<TableCell className="text-xs">
											{row.subject ?? "—"}
										</TableCell>
										<TableCell className="max-w-md truncate font-mono text-[11px] text-foreground/70">
											{row.detail
												? JSON.stringify(row.detail)
												: "—"}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card> */}
		</div>
	);
}
