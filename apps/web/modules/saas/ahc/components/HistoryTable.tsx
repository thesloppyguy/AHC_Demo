"use client";

import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@repo/ui/table";

export type HistoryRow = {
	id: string;
	date: string | null;
	ahcDoneFor: string;
	hospitalName: string;
	city: string;
	source: string;
	comments?: string | null;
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
					<TableHead>Hospital</TableHead>
					<TableHead>City</TableHead>
					<TableHead>Source</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{rows.map((h) => (
					<TableRow key={h.id}>
						<TableCell>{h.date ?? "-"}</TableCell>
						<TableCell>{h.ahcDoneFor}</TableCell>
						<TableCell>{h.hospitalName}</TableCell>
						<TableCell>{h.city}</TableCell>
						<TableCell>{h.source}</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}
