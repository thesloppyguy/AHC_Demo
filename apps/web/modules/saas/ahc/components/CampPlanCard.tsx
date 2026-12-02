"use client";

import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";

const STATUS_LABEL: Record<string, string> = {
	PENDING_APPROVAL: "Waiting for Medical Officer",
	APPROVED: "Approved",
	REJECTED: "Rejected",
};

export function CampPlanCard({
	plan,
	busy,
	onDecide,
}: {
	plan: {
		id: string;
		siteName: string;
		city: string;
		pendingHeadcount: number;
		proposedCenter: string | null;
		proposedDate: string | null;
		odDays: number;
		rationale: string;
		status: string;
	};
	busy: boolean;
	onDecide: (decision: "APPROVED" | "REJECTED") => void;
}) {
	return (
		<Card>
			<CardHeader className="flex flex-row items-start justify-between gap-3">
				<CardTitle className="text-base">{plan.siteName}</CardTitle>
			</CardHeader>
			<CardContent className="space-y-3 text-sm">
				<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
					<div>
						<div className="text-muted-foreground text-xs">
							Pending staff
						</div>
						<div className="font-semibold text-xl">
							{plan.pendingHeadcount}
						</div>
					</div>
					<div>
						<div className="text-muted-foreground text-xs">
							Proposed date
						</div>
						<div className="font-medium">
							{plan.proposedDate ?? "-"}
						</div>
					</div>
					<div>
						<div className="text-muted-foreground text-xs">
							Centre or camp
						</div>
						<div className="font-medium">
							{plan.proposedCenter ?? "-"}
						</div>
					</div>
					<div>
						<div className="text-muted-foreground text-xs">
							On-duty leave
						</div>
						<div className="font-medium">
							{plan.odDays} day{plan.odDays === 1 ? "" : "s"}
						</div>
					</div>
				</div>
				<p className="text-foreground/70">{plan.rationale}</p>
				{plan.status === "PENDING_APPROVAL" && (
					<div className="flex gap-2 justify-end">
						<Button
							size="sm"
							disabled={busy}
							onClick={() => onDecide("APPROVED")}
						>
							Approve
						</Button>
						<Button
							size="sm"
							variant="outline"
							disabled={busy}
							onClick={() => onDecide("REJECTED")}
						>
							Reject
						</Button>
					</div>
				)}
			</CardContent>
		</Card>
	);
}
