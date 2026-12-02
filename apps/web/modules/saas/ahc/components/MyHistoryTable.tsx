"use client";

import { AlertCircleIcon } from "lucide-react";
import { useState } from "react";
import { ClaimDetailDrawer } from "./ClaimDetailDrawer";
import { type HistoryRow, HistoryTable } from "./HistoryTable";

/** The employee's previous check-ups: claims that need a reply are flagged, and each row opens a side drawer. */
export function MyHistoryTable({ rows }: { rows: HistoryRow[] }) {
	const [openId, setOpenId] = useState<string | null>(null);
	const waiting = rows.filter(
		(r) => r.reimbursementStatus === "ACTION_REQUIRED",
	);
	return (
		<div className="space-y-3">
			{waiting.length > 0 && (
				<div className="flex items-start gap-3 rounded-xl border border-orange-500/40 bg-orange-500/10 p-3 text-sm">
					<AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-orange-700 dark:text-orange-300" />
					<div>
						<span className="font-medium">
							{waiting.length === 1
								? "1 reimbursement needs your reply."
								: `${waiting.length} reimbursements need your reply.`}
						</span>{" "}
						<button
							type="button"
							className="text-primary underline-offset-2 hover:underline"
							onClick={() => setOpenId(waiting[0]?.id ?? null)}
						>
							Open it now
						</button>
					</div>
				</div>
			)}
			<HistoryTable rows={rows} onOpen={(r) => setOpenId(r.id)} />
			<ClaimDetailDrawer
				claimId={openId}
				onClose={() => setOpenId(null)}
			/>
		</div>
	);
}
