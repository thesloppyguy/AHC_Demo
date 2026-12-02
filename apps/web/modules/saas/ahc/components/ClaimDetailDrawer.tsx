"use client";

import { Button } from "@repo/ui/button";
import { FileUpload } from "@repo/ui/file-upload";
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
import { AlertCircleIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
	ConsentBadge,
	money,
	NetworkBadge,
	packageLabel,
	ReimbursementBadge,
} from "./ahc-ui";
import { ClaimFiles, ClaimTimeline, filesToUpload } from "./ClaimParts";

const CONSENT_TEXT: Record<string, string> = {
	GRANTED: "You have allowed this report to be opened.",
	REQUESTED: "A reviewer has asked for your consent to open this report.",
	DENIED: "You have not allowed this report to be opened.",
	NOT_REQUESTED: "No one has asked to open this report.",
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

/** Side drawer for one past check-up: details, documents, the reviewer's comments, and a reply when action is needed. */
export function ClaimDetailDrawer({
	claimId,
	onClose,
}: {
	claimId: string | null;
	onClose: () => void;
}) {
	const queryClient = useQueryClient();
	const [reply, setReply] = useState("");
	const [files, setFiles] = useState<File[]>([]);
	const [sending, setSending] = useState(false);

	const claim = useQuery({
		...orpc.ahc.me.claim.queryOptions({ input: { id: claimId ?? "" } }),
		enabled: Boolean(claimId),
	});
	const send = useMutation(orpc.ahc.me.claimReply.mutationOptions());
	const c = claim.data;
	const needsAction = c?.reimbursementStatus === "ACTION_REQUIRED";
	const latestRequest = c?.notes.findLast((n) => n.kind === "ACTION_REQUEST");

	const submit = async () => {
		if (!c) {
			return;
		}
		setSending(true);
		try {
			await send.mutateAsync({
				id: c.id,
				message: reply,
				files: await filesToUpload(files),
			});
			toast.success("Reply sent. The reviewer will take another look.");
			setReply("");
			setFiles([]);
			queryClient.invalidateQueries();
		} catch (e) {
			toast.error(
				e instanceof Error ? e.message : "Could not send the reply",
			);
		} finally {
			setSending(false);
		}
	};

	return (
		<Sheet open={Boolean(claimId)} onOpenChange={(o) => !o && onClose()}>
			<SheetContent className="w-full overflow-y-auto sm:max-w-lg">
				<SheetHeader>
					<SheetTitle>Check-up details</SheetTitle>
					<SheetDescription>
						{c
							? `${c.performedOn} · ${c.provider}`
							: "Loading the details of this check-up."}
					</SheetDescription>
				</SheetHeader>

				{claim.isPending ? (
					<div className="space-y-3 p-4">
						<Skeleton className="h-24 w-full" />
						<Skeleton className="h-40 w-full" />
					</div>
				) : claim.isError || !c ? (
					<p className="p-4 text-destructive text-sm">
						Could not load this check-up.
					</p>
				) : (
					<div className="space-y-6 p-4">
						{needsAction && (
							<div className="flex gap-3 rounded-xl border border-orange-500/40 bg-orange-500/10 p-3 text-sm">
								<AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-orange-700 dark:text-orange-300" />
								<div className="space-y-1">
									<div className="font-medium">
										We need something from you
									</div>
									<p className="whitespace-pre-wrap break-words">
										{latestRequest?.message ??
											"Please reply to the reviewer below."}
									</p>
								</div>
							</div>
						)}

						<Section title="Details">
							<div className="divide-y rounded-xl border px-3">
								<Row label="For">
									{c.subject === "SPOUSE" ? "Spouse" : "You"}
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
								<Row label="Reimbursement">
									<span className="flex items-center gap-2">
										<ReimbursementBadge
											status={c.reimbursementStatus}
											paymentMode={c.paymentMode}
										/>
										{c.paymentMode === "REIMBURSEMENT" &&
											money(c.reimbursementAmount)}
									</span>
								</Row>
								{c.reimbursementUpdatedOn &&
									c.paymentMode === "REIMBURSEMENT" && (
										<Row label="Last update">
											{c.reimbursementUpdatedOn}
										</Row>
									)}
							</div>
							{c.paymentMode === "CASHLESS" && (
								<p className="text-muted-foreground text-xs">
									This visit was settled directly with the
									provider. There is nothing for you to claim.
								</p>
							)}
						</Section>

						{c.paymentMode === "REIMBURSEMENT" && (
							<Section title="Your bill">
								<ClaimFiles
									files={c.files.filter(
										(f) => f.kind === "BILL",
									)}
									emptyText="No bill is attached to this claim."
								/>
							</Section>
						)}

						<Section title="Report">
							<div className="flex items-center gap-2 text-sm">
								<ConsentBadge status={c.reportConsentStatus} />
								<span className="text-muted-foreground">
									{CONSENT_TEXT[c.reportConsentStatus] ?? ""}
								</span>
							</div>
							<ClaimFiles
								files={c.files.filter(
									(f) => f.kind === "REPORT",
								)}
								emptyText="No report has been shared for this check-up."
							/>
						</Section>

						{c.paymentMode === "REIMBURSEMENT" && (
							<Section title="Review history">
								<ClaimTimeline
									notes={c.notes}
									viewer="EMPLOYEE"
								/>
							</Section>
						)}

						{needsAction && (
							<Section title="Reply to the reviewer">
								<div className="space-y-3">
									<div className="space-y-1.5">
										<Label htmlFor="claim-reply">
											Your reply
										</Label>
										<Textarea
											id="claim-reply"
											rows={4}
											value={reply}
											onChange={(e) =>
												setReply(e.target.value)
											}
											placeholder="Explain what you have changed or attached."
										/>
									</div>
									<FileUpload
										files={files}
										onFilesChange={setFiles}
										maxFiles={5}
										maxSize={5 * 1024 * 1024}
										onReject={(m) => toast.error(m)}
										accept="image/*,.pdf,.txt,text/plain"
										hint="Optional. Attach a clearer bill or a receipt."
									/>
									<Button
										disabled={!reply.trim() || sending}
										onClick={submit}
									>
										Send reply
									</Button>
								</div>
							</Section>
						)}
					</div>
				)}
			</SheetContent>
		</Sheet>
	);
}
