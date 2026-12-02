"use client";

import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Label } from "@repo/ui/label";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@repo/ui/sheet";
import { Skeleton } from "@repo/ui/skeleton";
import { Textarea } from "@repo/ui/textarea";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
	ConsentBadge,
	money,
	NetworkBadge,
	packageLabel,
	ReimbursementBadge,
} from "./ahc-ui";
import { ClaimFiles, ClaimTimeline } from "./ClaimParts";

type Decision = "APPROVE" | "REJECT" | "REQUEST_INFO" | "COMMENT";

const DONE: Record<Decision, string> = {
	APPROVE: "Claim approved",
	REJECT: "Claim rejected. The employee can see your reason.",
	REQUEST_INFO: "Sent to the employee. They will see it on My Health.",
	COMMENT: "Comment added",
};

function Row({
	label,
	children,
}: {
	label: string;
	children: React.ReactNode;
}) {
	return (
		<div className="flex items-center justify-between gap-4 py-1.5 text-sm">
			<span className="text-muted-foreground">{label}</span>
			<span className="text-right font-medium">{children}</span>
		</div>
	);
}

function Section({
	title,
	children,
}: {
	title: string;
	children: React.ReactNode;
}) {
	return (
		<section className="space-y-2">
			<h3 className="font-semibold text-sm">{title}</h3>
			{children}
		</section>
	);
}

/** Reviewer's side drawer: preview the bill and report, read the history, then decide or ask the employee for more. */
export function ReimbursementReviewDrawer({
	claimId,
	onClose,
}: {
	claimId: string | null;
	onClose: () => void;
}) {
	const queryClient = useQueryClient();
	const [message, setMessage] = useState("");
	const claim = useQuery({
		...orpc.ahc.approvals.reimbursements.get.queryOptions({
			input: { id: claimId ?? "" },
		}),
		enabled: Boolean(claimId),
	});
	const decide = useMutation(
		orpc.ahc.approvals.reimbursements.decide.mutationOptions(),
	);
	const c = claim.data;
	const bill = c?.bills[0];
	const finished = c
		? !["SUBMITTED", "ACTION_REQUIRED"].includes(c.reimbursementStatus)
		: false;
	const hasText = message.trim().length > 0;

	const act = async (decision: Decision) => {
		if (!c) {
			return;
		}
		try {
			await decide.mutateAsync({ id: c.id, decision, message });
			toast.success(DONE[decision]);
			setMessage("");
			queryClient.invalidateQueries();
			if (decision === "APPROVE" || decision === "REJECT") {
				onClose();
			}
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not save");
		}
	};

	return (
		<Sheet open={Boolean(claimId)} onOpenChange={(o) => !o && onClose()}>
			<SheetContent className="w-full overflow-y-auto sm:max-w-xl">
				<SheetHeader>
					<SheetTitle>Review reimbursement</SheetTitle>
					<SheetDescription>
						{c
							? `${c.employee.fullName} · ${c.performedOn}`
							: "Loading the claim."}
					</SheetDescription>
				</SheetHeader>

				{claim.isPending ? (
					<div className="space-y-3 p-4">
						<Skeleton className="h-24 w-full" />
						<Skeleton className="h-48 w-full" />
					</div>
				) : claim.isError || !c ? (
					<p className="p-4 text-destructive text-sm">
						Could not load this claim.
					</p>
				) : (
					<div className="space-y-6 p-4">
						<Section title="Claim">
							<div className="divide-y rounded-xl border px-3">
								<Row label="Employee">
									<span className="flex items-center gap-2">
										{c.employee.fullName}
										{c.employee.isStatutory40Plus && (
											<Badge>Statutory 40+</Badge>
										)}
									</span>
								</Row>
								<Row label="For">
									{c.subject === "SPOUSE"
										? "Spouse"
										: "Employee"}
								</Row>
								<Row label="Date">{c.performedOn}</Row>
								<Row label="Provider">
									<span className="flex flex-col items-end gap-1">
										{c.provider}
										<NetworkBadge
											network={c.providerNetwork}
											showMode
										/>
									</span>
								</Row>
								<Row label="Package">
									{packageLabel(c.packageTier)}
								</Row>
								<Row label="Amount claimed">
									{money(c.reimbursementAmount)}
								</Row>
								<Row label="Status">
									<ReimbursementBadge
										status={c.reimbursementStatus}
									/>
								</Row>
								<Row label="HRBP">{c.employee.hrbpName}</Row>
							</div>
						</Section>

						<Section title="Bill">
							<ClaimFiles
								files={c.files.filter((f) => f.kind === "BILL")}
								emptyText="No bill file is attached to this claim."
							/>
							{bill && (
								<div className="space-y-2 rounded-xl border p-3 text-sm">
									<div className="flex items-center justify-between">
										<span className="font-medium">
											What the AI read
										</span>
										<Badge
											variant={
												bill.confidence >= 0.8
													? "secondary"
													: "destructive"
											}
										>
											{bill.confidence >= 0.8
												? `${Math.round(bill.confidence * 100)}% sure`
												: "Needs a careful look"}
										</Badge>
									</div>
									<div className="grid grid-cols-3 gap-3 text-xs">
										<div>
											<div className="text-muted-foreground">
												Provider
											</div>
											<div className="font-medium">
												{bill.provider ?? "-"}
											</div>
										</div>
										<div>
											<div className="text-muted-foreground">
												Bill date
											</div>
											<div className="font-medium">
												{bill.billDate ?? "-"}
											</div>
										</div>
										<div>
											<div className="text-muted-foreground">
												Amount
											</div>
											<div className="font-medium">
												{money(bill.amount)}
											</div>
										</div>
									</div>
								</div>
							)}
						</Section>

						<Section title="Report">
							<div className="flex items-center gap-2 text-sm">
								<ConsentBadge status={c.reportConsentStatus} />
								<span className="text-muted-foreground">
									{c.reportConsentStatus === "GRANTED"
										? "The employee has allowed the report to be opened."
										: "The report opens only with the employee's consent."}
								</span>
							</div>
							<ClaimFiles
								files={c.files.filter(
									(f) => f.kind === "REPORT",
								)}
								emptyText="No report has been shared for this check-up."
							/>
						</Section>

						<Section title="History">
							<ClaimTimeline notes={c.notes} viewer="ADMIN" />
						</Section>

						{finished ? (
							<p className="rounded-xl border bg-muted/40 p-3 text-sm">
								This claim has been decided. You can still add a
								comment.
							</p>
						) : null}

						<Section title="Your response">
							<div className="space-y-3">
								<div className="space-y-1.5">
									<Label htmlFor="review-message">
										Comment or request for the employee
									</Label>
									<Textarea
										id="review-message"
										rows={4}
										value={message}
										onChange={(e) =>
											setMessage(e.target.value)
										}
										placeholder="For example: please attach the payment receipt. The employee sees this on My Health."
									/>
								</div>
								<div className="flex flex-wrap gap-2">
									{!finished && (
										<>
											<Button
												disabled={decide.isPending}
												onClick={() => act("APPROVE")}
											>
												Approve
											</Button>
											<Button
												variant="secondary"
												disabled={
													!hasText || decide.isPending
												}
												onClick={() =>
													act("REQUEST_INFO")
												}
											>
												Ask for more information
											</Button>
											<Button
												variant="outline"
												disabled={
													!hasText || decide.isPending
												}
												onClick={() => act("REJECT")}
											>
												Reject
											</Button>
										</>
									)}
									<Button
										variant="ghost"
										disabled={!hasText || decide.isPending}
										onClick={() => act("COMMENT")}
									>
										Add comment only
									</Button>
								</div>
								<p className="text-muted-foreground text-xs">
									Reject and Ask for more information need a
									message. Approve works with or without one.
								</p>
							</div>
						</Section>
					</div>
				)}
			</SheetContent>
		</Sheet>
	);
}
