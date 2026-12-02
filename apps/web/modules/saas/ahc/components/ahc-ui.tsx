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
	ACTION_REQUIRED: "bg-orange-500/20 text-orange-800 dark:text-orange-300",
	REJECTED: "bg-red-500/15 text-red-700 dark:text-red-300",
	NOT_APPLICABLE: "bg-muted text-muted-foreground",
};

const titleCase = (v: string) =>
	v
		.toLowerCase()
		.replace(/_/g, " ")
		.replace(/^\w/, (c) => c.toUpperCase());

export function ReimbursementBadge({
	status,
	paymentMode,
}: {
	status: string | null;
	paymentMode?: string | null;
}) {
	if (paymentMode === "CASHLESS") {
		return (
			<Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
				Cashless
			</Badge>
		);
	}
	if (!status) return <span className="text-foreground/50">-</span>;
	return (
		<Badge className={REIMB_STYLE[status] ?? ""}>
			{status === "NOT_APPLICABLE"
				? "No claim"
				: status === "ACTION_REQUIRED"
					? "Action needed"
					: titleCase(status)}
		</Badge>
	);
}

export const NETWORK_LABEL: Record<string, string> = {
	HCL: "HCL Healthcare",
	MEDIBUDDY: "MediBuddy",
	APOLLO: "Apollo",
	SELF: "Self-arranged",
};

const NETWORK_STYLE: Record<string, string> = {
	HCL: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
	MEDIBUDDY: "bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300",
	APOLLO: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
	SELF: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
};

/** Provider network, with how it is paid: cashless or self-arranged (reimbursed). */
export function NetworkBadge({
	network,
	showMode = false,
}: {
	network: string | null | undefined;
	showMode?: boolean;
}) {
	if (!network) return <span className="text-foreground/50">-</span>;
	const label = NETWORK_LABEL[network] ?? network;
	return (
		<Badge className={NETWORK_STYLE[network] ?? ""}>
			{label}
			{showMode && (network === "SELF" ? " · Reimbursed" : " · Cashless")}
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
	return <div className={style} />;
}

export const money = (n: number | null | undefined) =>
	n == null ? "-" : `₹${n.toLocaleString("en-IN")}`;

export const packageLabel = (p: string | null | undefined) =>
	p ? p.replace(/_/g, " ") : "-";

/** Plain-language reason for eligibility (rule codes never reach the screen). */
const ELIGIBILITY_LABEL: Record<string, string> = {
	Rule_A_Age_40_Plus: "Aged 40 or over",
	Rule_B_Hazardous_Role: "Hazardous role",
	Rule_C_Tenure_12M_Plus: "Standard (12+ months of service)",
	Rule_D_Inactive_Or_Notice: "On notice or long absence",
	Rule_D_Probation_Under_12M: "Under 12 months of service",
	Rule_D_Cooldown_Period_Active: "Checked up within the last 12 months",
};

export const eligibilityLabel = (rule: string) =>
	ELIGIBILITY_LABEL[rule] ?? rule.replace(/_/g, " ");
