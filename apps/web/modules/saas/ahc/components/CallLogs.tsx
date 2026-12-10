"use client";

import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@repo/ui/dialog";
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
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

const PAGE_SIZE = 10;

function StatusBadge({ status }: { status: string }) {
	const tone =
		status === "COMPLETED"
			? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
			: status === "IN_PROGRESS" || status === "STARTED"
				? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
				: status === "FAILED"
					? "bg-red-500/15 text-red-700 dark:text-red-300"
					: "bg-muted text-muted-foreground";
	return <Badge className={tone}>{status}</Badge>;
}

function formatDuration(seconds: number | null | undefined) {
	if (seconds == null) return "—";
	const m = Math.floor(seconds / 60);
	const s = seconds % 60;
	return `${m}:${String(s).padStart(2, "0")}`;
}

function formatWhen(value: string | null | undefined) {
	if (!value) return "—";
	try {
		return new Date(value).toLocaleString();
	} catch {
		return value;
	}
}

export function CallLogs() {
	const [page, setPage] = useState(1);
	const [source, setSource] = useState("ALL");
	const [status, setStatus] = useState("ALL");
	const [search, setSearch] = useState("");
	const [query, setQuery] = useState("");
	const [selectedId, setSelectedId] = useState<string | null>(null);

	const listQuery = useQuery(
		orpc.ahc.callLogs.list.queryOptions({
			input: {
				page,
				pageSize: PAGE_SIZE,
				source: source as never,
				status: status as never,
				search: query || undefined,
			},
		}),
	);

	const detailQuery = useQuery({
		...orpc.ahc.callLogs.get.queryOptions({
			input: { id: selectedId ?? "" },
		}),
		enabled: Boolean(selectedId),
	});

	const rows = listQuery.data?.rows ?? [];
	const total = listQuery.data?.total ?? 0;
	const detail = detailQuery.data;

	const transcriptText = useMemo(() => {
		if (!detail?.transcript?.length) return "";
		return detail.transcript
			.map((t) => `${t.role.toUpperCase()}: ${t.content}`)
			.join("\n\n");
	}, [detail?.transcript]);

	return (
		<div className="space-y-4">
			<div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
				<div>
					<h1 className="font-semibold text-xl tracking-tight">
						Call logs
					</h1>
					<p className="text-foreground/70 text-sm">
						Transcripts and S3 recordings from simulation, outbound,
						and web voice sessions.
					</p>
				</div>
				<form
					className="flex flex-wrap items-center gap-2"
					onSubmit={(e) => {
						e.preventDefault();
						setPage(1);
						setQuery(search.trim());
					}}
				>
					<Input
						className="w-48"
						placeholder="Search employee / phone / room"
						value={search}
						onChange={(e) => setSearch(e.target.value)}
					/>
					<Select
						value={source}
						onValueChange={(v) => {
							setSource(v);
							setPage(1);
						}}
					>
						<SelectTrigger className="w-36">
							<SelectValue placeholder="Source" />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="ALL">All sources</SelectItem>
							<SelectItem value="SIMULATION">Simulation</SelectItem>
							<SelectItem value="OUTBOUND">Outbound</SelectItem>
							<SelectItem value="WEB">Web</SelectItem>
						</SelectContent>
					</Select>
					<Select
						value={status}
						onValueChange={(v) => {
							setStatus(v);
							setPage(1);
						}}
					>
						<SelectTrigger className="w-40">
							<SelectValue placeholder="Status" />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="ALL">All statuses</SelectItem>
							<SelectItem value="STARTED">Started</SelectItem>
							<SelectItem value="IN_PROGRESS">In progress</SelectItem>
							<SelectItem value="COMPLETED">Completed</SelectItem>
							<SelectItem value="FAILED">Failed</SelectItem>
						</SelectContent>
					</Select>
					<Button type="submit" variant="secondary">
						Search
					</Button>
				</form>
			</div>

			<div className="overflow-x-auto rounded-md border">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>When</TableHead>
							<TableHead>Employee</TableHead>
							<TableHead>Source</TableHead>
							<TableHead>Status</TableHead>
							<TableHead>Recording</TableHead>
							<TableHead>Duration</TableHead>
							<TableHead />
						</TableRow>
					</TableHeader>
					<TableBody>
						{listQuery.isLoading ? (
							<TableRow>
								<TableCell colSpan={7} className="text-foreground/60">
									Loading call logs…
								</TableCell>
							</TableRow>
						) : rows.length === 0 ? (
							<TableRow>
								<TableCell colSpan={7} className="text-foreground/60">
									No call logs yet.
								</TableCell>
							</TableRow>
						) : (
							rows.map((row) => (
								<TableRow key={row.id}>
									<TableCell className="whitespace-nowrap text-sm">
										{formatWhen(row.startedAt)}
									</TableCell>
									<TableCell>
										<div className="font-medium text-sm">
											{row.employeeName ?? "—"}
										</div>
										<div className="text-foreground/60 text-xs">
											{row.businessEmployeeId ?? "—"}
											{row.phoneE164 ? ` · ${row.phoneE164}` : ""}
										</div>
									</TableCell>
									<TableCell>
										<Badge variant="outline">{row.source}</Badge>
									</TableCell>
									<TableCell>
										<StatusBadge status={row.status} />
									</TableCell>
									<TableCell className="text-sm">
										{row.recordingStatus}
									</TableCell>
									<TableCell>
										{formatDuration(row.durationSeconds)}
									</TableCell>
									<TableCell className="text-right">
										<Button
											size="sm"
											variant="outline"
											onClick={() => setSelectedId(row.id)}
										>
											Open
										</Button>
									</TableCell>
								</TableRow>
							))
						)}
					</TableBody>
				</Table>
			</div>

			<Pagination
				totalItems={total}
				itemsPerPage={PAGE_SIZE}
				currentPage={page}
				onChangeCurrentPage={setPage}
			/>

			<Dialog
				open={Boolean(selectedId)}
				onOpenChange={(open) => {
					if (!open) setSelectedId(null);
				}}
			>
				<DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
					<DialogHeader>
						<DialogTitle>
							{detail?.employeeName ?? "Call detail"}
						</DialogTitle>
					</DialogHeader>

					{detailQuery.isLoading ? (
						<p className="text-foreground/60 text-sm">Loading…</p>
					) : detail ? (
						<div className="space-y-4">
							<div className="grid gap-2 text-sm sm:grid-cols-2">
								<div>
									<span className="text-foreground/60">Employee ID: </span>
									{detail.businessEmployeeId ?? "—"}
								</div>
								<div>
									<span className="text-foreground/60">Phone: </span>
									{detail.phoneE164 ?? "—"}
								</div>
								<div>
									<span className="text-foreground/60">Source: </span>
									{detail.source}
								</div>
								<div>
									<span className="text-foreground/60">Status: </span>
									{detail.status}
								</div>
								<div>
									<span className="text-foreground/60">Started: </span>
									{formatWhen(detail.startedAt)}
								</div>
								<div>
									<span className="text-foreground/60">Ended: </span>
									{formatWhen(detail.endedAt)}
								</div>
								<div className="sm:col-span-2">
									<span className="text-foreground/60">Room: </span>
									<span className="break-all font-mono text-xs">
										{detail.roomName}
									</span>
								</div>
							</div>

							{detail.recordingUrl ? (
								<div className="space-y-2">
									<h3 className="font-medium text-sm">Recording</h3>
									{/* biome-ignore lint/a11y/useMediaCaption: call recording playback */}
									<video
										controls
										className="w-full rounded-md bg-black"
										src={detail.recordingUrl}
									>
										<a href={detail.recordingUrl}>Download recording</a>
									</video>
									<a
										className="text-primary text-sm underline"
										href={detail.recordingUrl}
										target="_blank"
										rel="noreferrer"
									>
										Open / download
									</a>
								</div>
							) : (
								<p className="text-foreground/60 text-sm">
									Recording status: {detail.recordingStatus}
									{detail.recordingKey
										? " (file stored; signed URL unavailable)"
										: ""}
								</p>
							)}

							<div className="space-y-2">
								<h3 className="font-medium text-sm">Transcript</h3>
								{detail.transcript.length === 0 ? (
									<p className="text-foreground/60 text-sm">
										No transcript turns saved for this call.
									</p>
								) : (
									<pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-md border bg-muted/40 p-3 text-sm">
										{transcriptText}
									</pre>
								)}
							</div>
						</div>
					) : (
						<p className="text-foreground/60 text-sm">
							Could not load this call log.
						</p>
					)}
				</DialogContent>
			</Dialog>
		</div>
	);
}
