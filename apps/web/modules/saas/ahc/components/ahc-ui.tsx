import { Badge } from "@repo/ui/badge";

const STATUS_STYLE: Record<string, string> = {
	COMPLETED: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
	SCHEDULED: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
	PENDING: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
	DUE_NEXT_YEAR: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
	NOT_ELIGIBLE: "bg-muted text-muted-foreground",
};

export const STATUS_LABEL: Record<string, string> = {
	COMPLETED: "Completed",
	SCHEDULED: "Scheduled",
	PENDING: "Pending",
	DUE_NEXT_YEAR: "Due next year",
	NOT_ELIGIBLE: "Not eligible",
};

export function StatusBadge({ status }: { status: string }) {
	return (
		<Badge className={STATUS_STYLE[status] ?? ""}>
			{STATUS_LABEL[status] ?? status}
		</Badge>
	);
}

const REIMB_STYLE: Record<string, string> = {
	PAID: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
	APPROVED: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
	SUBMITTED: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
	PENDING: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
	REJECTED: "bg-red-500/15 text-red-700 dark:text-red-300",
	NOT_APPLICABLE: "bg-muted text-muted-foreground",
};

const titleCase = (v: string) =>
	v
		.toLowerCase()
		.replace(/_/g, " ")
		.replace(/^\w/, (c) => c.toUpperCase());

export function ReimbursementBadge({ status }: { status: string | null }) {
	if (!status) return <span className="text-foreground/50">-</span>;
	return (
		<Badge className={REIMB_STYLE[status] ?? ""}>
			{status === "NOT_APPLICABLE" ? "Direct billed" : titleCase(status)}
		</Badge>
	);
}

export function ConsentBadge({ status }: { status: string }) {
	const style =
		status === "GRANTED"
			? "bg-emerald-500 text-emerald-700 dark:text-emerald-300 rounded-full w-1 h-1"
			: status === "DENIED"
				? "bg-red-500 text-red-700 dark:text-red-300 rounded-full w-1 h-1"
				: status === "REQUESTED"
					? "bg-amber-500 text-amber-700 dark:text-amber-300 rounded-full w-1 h-1"
					: "bg-muted text-muted-foreground rounded-full w-1 h-1";
	return (
		<div className={style} />			
	);
}

export const money = (n: number | null | undefined) =>
	n == null ? "-" : `₹${n.toLocaleString("en-IN")}`;

export const packageLabel = (p: string | null | undefined) =>
	p ? p.replace(/_/g, " ") : "-";
