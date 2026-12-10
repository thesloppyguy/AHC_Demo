"use client";

import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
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
import { useConfirmationAlert } from "@saas/shared/components/ConfirmationAlertProvider";
import { Pagination } from "@saas/shared/components/Pagination";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

const PAGE_SIZE = 10;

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
	const { confirm } = useConfirmationAlert();
	const [page, setPage] = useState(1);
	const [status, setStatus] = useState("ACTIVE");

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

	const pauseItem = useMutation(
		orpc.ahc.outboundQueue.pause.mutationOptions(),
	);
	const unpauseItem = useMutation(
		orpc.ahc.outboundQueue.unpause.mutationOptions(),
	);
	const remove = useMutation(orpc.ahc.outboundQueue.remove.mutationOptions());
	const pauseConsumption = useMutation(
		orpc.ahc.outboundQueue.pauseConsumption.mutationOptions(),
	);
	const unpauseConsumption = useMutation(
		orpc.ahc.outboundQueue.unpauseConsumption.mutationOptions(),
	);
	const dequeueAll = useMutation(
		orpc.ahc.outboundQueue.dequeueAll.mutationOptions(),
	);
	const enqueueCampaign = useMutation(
		orpc.ahc.outboundQueue.enqueueCampaign.mutationOptions(),
	);

	const consumptionPaused = data?.consumptionPaused ?? false;
	const queueBusy =
		pauseConsumption.isPending ||
		unpauseConsumption.isPending ||
		dequeueAll.isPending ||
		enqueueCampaign.isPending;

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
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex flex-wrap items-center gap-2">
					{consumptionPaused ? (
						<Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300">
							Consumption paused
						</Badge>
					) : (
						<Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
							Consumption active
						</Badge>
					)}
					<span className="text-foreground/60 text-xs">
						Pause stops dialing; items stay in the queue.
					</span>
				</div>

				<div className="flex flex-wrap gap-2">
					{consumptionPaused ? (
						<Button
							variant="outline"
							disabled={queueBusy}
							onClick={() =>
								act("Queue consumption resumed", () =>
									unpauseConsumption.mutateAsync({}),
								)
							}
						>
							Unpause
						</Button>
					) : (
						<Button
							variant="outline"
							disabled={queueBusy}
							onClick={() =>
								act("Queue consumption paused", () =>
									pauseConsumption.mutateAsync({}),
								)
							}
						>
							Pause
						</Button>
					)}
					<Button
						disabled={queueBusy}
						onClick={() =>
							void act(
								"Queued eligible employees for outbound calls",
								() => enqueueCampaign.mutateAsync({}),
							)
						}
					>
						Queue
					</Button>
					<Button
						variant="destructive"
						disabled={queueBusy}
						onClick={() =>
							confirm({
								title: "Dequeue all active items?",
								message: "Pending dials will be cancelled.",
								confirmLabel: "Dequeue all",
								destructive: true,
								onConfirm: () =>
									act("Dequeued all active items", () =>
										dequeueAll.mutateAsync({}),
									),
							})
						}
					>
						Dequeue all
					</Button>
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
											disabled={pauseItem.isPending}
											onClick={() =>
												act("Paused", () =>
													pauseItem.mutateAsync({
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
											disabled={unpauseItem.isPending}
											onClick={() =>
												act("Resumed", () =>
													unpauseItem.mutateAsync({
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
