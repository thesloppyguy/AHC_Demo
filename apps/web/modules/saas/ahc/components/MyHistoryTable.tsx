"use client";

import { type HistoryRow, HistoryTable } from "./HistoryTable";

export function MyHistoryTable({ rows }: { rows: HistoryRow[] }) {
	return <HistoryTable rows={rows} />;
}
