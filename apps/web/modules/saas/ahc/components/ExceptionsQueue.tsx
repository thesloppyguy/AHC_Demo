"use client";

import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { money } from "./ahc-ui";

type Bill = {
	id: string;
	provider: string | null;
	billDate: string | null;
	patientName: string | null;
	amount: number | null;
	confidence: number;
	rawText: string;
	employee: { employeeId: string; fullName: string; city: string } | null;
};

function Field({ label, value }: { label: string; value: string }) {
	return (
		<div>
			<div className="text-muted-foreground text-xs">{label}</div>
			<div className="font-medium text-sm">{value}</div>
		</div>
	);
}

/** One low-confidence bill: the scan text, what the AI extracted and how sure it is. */
function ExceptionCard({
	bill,
	busy,
	onDecide,
}: {
	bill: Bill;
	busy: boolean;
	onDecide: (decision: "APPROVE" | "REJECT") => void;
}) {
	const missing = !bill.patientName && !bill.employee;
	return (
		<Card>
			<CardHeader className="flex flex-row items-start justify-between gap-3">
				<CardTitle className="text-base">
					{bill.employee?.fullName ??
						bill.patientName ??
						"Unknown patient"}
				</CardTitle>
				<Badge variant="outline">
					{Math.round(bill.confidence * 100)}% sure
				</Badge>
			</CardHeader>
			<CardContent className="space-y-3">
				<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
					<Field
						label="Provider"
						value={bill.provider ?? "Not read"}
					/>
					<Field
						label="Bill date"
						value={bill.billDate ?? "Not read"}
					/>
					<Field
						label="Amount"
						value={bill.amount ? money(bill.amount) : "Not read"}
					/>
					<Field
						label="Matched employee"
						value={bill.employee?.fullName ?? "No match"}
					/>
				</div>
				<pre className="whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs">
					{bill.rawText}
				</pre>
				<div className="flex flex-wrap items-center gap-2">
					<Button
						size="sm"
						disabled={busy || missing}
						onClick={() => onDecide("APPROVE")}
					>
						Approve and record completion
					</Button>
					<Button
						size="sm"
						variant="outline"
						disabled={busy}
						onClick={() => onDecide("REJECT")}
					>
						Reject
					</Button>
					{missing && (
						<span className="text-muted-foreground text-xs">
							No employee could be matched, so this bill can only
							be rejected.
						</span>
					)}
				</div>
			</CardContent>
		</Card>
	);
}

export function ExceptionsQueue() {
	const queryClient = useQueryClient();
	const { data, isPending } = useQuery(
		orpc.ahc.exceptions.list.queryOptions(),
	);
	const resolve = useMutation(orpc.ahc.exceptions.resolve.mutationOptions());

	const decide = async (id: string, decision: "APPROVE" | "REJECT") => {
		try {
			await resolve.mutateAsync({ id, decision });
			toast.success(
				decision === "APPROVE"
					? "Bill approved and completion recorded"
					: "Bill rejected",
			);
			queryClient.invalidateQueries();
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not resolve");
		}
	};

	return (
		<div className="space-y-6">
			<header className="space-y-1">
				<h1 className="font-semibold text-2xl">Exception queue</h1>
				<p className="text-muted-foreground text-sm">
					Bills the AI could not read with enough confidence. A person
					decides. Approving records the completion and marks it as
					human-touched.
				</p>
			</header>
			{isPending ? (
				<div className="text-muted-foreground text-sm">Loading...</div>
			) : data && data.length > 0 ? (
				<div className="grid gap-4 lg:grid-cols-2">
					{data.map((b) => (
						<ExceptionCard
							key={b.id}
							bill={b}
							busy={resolve.isPending}
							onDecide={(decision) => decide(b.id, decision)}
						/>
					))}
				</div>
			) : (
				<Card>
					<CardContent className="p-6 text-sm">
						The queue is empty. Every submitted bill was read with
						high confidence.
					</CardContent>
				</Card>
			)}
		</div>
	);
}
