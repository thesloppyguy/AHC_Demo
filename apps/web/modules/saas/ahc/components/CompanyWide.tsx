"use client";

import { Input } from "@repo/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@repo/ui/select";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@repo/ui/sheet";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@repo/ui/table";
import { Button } from "@repo/ui/button";
import { Pagination } from "@saas/shared/components/Pagination";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { StatusBadge } from "./ahc-ui";
import { HistoryTable } from "./HistoryTable";

const PAGE_SIZE = 10;
const ALL = "ALL";

function PersonSheet({
	employeeId,
	onClose,
}: {
	employeeId: string | null;
	onClose: () => void;
}) {
	const queryClient = useQueryClient();
	const { data: p } = useQuery({
		...orpc.ahc.admin.person.queryOptions({
			input: { employeeId: employeeId ?? "" },
		}),
		enabled: Boolean(employeeId),
	});
	const addToQueue = useMutation(
		orpc.ahc.outboundQueue.add.mutationOptions(),
	);

	return (
		<Sheet open={Boolean(employeeId)} onOpenChange={(o) => !o && onClose()}>
			<SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
				<SheetHeader>
					<SheetTitle>{p?.fullName ?? "Employee"}</SheetTitle>
					<SheetDescription>
						{p
							? `${p.employeeId} · ${p.icDescription} (${p.ic})`
							: "Loading..."}
					</SheetDescription>
				</SheetHeader>
				{p && (
					<div className="space-y-5 p-4 text-sm">
						<div className="flex gap-2">
							<Button
								size="sm"
								disabled={addToQueue.isPending}
								onClick={async () => {
									try {
										await addToQueue.mutateAsync({
											employeeId: p.employeeId,
										});
										toast.success(
											"Added to outbound queue",
										);
										queryClient.invalidateQueries();
									} catch (e) {
										toast.error(
											e instanceof Error
												? e.message
												: "Could not add to queue",
										);
									}
								}}
							>
								Add to outbound queue
							</Button>
						</div>
						<div className="grid grid-cols-2 gap-x-6 gap-y-1">
							<span className="text-foreground/60">Email</span>
							<span>{p.email ?? "-"}</span>
							<span className="text-foreground/60">Phone</span>
							<span>{p.phoneNumber || "-"}</span>
							<span className="text-foreground/60">
								Age / gender
							</span>
							<span>
								{p.age} / {p.gender}
							</span>
							<span className="text-foreground/60">SBG</span>
							<span>
								{p.sbgDescription || p.sbg} ({p.sbg})
							</span>
							<span className="text-foreground/60">
								Business unit
							</span>
							<span>
								{p.businessUnitDescription} ({p.businessUnit})
							</span>
							<span className="text-foreground/60">
								Base location
							</span>
							<span>
								{p.baseLocationDescription} ({p.baseLocation})
							</span>
							<span className="text-foreground/60">Grade</span>
							<span>
								{p.grade} · {p.payGrade}
							</span>
							<span className="text-foreground/60">
								HR manager
							</span>
							<span>{p.hrmanagerName ?? "-"}</span>
							<span className="text-foreground/60">Hired</span>
							<span>{p.hireDate ?? "-"}</span>
							<span className="text-foreground/60">
								Last check-up
							</span>
							<span>{p.lastCheckupDate ?? "None"}</span>
						</div>

						<div>
							<div className="mb-2 font-medium">
								Previous check-ups
							</div>
							<HistoryTable rows={p.history} />
						</div>
					</div>
				)}
			</SheetContent>
		</Sheet>
	);
}

export function CompanyWide() {
	const [page, setPage] = useState(1);
	const [search, setSearch] = useState("");
	const [ic, setIc] = useState(ALL);
	const [businessUnit, setBusinessUnit] = useState(ALL);
	const [ahcStatus, setAhcStatus] = useState(ALL);
	const [selected, setSelected] = useState<string | null>(null);

	const { data } = useQuery(
		orpc.ahc.admin.people.queryOptions({
			input: {
				page,
				pageSize: PAGE_SIZE,
				search: search || undefined,
				ic: ic === ALL ? undefined : ic,
				businessUnit:
					businessUnit === ALL ? undefined : businessUnit,
				ahcStatus:
					ahcStatus === ALL
						? undefined
						: (ahcStatus as
								| "PENDING"
								| "SCHEDULED"
								| "COMPLETED"
								| "NOT_ELIGIBLE"),
			},
		}),
	);

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap gap-2">
				<Input
					className="min-w-56 flex-1"
					placeholder="Search name, ID, IC, location, BU"
					value={search}
					onChange={(e) => {
						setSearch(e.target.value);
						setPage(1);
					}}
				/>
				<Select
					value={ic}
					onValueChange={(v) => {
						setIc(v);
						setPage(1);
					}}
				>
					<SelectTrigger className="w-44">
						<SelectValue placeholder="IC" />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={ALL}>All ICs</SelectItem>
						{data?.filters.ics.map((opt) => (
							<SelectItem key={opt.value} value={opt.value}>
								{opt.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Select
					value={businessUnit}
					onValueChange={(v) => {
						setBusinessUnit(v);
						setPage(1);
					}}
				>
					<SelectTrigger className="w-52">
						<SelectValue placeholder="Business unit" />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={ALL}>All BUs</SelectItem>
						{data?.filters.businessUnits.map((opt) => (
							<SelectItem key={opt.value} value={opt.value}>
								{opt.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Select
					value={ahcStatus}
					onValueChange={(v) => {
						setAhcStatus(v);
						setPage(1);
					}}
				>
					<SelectTrigger className="w-44">
						<SelectValue placeholder="AHC status" />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={ALL}>All statuses</SelectItem>
						<SelectItem value="PENDING">Pending</SelectItem>
						<SelectItem value="SCHEDULED">Scheduled</SelectItem>
						<SelectItem value="COMPLETED">Completed</SelectItem>
						<SelectItem value="NOT_ELIGIBLE">Not eligible</SelectItem>
					</SelectContent>
				</Select>
			</div>

			<Table>
				<TableHeader>
					<TableRow>
						<TableHead>Employee</TableHead>
						<TableHead>IC</TableHead>
						<TableHead>Business unit</TableHead>
						<TableHead>Location</TableHead>
						<TableHead>HR manager</TableHead>
						<TableHead>AHC status</TableHead>
						<TableHead>Last check-up</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{data?.rows.map((r) => (
						<TableRow
							key={r.employeeId}
							className="cursor-pointer"
							onClick={() => setSelected(r.employeeId)}
						>
							<TableCell>
								<div className="font-medium">{r.fullName}</div>
								<div className="text-foreground/60 text-xs">
									{r.employeeId}
								</div>
							</TableCell>
							<TableCell>
								<div>{r.icDescription}</div>
								<div className="text-foreground/60 text-xs">
									{r.ic}
								</div>
							</TableCell>
							<TableCell>{r.businessUnitDescription}</TableCell>
							<TableCell>{r.baseLocationDescription}</TableCell>
							<TableCell>{r.hrmanagerName ?? "-"}</TableCell>
							<TableCell>
								<StatusBadge status={r.ahcStatus} />
							</TableCell>
							<TableCell>{r.lastCheckupDate ?? "-"}</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>

			{data && (
				<Pagination
					totalItems={data.total}
					itemsPerPage={PAGE_SIZE}
					currentPage={page}
					onChangeCurrentPage={setPage}
				/>
			)}

			<PersonSheet
				employeeId={selected}
				onClose={() => setSelected(null)}
			/>
		</div>
	);
}
