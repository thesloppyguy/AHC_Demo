"use client";

import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Card, CardContent } from "@repo/ui/card";
import { Input } from "@repo/ui/input";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@repo/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/tabs";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { money, packageLabel, ReimbursementBadge } from "./ahc-ui";
import { CampPlanCard } from "./CampPlanCard";
import { ReimbursementReviewDrawer } from "./ReimbursementReviewDrawer";

type Filter = "ALL" | "SUBMITTED" | "ACTION_REQUIRED";

const FILTERS: { value: Filter; label: string }[] = [
	{ value: "ALL", label: "All" },
	{ value: "SUBMITTED", label: "Needs review" },
	{ value: "ACTION_REQUIRED", label: "Waiting on employee" },
];

function CampApprovals() {
	const queryClient = useQueryClient();
	const plans = useQuery(orpc.ahc.camps.plans.queryOptions());
	const decide = useMutation(orpc.ahc.camps.decide.mutationOptions());

	const onDecide = async (id: string, decision: "APPROVED" | "REJECTED") => {
		try {
			await decide.mutateAsync({ id, decision });
			toast.success(
				decision === "APPROVED"
					? "Camp plan approved"
					: "Camp plan rejected",
			);
			queryClient.invalidateQueries();
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not save");
		}
	};

	if (plans.isPending) {
		return <div className="text-muted-foreground text-sm">Loading...</div>;
	}
	if (!plans.data || plans.data.length === 0) {
		return (
			<Card>
				<CardContent className="p-6 text-sm">
					There are no camp plans to review.
				</CardContent>
			</Card>
		);
	}
	return (
		<div className="grid gap-4 lg:grid-cols-2">
			{plans.data.map((p) => (
				<CampPlanCard
					key={p.id}
					plan={p}
					busy={decide.isPending}
					onDecide={(decision) => onDecide(p.id, decision)}
				/>
			))}
		</div>
	);
}

function ReimbursementApprovals() {
	const [filter, setFilter] = useState<Filter>("ALL");
	const [search, setSearch] = useState("");
	const [openId, setOpenId] = useState<string | null>(null);
	const claims = useQuery(
		orpc.ahc.approvals.reimbursements.list.queryOptions(),
	);

	const q = search.trim().toLowerCase();
	const matches = (c: NonNullable<typeof claims.data>[number]) =>
		!q ||
		[c.employee.fullName, c.employee.city, c.provider]
			.filter(Boolean)
			.some((s) => String(s).toLowerCase().includes(q));
	const rows = (claims.data ?? []).filter(
		(c) => (filter === "ALL" || c.status === filter) && matches(c),
	);
	const count = (f: Filter) =>
		(claims.data ?? []).filter(
			(c) => (f === "ALL" || c.status === f) && matches(c),
		).length;

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center gap-2 justify-between">
				<Input
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					placeholder="Search employee, city or provider..."
					className="w-full sm:max-w-xs"
				/>
				<div className="flex flex-wrap gap-2">
				{FILTERS.map((f) => (
					<Button
						key={f.value}
						size="sm"
						variant={filter === f.value ? "default" : "outline"}
						onClick={() => setFilter(f.value)}
					>
						{f.label} ({count(f.value)})
					</Button>
				))}
				</div>
			</div>

			{claims.isPending ? (
				<div className="text-muted-foreground text-sm">Loading...</div>
			) : rows.length === 0 ? (
				<Card>
					<CardContent className="p-6 text-sm text-center">
						No reimbursement claims in this list.
					</CardContent>
				</Card>
			) : (
				<Card>
					<CardContent className="pt-6">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Employee</TableHead>
									<TableHead>Check-up</TableHead>
									<TableHead>Amount</TableHead>
									<TableHead>Documents</TableHead>
									<TableHead>Status</TableHead>
									<TableHead />
								</TableRow>
							</TableHeader>
							<TableBody>
								{rows.map((c) => (
									<TableRow key={c.id}>
										<TableCell>
											<div className="flex items-center gap-2 font-medium">
												{c.employee.fullName}
												{c.employee
													.isStatutory40Plus && (
													<Badge variant="secondary">
														40+
													</Badge>
												)}
											</div>
											<div className="text-muted-foreground text-xs">
												{c.subject === "SPOUSE"
													? "Spouse · "
													: ""}
												{c.employee.city}
											</div>
										</TableCell>
										<TableCell>
											<div>{c.performedOn}</div>
											<div className="text-muted-foreground text-xs">
												{c.provider} ·{" "}
												{packageLabel(c.packageTier)}
											</div>
										</TableCell>
										<TableCell>{money(c.amount)}</TableCell>
										<TableCell className="text-sm">
											{c.fileCount} bill
											{c.fileCount === 1 ? "" : "s"}
											{c.hasReport ? " · report" : ""}
										</TableCell>
										<TableCell>
											<ReimbursementBadge
												status={c.status}
											/>
											{c.submittedOn && (
												<div className="text-muted-foreground text-xs">
													Updated {c.submittedOn}
												</div>
											)}
										</TableCell>
										<TableCell>
											<Button
												size="sm"
												variant="outline"
												onClick={() => setOpenId(c.id)}
											>
												Review
											</Button>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</CardContent>
				</Card>
			)}
			<ReimbursementReviewDrawer
				claimId={openId}
				onClose={() => setOpenId(null)}
			/>
		</div>
	);
}

/** One place for admins to decide camp plans and reimbursement claims. */
export function Approvals() {
	const plans = useQuery(orpc.ahc.camps.plans.queryOptions());
	const claims = useQuery(
		orpc.ahc.approvals.reimbursements.list.queryOptions(),
	);
	const openPlans = (plans.data ?? []).filter(
		(p) => p.status === "PENDING_APPROVAL",
	).length;
	const toReview = (claims.data ?? []).filter(
		(c) => c.status === "SUBMITTED",
	).length;

	return (
		<div className="space-y-6">
			<Tabs defaultValue="reimbursements">
				<TabsList className="w-full">
					<TabsTrigger value="reimbursements" className="w-full">
						Reimbursements{toReview > 0 ? ` (${toReview})` : ""}
					</TabsTrigger>
					<TabsTrigger value="camps" className="w-full">
						Camp approvals{openPlans > 0 ? ` (${openPlans})` : ""}
					</TabsTrigger>
				</TabsList>
				<TabsContent value="reimbursements" className="mt-4">
					<ReimbursementApprovals />
				</TabsContent>
				<TabsContent value="camps" className="mt-4">
					<CampApprovals />
				</TabsContent>
			</Tabs>
		</div>
	);
}
