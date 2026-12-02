"use client";

import type { PersonView } from "@repo/api";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarIcon, TentIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { money, ReimbursementBadge, StatusBadge } from "./ahc-ui";
import { ScheduleDialog } from "./ScheduleDialog";

/** Current-cycle status with schedule / reschedule / cancel for the signed-in user. */
export function CurrentCycleCard({ me }: { me: PersonView }) {
	const queryClient = useQueryClient();
	const [open, setOpen] = useState(false);
	const cancel = useMutation(orpc.ahc.me.cancel.mutationOptions());
	const appt = me.activeAppointment;
	const canSchedule = me.isEligible && me.status !== "COMPLETED";

	return (
		<Card>
			<CardHeader className="flex flex-row items-center justify-between">
				<CardTitle>Current cycle</CardTitle>
				<StatusBadge status={me.status} />
			</CardHeader>
			<CardContent className="space-y-3 text-sm">
				{appt ? (
					<div className="flex items-start gap-3 rounded-xl border p-3">
						<CalendarIcon className="mt-0.5 size-4 text-primary" />
						<div>
							<div className="font-medium">
								{appt.date} · {appt.slotStart}
							</div>
							<div className="text-foreground/70">
								{appt.provider}
							</div>
							<div className="text-foreground/60 text-xs">
								{appt.deliveryMode.replace(/_/g, " ")}
							</div>
						</div>
					</div>
				) : me.campRequest ? (
					<div className="flex items-start gap-3 rounded-xl border p-3">
						<TentIcon className="mt-0.5 size-4 text-primary" />
						<div>
							Camp requested in <b>{me.campRequest.locality}</b>.{" "}
							{me.campRequest.enough
								? "Enough requests: the camp is being proposed."
								: `${me.campRequest.count} of ${me.campRequest.threshold} needed so far.`}
						</div>
					</div>
				) : me.status === "DUE_NEXT_YEAR" ? (
					<p>
						You are covered for now. Your next check-up is due on{" "}
						<b>{me.nextDueOn}</b>.
					</p>
				) : !me.isEligible ? (
					<p>
						You are not eligible this cycle (
						{me.eligibilityRule.replace(/_/g, " ")}).
					</p>
				) : me.status === "COMPLETED" ? (
					<p>Your check-up for this cycle is complete.</p>
				) : (
					<p>
						No check-up booked yet. Pick a nearby centre or opt for
						a camp.
					</p>
				)}

				{me.status === "COMPLETED" &&
					me.appointments.find((a) => a.status === "COMPLETED") && (
						<div className="flex items-center gap-2">
							Reimbursement:
							<ReimbursementBadge
								status={
									me.appointments.find(
										(a) => a.status === "COMPLETED",
									)?.reimbursementStatus ?? null
								}
							/>
							<span className="text-foreground/60">
								{money(
									me.appointments.find(
										(a) => a.status === "COMPLETED",
									)?.reimbursementAmount,
								)}
							</span>
						</div>
					)}

				{canSchedule && (
					<div className="flex gap-2">
						<Button onClick={() => setOpen(true)}>
							{appt || me.campRequest ? "Reschedule" : "Schedule"}
						</Button>
						{(appt || me.campRequest) && (
							<Button
								variant="outline"
								disabled={cancel.isPending}
								onClick={async () => {
									await cancel.mutateAsync({});
									toast.success("Check-up cancelled");
									queryClient.invalidateQueries();
								}}
							>
								Cancel
							</Button>
						)}
					</div>
				)}
			</CardContent>
			<ScheduleDialog
				open={open}
				onOpenChange={setOpen}
				mode="me"
				defaultAddress={me.address}
			/>
		</Card>
	);
}
