"use client";

import type { PersonView } from "@repo/api";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarIcon, ChevronDownIcon, TentIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
	eligibilityLabel,
	money,
	NetworkBadge,
	ReimbursementBadge,
	StatusBadge,
} from "./ahc-ui";
import { ScheduleDialog } from "./ScheduleDialog";

type Subject = "EMPLOYEE" | "SPOUSE";
type Appointment = NonNullable<PersonView["activeAppointment"]>;

type Row = {
	subject: Subject;
	title: string;
	status: string;
	appointment: Appointment | null;
	/** Employee only: an area camp request counts as a booking. */
	campRequest: PersonView["campRequest"];
	canSchedule: boolean;
	/** Shown when there is nothing to book. */
	note: string | null;
	completedAppointment: PersonView["appointments"][number] | null;
};

function buildRows(me: PersonView): Row[] {
	const selfCompleted = me.status === "COMPLETED";
	const rows: Row[] = [
		{
			subject: "EMPLOYEE",
			title: `${me.fullName} (you)`,
			status: me.status,
			appointment: me.activeAppointment,
			campRequest: me.campRequest,
			canSchedule: me.isEligible && !selfCompleted,
			note: selfCompleted
				? "Your check-up for this cycle is complete."
				: me.status === "DUE_NEXT_YEAR"
					? `You are covered for now. Your next check-up is due on ${me.nextDueOn}.`
					: me.isEligible
						? null
						: `Not eligible this cycle (${eligibilityLabel(me.eligibilityRule)}).`,
			completedAppointment: selfCompleted
				? (me.appointments.find((a) => a.status === "COMPLETED") ??
					null)
				: null,
		},
	];
	if (me.spouse) {
		const appt = me.spouseAppointment;
		rows.push({
			subject: "SPOUSE",
			title: `${me.spouse.name} (spouse)`,
			status: appt
				? "SCHEDULED"
				: me.spouse.eligible
					? "PENDING"
					: "NOT_ELIGIBLE",
			appointment: appt,
			campRequest: null,
			canSchedule: me.spouse.eligible,
			note: me.spouse.eligible ? null : "Not eligible this cycle.",
			completedAppointment: null,
		});
	}
	return rows;
}

/**
 * Everyone covered by this employee's check-up, one row each: the booking if
 * there is one (with reschedule / cancel), otherwise a schedule button.
 */
export function CurrentCycleCard({ me }: { me: PersonView }) {
	const queryClient = useQueryClient();
	const [scheduling, setScheduling] = useState<Subject | null>(null);
	const cancel = useMutation(orpc.ahc.me.cancel.mutationOptions());

	const cancelFor = async (subject: Subject) => {
		try {
			await cancel.mutateAsync({ subject });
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

	return (
		<Card>
			<CardHeader>
				<CardTitle>Current Booking</CardTitle>
			</CardHeader>
			<CardContent className="space-y-3 text-sm">
				{buildRows(me).map((row) => {
					const booked = Boolean(row.appointment || row.campRequest);
					return (
						<div
							key={row.subject}
							className="space-y-3 rounded-xl border p-3"
						>
							<div className="flex items-center justify-between gap-2">
								<span className="font-medium">{row.title}</span>
								<StatusBadge status={row.status} />
							</div>

							{row.appointment ? (
								<div className="flex items-start gap-3">
									<CalendarIcon className="mt-0.5 size-4 text-primary" />
									<div>
										<div className="font-medium">
											{row.appointment.date} ·{" "}
											{row.appointment.slotStart}
										</div>
										<div className="text-foreground/70">
											{row.appointment.provider}
										</div>
										<div className="mt-1">
											<NetworkBadge
												network={
													row.appointment
														.providerNetwork
												}
												showMode
											/>
										</div>
										<div className="text-foreground/60 text-xs">
											{row.appointment.deliveryMode.replace(
												/_/g,
												" ",
											)}
										</div>
									</div>
								</div>
							) : row.campRequest ? (
								<div className="flex items-start gap-3">
									<TentIcon className="mt-0.5 size-4 text-primary" />
									<div>
										Camp requested in{" "}
										<b>{row.campRequest.locality}</b>.{" "}
										{row.campRequest.enough
											? "Enough requests: the camp is being proposed."
											: `${row.campRequest.count} of ${row.campRequest.threshold} needed so far.`}
									</div>
								</div>
							) : row.note ? (
								<p className="text-foreground/70">{row.note}</p>
							) : (
								<p className="text-foreground/70">
									No check-up booked yet.
								</p>
							)}

							{row.completedAppointment && (
								<div className="flex items-center gap-2">
									{row.completedAppointment.paymentMode ===
									"CASHLESS"
										? "Payment:"
										: "Reimbursement:"}
									<ReimbursementBadge
										status={
											row.completedAppointment
												.reimbursementStatus
										}
										paymentMode={
											row.completedAppointment.paymentMode
										}
									/>
									{row.completedAppointment.paymentMode ===
										"REIMBURSEMENT" && (
										<span className="text-foreground/60">
											{money(
												row.completedAppointment
													.reimbursementAmount,
											)}
										</span>
									)}
								</div>
							)}

							{row.canSchedule &&
								(booked ? (
									<DropdownMenu>
										<DropdownMenuTrigger asChild>
											<Button
												size="sm"
												variant="outline"
												disabled={cancel.isPending}
											>
												Manage booking
												<ChevronDownIcon className="size-4" />
											</Button>
										</DropdownMenuTrigger>
										<DropdownMenuContent align="start">
											<DropdownMenuItem
												onSelect={() =>
													setScheduling(row.subject)
												}
											>
												Reschedule
											</DropdownMenuItem>
											<DropdownMenuItem
												className="text-destructive focus:text-destructive"
												onSelect={() =>
													cancelFor(row.subject)
												}
											>
												Cancel
											</DropdownMenuItem>
										</DropdownMenuContent>
									</DropdownMenu>
								) : (
									<Button
										size="sm"
										onClick={() =>
											setScheduling(row.subject)
										}
									>
										Schedule
									</Button>
								))}
						</div>
					);
				})}
			</CardContent>
			<ScheduleDialog
				open={scheduling !== null}
				onOpenChange={(o) => {
					if (!o) {
						setScheduling(null);
					}
				}}
				mode="me"
				subject={scheduling ?? "EMPLOYEE"}
				defaultAddress={me.address}
			/>
		</Card>
	);
}
