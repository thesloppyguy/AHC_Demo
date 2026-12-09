"use client";

import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import { Input } from "@repo/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@repo/ui/select";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@repo/ui/table";
import { Pagination } from "@saas/shared/components/Pagination";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

const PAGE_SIZE = 20;

function StatusBadge({ status }: { status: string }) {
	const tone =
		status === "PENDING"
			? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
			: status === "PAUSED"
				? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
				: status === "DIALING"
					? "bg-violet-500/15 text-violet-700 dark:text-violet-300"
					: status === "COMPLETED"
						? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
						: status === "FAILED"
							? "bg-red-500/15 text-red-700 dark:text-red-300"
							: "bg-muted text-muted-foreground";
	return <Badge className={tone}>{status}</Badge>;
}

export function OutboundQueue() {
	const queryClient = useQueryClient();
	const [page, setPage] = useState(1);
	const [status, setStatus] = useState("ACTIVE");
	const [employeeId, setEmployeeId] = useState("");
	const [force, setForce] = useState(false);

	const { data, isLoading } = useQuery(
		orpc.ahc.outboundQueue.list.queryOptions({
			input: {
				page,
				pageSize: PAGE_SIZE,
				status: status as never,
			},
		}),
	);

	const refresh = () =>
		queryClient.invalidateQueries({
			queryKey: orpc.ahc.outboundQueue.list.key(),
		});

	const add = useMutation(orpc.ahc.outboundQueue.add.mutationOptions());
	const pause = useMutation(orpc.ahc.outboundQueue.pause.mutationOptions());
	const unpause = useMutation(
		orpc.ahc.outboundQueue.unpause.mutationOptions(),
	);
	const remove = useMutation(orpc.ahc.outboundQueue.remove.mutationOptions());

	const onAdd = async () => {
		const id = employeeId.trim();
		if (!id) {
			toast.error("Enter an employee ID");
			return;
		}
		try {
			await add.mutateAsync({ employeeId: id, force });
			toast.success(`Added ${id} to the outbound queue`);
			setEmployeeId("");
			refresh();
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not add");
		}
	};

	const act = async (label: string, fn: () => Promise<unknown>) => {
		try {
			await fn();
			toast.success(label);
			refresh();
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Action failed");
		}
	};

	return (
		<div className="space-y-6">
			{/* <div>
				<h1 className="font-semibold text-2xl">Outbound Queue</h1>
				<p className="text-foreground/60 text-sm">
					Calls run 10:00–20:00 IST. Pause, resume, or remove items
					anytime.
				</p>
			</div> */}

			{/* <Card>
				<CardHeader>
					<CardTitle>Add employee manually</CardTitle>
				</CardHeader>
				<CardContent className="flex flex-wrap items-end gap-3">
					<div className="min-w-56 flex-1 space-y-1">
						<label className="text-foreground/60 text-xs">
							Employee ID
						</label>
						<Input
							placeholder="e.g. 20102792"
							value={employeeId}
							onChange={(e) => setEmployeeId(e.target.value)}
						/>
					</div>
					<label className="flex items-center gap-2 text-sm">
						<input
							type="checkbox"
							checked={force}
							onChange={(e) => setForce(e.target.checked)}
						/>
						Force (skip eligibility)
					</label>
					<Button
						disabled={add.isPending}
						onClick={onAdd}
					>
						Add to queue
					</Button>
				</CardContent>
			</Card> */}

			<div className="flex flex-wrap gap-2 justify-end">
				<Select
					value={status}
					onValueChange={(v) => {
						setStatus(v);
						setPage(1);
					}}
				>
					<SelectTrigger className="w-48">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="ACTIVE">Active</SelectItem>
						<SelectItem value="PENDING">Pending</SelectItem>
						<SelectItem value="PAUSED">Paused</SelectItem>
						<SelectItem value="DIALING">Dialing</SelectItem>
						<SelectItem value="COMPLETED">Completed</SelectItem>
						<SelectItem value="FAILED">Failed</SelectItem>
						<SelectItem value="CANCELLED">Cancelled</SelectItem>
						<SelectItem value="ALL">All</SelectItem>
					</SelectContent>
				</Select>
			</div>

			{isLoading ? (
				<p className="text-sm text-muted-foreground">Loading queue…</p>
			) : (
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Employee</TableHead>
							<TableHead>Phone</TableHead>
							<TableHead>Status</TableHead>
							<TableHead>Source</TableHead>
							<TableHead>Scheduled</TableHead>
							<TableHead>Reason</TableHead>
							<TableHead className="text-right">
								Actions
							</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{data?.rows.map((row) => (
							<TableRow key={row.id}>
								<TableCell>
									<div className="font-medium">
										{row.employee.fullName}
									</div>
									<div className="text-foreground/60 text-xs">
										{row.employee.employeeId} ·{" "}
										{row.employee.ic}
									</div>
								</TableCell>
								<TableCell className="font-mono text-xs">
									{row.phoneE164}
								</TableCell>
								<TableCell>
									<StatusBadge status={row.status} />
								</TableCell>
								<TableCell>{row.source}</TableCell>
								<TableCell className="text-xs">
									{row.scheduledFor
										? new Date(
												row.scheduledFor,
											).toLocaleString("en-IN", {
												timeZone: "Asia/Kolkata",
											})
										: "—"}
								</TableCell>
								<TableCell className="max-w-40 truncate text-xs">
									{row.lastError ?? row.eligibilityReason}
								</TableCell>
								<TableCell className="space-x-2 text-right">
									{(row.status === "PENDING" ||
										row.status === "DIALING") && (
										<Button
											size="sm"
											variant="outline"
											disabled={pause.isPending}
											onClick={() =>
												act("Paused", () =>
													pause.mutateAsync({
														id: row.id,
													}),
												)
											}
										>
											Pause
										</Button>
									)}
									{row.status === "PAUSED" && (
										<Button
											size="sm"
											variant="outline"
											disabled={unpause.isPending}
											onClick={() =>
												act("Resumed", () =>
													unpause.mutateAsync({
														id: row.id,
													}),
												)
											}
										>
											Unpause
										</Button>
									)}
									{!["COMPLETED", "CANCELLED"].includes(
										row.status,
									) && (
										<Button
											size="sm"
											variant="destructive"
											disabled={remove.isPending}
											onClick={() =>
												act("Removed", () =>
													remove.mutateAsync({
														id: row.id,
													}),
												)
											}
										>
											Remove
										</Button>
									)}
								</TableCell>
							</TableRow>
						))}
						{data?.rows.length === 0 && (
							<TableRow>
								<TableCell
									colSpan={7}
									className="text-center text-muted-foreground text-sm"
								>
									No queue items.
								</TableCell>
							</TableRow>
						)}
					</TableBody>
				</Table>
			)}

			{data && (
				<Pagination
					totalItems={data.total}
					itemsPerPage={PAGE_SIZE}
					currentPage={page}
					onChangeCurrentPage={setPage}
				/>
			)}
		</div>
	);
}
