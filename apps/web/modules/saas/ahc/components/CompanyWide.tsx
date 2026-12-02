"use client";

import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Card, CardContent } from "@repo/ui/card";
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
import { Pagination } from "@saas/shared/components/Pagination";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TentIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { packageLabel, ReimbursementBadge, StatusBadge } from "./ahc-ui";
import { HistoryTable } from "./HistoryTable";
import { ScheduleDialog } from "./ScheduleDialog";

const PAGE_SIZE = 10;

type Subject = "EMPLOYEE" | "SPOUSE";

function CampSuggestions() {
	const { data } = useQuery(orpc.ahc.admin.camps.queryOptions());
	const suggested = (data ?? []).filter((d) => d.status === "SUGGEST_CAMP");
	if (suggested.length === 0) return null;
	return (
		<div className="space-y-3">
			{suggested.map((d) => (
				<Card
					key={`${d.city}-${d.locality}`}
					className="border-primary/40 bg-primary/5"
				>
					<CardContent className="flex items-start gap-3 p-4 text-sm">
						<TentIcon className="mt-0.5 size-5 shrink-0 text-primary" />
						<div>
							<div className="font-semibold">
								Suggested: set up a camp in {d.locality},{" "}
								{d.city}
							</div>
							<p className="text-foreground/80">{d.rationale}</p>
						</div>
					</CardContent>
				</Card>
			))}
		</div>
	);
}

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
	const [scheduling, setScheduling] = useState<Subject | null>(null);
	const cancel = useMutation(orpc.ahc.admin.cancel.mutationOptions());

	const cancelFor = async (subject: Subject) => {
		if (!p) return;
		try {
			await cancel.mutateAsync({ employeeId: p.employeeId, subject });
			toast.success(
				subject === "SPOUSE"
					? "Spouse check-up cancelled"
					: "Check-up cancelled",
			);
			queryClient.invalidateQueries();
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not cancel");
		}
	};

	// One row per person covered: the employee and, if on record, the spouse.
	const cycleRows = p
		? [
				{
					subject: "EMPLOYEE" as const,
					title: `${p.fullName} (employee)`,
					status: p.status,
					appointment: p.activeAppointment,
					canSchedule: p.isEligible && p.status !== "COMPLETED",
					note:
						p.status === "COMPLETED"
							? "Check-up complete for this cycle."
							: p.isEligible
								? null
								: "Not eligible this cycle.",
				},
				...(p.spouse
					? [
							{
								subject: "SPOUSE" as const,
								title: `${p.spouse.name} (spouse)`,
								status: p.spouseAppointment
									? "SCHEDULED"
									: p.spouse.eligible
										? "PENDING"
										: "NOT_ELIGIBLE",
								appointment: p.spouseAppointment,
								canSchedule: p.spouse.eligible,
								note: p.spouse.eligible
									? null
									: "Not eligible this cycle.",
							},
						]
					: []),
			]
		: [];

	return (
		<Sheet open={Boolean(employeeId)} onOpenChange={(o) => !o && onClose()}>
			<SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
				<SheetHeader>
					<SheetTitle>{p?.fullName ?? "Employee"}</SheetTitle>
					<SheetDescription>
						{p
							? `${p.employeeId} · ${p.department} · ${p.ic}`
							: "Loading..."}
					</SheetDescription>
				</SheetHeader>
				{p && (
					<div className="space-y-5 p-4 text-sm">
						<div className="flex flex-wrap items-center gap-2">
							<StatusBadge status={p.status} />
							{p.isStatutory40Plus && (
								<Badge>Statutory 40+</Badge>
							)}
							{p.campRequest && (
								<Badge>
									Camp requested · {p.campRequest.count}/
									{p.campRequest.threshold} in{" "}
									{p.campRequest.locality}
								</Badge>
							)}
						</div>

						<div className="grid grid-cols-2 gap-x-6 gap-y-1">
							<span className="text-foreground/60">Email</span>
							<span>{p.email}</span>
							<span className="text-foreground/60">Address</span>
							<span>{p.address ?? p.city}</span>
							<span className="text-foreground/60">
								Age / gender
							</span>
							<span>
								{p.age} / {p.gender}
							</span>
							<span className="text-foreground/60">HRBP</span>
							<span>{p.hrbpName}</span>
							<span className="text-foreground/60">Hired</span>
							<span>{p.hireDate}</span>
							<span className="text-foreground/60">
								Last check-up
							</span>
							<span>{p.lastCheckupDate ?? "None"}</span>
							<span className="text-foreground/60">
								Eligibility
							</span>
							<span>{p.eligibilityRule.replace(/_/g, " ")}</span>
							<span className="text-foreground/60">Package</span>
							<span>{packageLabel(p.packageTier)}</span>
							{p.spouse && (
								<>
									<span className="text-foreground/60">
										Spouse
									</span>
									<span>
										{p.spouse.name}, {p.spouse.age} (
										{p.spouse.eligible
											? "eligible"
											: "not eligible"}
										)
									</span>
								</>
							)}
							{p.nextDueOn && (
								<>
									<span className="text-foreground/60">
										Next due
									</span>
									<span>{p.nextDueOn}</span>
								</>
							)}
						</div>

						<div className="rounded-xl border p-3">
							<div className="mb-3 font-medium">
								Current cycle
							</div>
							<div className="space-y-3">
								{cycleRows.map((row) => {
									const booked = Boolean(row.appointment);
									return (
										<div
											key={row.subject}
											className="space-y-2 rounded-lg border p-3"
										>
											<div className="flex items-center justify-between gap-2">
												<span className="font-medium">
													{row.title}
												</span>
												<StatusBadge
													status={row.status}
												/>
											</div>
											{row.appointment ? (
												<p>
													{row.appointment.date} ·{" "}
													{row.appointment.slotStart}{" "}
													· {row.appointment.provider}{" "}
													(
													{row.appointment.deliveryMode.replace(
														/_/g,
														" ",
													)}
													)
												</p>
											) : (
												<p className="text-foreground/70">
													{row.note ??
														"No active appointment."}
												</p>
											)}
											{row.canSchedule && (
												<div className="flex gap-2">
													<Button
														size="sm"
														onClick={() =>
															setScheduling(
																row.subject,
															)
														}
													>
														{booked
															? "Reschedule"
															: "Schedule check-up"}
													</Button>
													{booked && (
														<Button
															size="sm"
															variant="outline"
															disabled={
																cancel.isPending
															}
															onClick={() =>
																cancelFor(
																	row.subject,
																)
															}
														>
															Cancel
														</Button>
													)}
												</div>
											)}
										</div>
									);
								})}
							</div>
						</div>

						<div>
							<div className="mb-2 font-medium">
								Previous check-ups
							</div>
							<HistoryTable rows={p.history} />
						</div>

						<ScheduleDialog
							open={scheduling !== null}
							onOpenChange={(o) => {
								if (!o) setScheduling(null);
							}}
							mode="admin"
							employeeId={p.employeeId}
							subject={scheduling ?? "EMPLOYEE"}
							defaultAddress={p.address}
						/>
					</div>
				)}
			</SheetContent>
		</Sheet>
	);
}

export function CompanyWide() {
	const [page, setPage] = useState(1);
	const [search, setSearch] = useState("");
	const [status, setStatus] = useState("ALL");
	const [selected, setSelected] = useState<string | null>(null);

	const { data } = useQuery(
		orpc.ahc.admin.people.queryOptions({
			input: {
				page,
				pageSize: PAGE_SIZE,
				search: search || undefined,
				status: status as never,
			},
		}),
	);

	return (
		<div className="space-y-4">
			{/* <CampSuggestions /> */}

			<div className="flex flex-wrap gap-2">
				<Input
					className="flex-1"
					placeholder="Search name, ID, city, IC"
					value={search}
					onChange={(e) => {
						setSearch(e.target.value);
						setPage(1);
					}}
				/>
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
						<SelectItem value="ALL">All statuses</SelectItem>
						<SelectItem value="PENDING">Pending</SelectItem>
						<SelectItem value="SCHEDULED">Scheduled</SelectItem>
						<SelectItem value="COMPLETED">Completed</SelectItem>
						<SelectItem value="DUE_NEXT_YEAR">
							Due next year
						</SelectItem>
						<SelectItem value="NOT_ELIGIBLE">
							Not eligible
						</SelectItem>
						<SelectItem value="CAMP_REQUESTED">
							Camp requested
						</SelectItem>
					</SelectContent>
				</Select>
			</div>

			<Table>
				<TableHeader>
					<TableRow>
						<TableHead>Employee</TableHead>
						<TableHead>Location</TableHead>
						<TableHead>Status</TableHead>
						<TableHead>Appointment</TableHead>
						<TableHead>Last check-up</TableHead>
						<TableHead>Reimbursement</TableHead>
						<TableHead>Camp</TableHead>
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
									{r.employeeId} · {r.ic}
								</div>
							</TableCell>
							<TableCell>
								{r.locality}, {r.city}
							</TableCell>
							<TableCell>
								<StatusBadge status={r.status} />
							</TableCell>
							<TableCell>{r.appointmentDate ?? "-"}</TableCell>
							<TableCell>{r.latestCheckupOn ?? "-"}</TableCell>
							<TableCell>
								<ReimbursementBadge
									status={r.latestReimbursement}
								/>
							</TableCell>
							<TableCell>
								{r.camp ? (
									r.camp.enough ? (
										<Badge>
											Camp likely · {r.camp.count}/
											{r.camp.threshold}
										</Badge>
									) : (
										<Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300">
											Not enough yet · {r.camp.count}/
											{r.camp.threshold} in{" "}
											{r.camp.locality}
										</Badge>
									)
								) : (
									"-"
								)}
							</TableCell>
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
