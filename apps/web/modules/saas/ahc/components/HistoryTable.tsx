"use client";

import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@repo/ui/table";
import {
	ConsentBadge,
	money,
	packageLabel,
	ReimbursementBadge,
} from "./ahc-ui";

export type HistoryRow = {
	id: string;
	subject: string;
	year: number;
	performedOn: string | null;
	provider: string;
	packageTier: string;
	reportAvailable: boolean;
	reportConsentStatus: string;
	reimbursementStatus: string;
	reimbursementAmount: number | null;
};

export function HistoryTable({ rows }: { rows: HistoryRow[] }) {
	if (rows.length === 0) {
		return (
			<p className="text-foreground/60 text-sm">
				No previous check-ups on record.
			</p>
		);
	}
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead>Date</TableHead>
					<TableHead>For</TableHead>
					<TableHead>Provider</TableHead>
					<TableHead>Package</TableHead>
					<TableHead>Report</TableHead>
					<TableHead>Reimbursement</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{rows.map((h) => (
					<TableRow key={h.id}>
						<TableCell>{h.performedOn}</TableCell>
						<TableCell>
							{h.subject === "SPOUSE" ? "Spouse" : "Employee"}
						</TableCell>
						<TableCell>{h.provider}</TableCell>
						<TableCell>{packageLabel(h.packageTier)}</TableCell>
						<TableCell>
							<div className="flex items-center">
							<ConsentBadge status={h.reportConsentStatus} />
							{h.reportAvailable &&
								h.reportConsentStatus === "GRANTED" && (
									<span className="ml-2 text-primary text-xs">
										Open
									</span>
								)}
								</div>
						</TableCell>
						<TableCell>
							<div className="flex items-center gap-2">
								<ReimbursementBadge
									status={h.reimbursementStatus}
								/>
								<span className="text-foreground/60 text-xs">
									{money(h.reimbursementAmount)}
								</span>
							</div>
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}
