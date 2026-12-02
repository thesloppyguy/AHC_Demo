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
	NetworkBadge,
	packageLabel,
	ReimbursementBadge,
} from "./ahc-ui";

export type HistoryRow = {
	id: string;
	subject: string;
	year: number;
	performedOn: string | null;
	provider: string;
	providerNetwork: string;
	paymentMode: string;
	packageTier: string;
	reportAvailable: boolean;
	reportConsentStatus: string;
	reimbursementStatus: string;
	reimbursementAmount: number | null;
};

export function HistoryTable({
	rows,
	onOpen,
}: {
	rows: HistoryRow[];
	/** Makes each row open its details (used on My Health). */
	onOpen?: (row: HistoryRow) => void;
}) {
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
					<TableRow
						key={h.id}
						className={
							onOpen
								? `cursor-pointer ${h.reimbursementStatus === "ACTION_REQUIRED" ? "bg-orange-500/5" : ""}`
								: undefined
						}
						tabIndex={onOpen ? 0 : undefined}
						onClick={onOpen ? () => onOpen(h) : undefined}
						onKeyDown={
							onOpen
								? (e) => {
										if (
											e.key === "Enter" ||
											e.key === " "
										) {
											e.preventDefault();
											onOpen(h);
										}
									}
								: undefined
						}
					>
						<TableCell>{h.performedOn}</TableCell>
						<TableCell>
							{h.subject === "SPOUSE" ? "Spouse" : "Employee"}
						</TableCell>
						<TableCell>
							<div>{h.provider}</div>
							<NetworkBadge network={h.providerNetwork} />
						</TableCell>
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
									paymentMode={h.paymentMode}
								/>
								{h.paymentMode === "REIMBURSEMENT" && (
									<span className="text-foreground/60 text-xs">
										{money(h.reimbursementAmount)}
									</span>
								)}
								{onOpen &&
									h.reimbursementStatus ===
										"ACTION_REQUIRED" && (
										<span className="font-medium text-orange-700 text-xs dark:text-orange-300">
											Reply needed
										</span>
									)}
							</div>
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}
