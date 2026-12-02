"use client";

import { Button } from "@repo/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@repo/ui/dialog";
import { Input } from "@repo/ui/input";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MapPinIcon, TentIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { NetworkBadge } from "./ahc-ui";

type Choice =
	| { kind: "slot"; slotId: string; label: string }
	| { kind: "camp" }
	| null;

/**
 * Address -> nearby centres + camp option -> confirm. Used by employees for
 * themselves ("me") and by admins for any employee ("admin").
 */
export function ScheduleDialog({
	open,
	onOpenChange,
	mode,
	employeeId,
	defaultAddress,
	subject = "EMPLOYEE",
	onDone,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	mode: "me" | "admin";
	employeeId?: string;
	defaultAddress?: string | null;
	/** Who the booking is for. Spouses book a centre slot only (no camp option). */
	subject?: "EMPLOYEE" | "SPOUSE";
	onDone?: () => void;
}) {
	const queryClient = useQueryClient();
	const [address, setAddress] = useState(defaultAddress ?? "");
	const [choice, setChoice] = useState<Choice>(null);

	const slotsMutation = useMutation(
		mode === "me"
			? orpc.ahc.me.slots.mutationOptions()
			: orpc.ahc.admin.slots.mutationOptions(),
	);
	const meSchedule = useMutation(orpc.ahc.me.schedule.mutationOptions());
	const adminSchedule = useMutation(
		orpc.ahc.admin.schedule.mutationOptions(),
	);
	const scheduleMutation = mode === "me" ? meSchedule : adminSchedule;
	const campMutation = useMutation(orpc.ahc.me.requestCamp.mutationOptions());

	const options = slotsMutation.data;
	const busy = scheduleMutation.isPending || campMutation.isPending;

	const finish = (message: string) => {
		toast.success(message);
		queryClient.invalidateQueries();
		onOpenChange(false);
		setChoice(null);
		onDone?.();
	};

	const confirm = async () => {
		if (!choice) return;
		try {
			if (choice.kind === "slot") {
				if (mode === "me") {
					await meSchedule.mutateAsync({
						slotId: choice.slotId,
						subject,
					});
				} else {
					await adminSchedule.mutateAsync({
						employeeId: employeeId as string,
						slotId: choice.slotId,
						subject,
					});
				}
				finish(`Check-up booked: ${choice.label}`);
			} else {
				const res = await campMutation.mutateAsync({ address });
				finish(
					res.willProceed
						? `Camp requested. ${res.requested} requests in ${res.locality}: camp will proceed.`
						: `Camp requested. ${res.requested} of ${res.threshold} requests in ${res.locality} so far.`,
				);
			}
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not complete");
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>
						{subject === "SPOUSE"
							? mode === "me"
								? "Schedule your spouse's health check-up"
								: "Schedule spouse's health check-up"
							: "Schedule health check-up"}
					</DialogTitle>
					<DialogDescription>
						{mode === "me"
							? "Tell us where you are. We will suggest nearby centres, or you can opt for an on-site camp."
							: "Enter the employee's current address to find nearby centres."}
					</DialogDescription>
				</DialogHeader>

				<form
					className="flex gap-2"
					onSubmit={(e) => {
						e.preventDefault();
						setChoice(null);
						slotsMutation.mutate({ address });
					}}
				>
					<Input
						value={address}
						onChange={(e) => setAddress(e.target.value)}
						placeholder="Current address, e.g. 12 ITPL Road, Whitefield, Bengaluru"
					/>
					<Button
						type="submit"
						disabled={!address.trim() || slotsMutation.isPending}
					>
						Find
					</Button>
				</form>

				{options && !options.resolved && (
					<p className="text-sm text-destructive">
						{options.message}
					</p>
				)}

				{options?.resolved && (
					<div className="space-y-4">
						<p className="text-foreground/70 text-sm">
							Showing options near <b>{options.locality}</b>,{" "}
							{options.city}.
						</p>
						{options.centers.map((c) => (
							<div
								key={c.centerId}
								className="rounded-xl border p-3"
							>
								<div className="mb-2 flex items-center gap-2 font-medium text-sm">
									<MapPinIcon className="size-4 text-primary" />
									{c.name}
									<span className="font-normal text-foreground/60">
										{c.distanceKm} km away
									</span>
									<NetworkBadge
										network={c.providerNetwork}
										showMode
									/>
								</div>
								{c.slots.length === 0 ? (
									<p className="text-foreground/60 text-xs">
										No open slots.
									</p>
								) : (
									<div className="flex flex-wrap gap-2">
										{c.slots.map((s) => {
											const selected =
												choice?.kind === "slot" &&
												choice.slotId === s.slotId;
											return (
												<Button
													key={s.slotId}
													size="sm"
													variant={
														selected
															? "default"
															: "outline"
													}
													onClick={() =>
														setChoice({
															kind: "slot",
															slotId: s.slotId,
															label: `${c.name}, ${s.date} ${s.start}`,
														})
													}
												>
													{s.date} · {s.start}
												</Button>
											);
										})}
									</div>
								)}
							</div>
						))}

						<div className="rounded-xl border border-dashed p-3 text-foreground/70 text-xs">
							<b>Cashless</b> at HCL Healthcare, MediBuddy and
							Apollo centres: no payment from you. Prefer another
							hospital? <b>Self-arranged</b>: pay there, then
							upload the bill to claim a reimbursement.
						</div>

						{mode === "me" && subject === "EMPLOYEE" && (
							<div
								className={`rounded-xl border p-3 ${choice?.kind === "camp" ? "border-primary bg-primary/5" : ""}`}
							>
								<div className="mb-1 flex items-center gap-2 font-medium text-sm">
									<TentIcon className="size-4 text-primary" />
									On-site camp in {options.locality}
								</div>
								<p className="mb-2 text-foreground/70 text-xs">
									{options.camp.note}
								</p>
								<Button
									size="sm"
									variant={
										choice?.kind === "camp"
											? "default"
											: "outline"
									}
									onClick={() => setChoice({ kind: "camp" })}
								>
									Opt for camp
								</Button>
							</div>
						)}
					</div>
				)}

				<DialogFooter>
					<Button variant="ghost" onClick={() => onOpenChange(false)}>
						Cancel
					</Button>
					<Button disabled={!choice || busy} onClick={confirm}>
						{choice?.kind === "camp"
							? "Request camp"
							: "Confirm booking"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
