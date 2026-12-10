/**
 * AHC rules engine (pure, no I/O).
 *
 * Eligibility:
 * - joining < 11 months → not eligible
 * - joining >= 11 months and never had AHC → eligible
 * - age >= 35 → checkup every 1 year; else every 2 years
 * - eligible when last checkup is beyond that gap; otherwise not eligible
 *
 * Dates are ISO strings (YYYY-MM-DD) so the logic is timezone-independent.
 */

export const DEMO_DATE = "2026-12-02";
export const AHC_WINDOW_START = "2026-11-01";
/** Age at which the checkup cycle shortens to every year. */
export const ANNUAL_ELIGIBILITY_AGE = 35;
/** Minimum tenure (whole months) before first AHC. */
export const MIN_TENURE_MONTHS = 11;
/** Legacy alias used by escalation / statutory messaging. */
export const STATUTORY_AGE = 40;

export type EligibilityRule =
	| "Rule_Tenure_Under_11M"
	| "Rule_Never_Had_Ahc"
	| "Rule_Gap_Exceeded_Annual"
	| "Rule_Gap_Exceeded_Biennial"
	| "Rule_Cooldown_Active";

export type EligibilityInput = {
	age: number;
	hireDate: string;
	lastCheckupDate: string | null;
	/** @deprecated Ignored — kept for older call sites. */
	employmentStatus?: string;
	/** @deprecated Ignored — kept for older call sites. */
	roleRiskCategory?: string;
};

export type EligibilityResult = {
	isEligible: boolean;
	rule: EligibilityRule;
	/** Gap in whole months between required checkups (12 or 24). */
	gapMonths: number;
	isStatutory40Plus: boolean;
};

/** Whole calendar months from `from` to `to` (both YYYY-MM-DD). */
export function monthsBetween(from: string, to: string): number {
	const [fy, fm, fd] = from.split("-").map(Number);
	const [ty, tm, td] = to.split("-").map(Number);
	let months = (ty - fy) * 12 + (tm - fm);
	if (td < fd) months -= 1;
	return months;
}

/** Required months between checkups: 12 if age >= 35, else 24. */
export function checkupGapMonths(age: number): number {
	return age >= ANNUAL_ELIGIBILITY_AGE ? 12 : 24;
}

export function evaluateEligibility(
	input: EligibilityInput,
	asOf: string = DEMO_DATE,
): EligibilityResult {
	const gapMonths = checkupGapMonths(input.age);
	const isStatutory40Plus = input.age >= STATUTORY_AGE;
	const tenureMonths = monthsBetween(input.hireDate, asOf);

	const result = (
		isEligible: boolean,
		rule: EligibilityRule,
	): EligibilityResult => ({
		isEligible,
		rule,
		gapMonths,
		isStatutory40Plus: isStatutory40Plus && isEligible,
	});

	if (tenureMonths < MIN_TENURE_MONTHS) {
		return result(false, "Rule_Tenure_Under_11M");
	}

	if (input.lastCheckupDate === null) {
		return result(true, "Rule_Never_Had_Ahc");
	}

	const monthsSinceCheckup = monthsBetween(input.lastCheckupDate, asOf);
	if (monthsSinceCheckup >= gapMonths) {
		return result(
			true,
			gapMonths === 12
				? "Rule_Gap_Exceeded_Annual"
				: "Rule_Gap_Exceeded_Biennial",
		);
	}

	return result(false, "Rule_Cooldown_Active");
}

export type EscalationLevel = "T1" | "T2" | "T3" | "T4";

export const ESCALATION_LADDER: ReadonlyArray<{
	level: EscalationLevel;
	offsetDays: number;
	ownerRole: string;
	statutoryOnly: boolean;
}> = [
	{
		level: "T1",
		offsetDays: 15,
		ownerRole: "HR SSC team member (agent-driven)",
		statutoryOnly: false,
	},
	{
		level: "T2",
		offsetDays: 30,
		ownerRole: "Lead - AHC and HRBP",
		statutoryOnly: false,
	},
	{
		level: "T3",
		offsetDays: 45,
		ownerRole: "Talent Management and IC HR",
		statutoryOnly: false,
	},
	{
		level: "T4",
		offsetDays: 60,
		ownerRole: "Head - HR SSC",
		statutoryOnly: true,
	},
];

/** ISO date `days` after `date`. */
export function addDays(date: string, days: number): string {
	const d = new Date(`${date}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + days);
	return d.toISOString().slice(0, 10);
}

/** ISO date `months` after `date` (calendar months). */
export function addMonths(date: string, months: number): string {
	const d = new Date(`${date}T00:00:00Z`);
	d.setUTCMonth(d.getUTCMonth() + months);
	return d.toISOString().slice(0, 10);
}

export type EscalationState = {
	isBooked: boolean;
	isCompleted: boolean;
	isStatutory40Plus: boolean;
};

/**
 * Escalation levels currently triggered for one case.
 * T1 covers "not booked"; T2-T3 cover "not completed"; T4 is statutory 40+ only.
 */
export function triggeredEscalations(
	state: EscalationState,
	windowStart: string = AHC_WINDOW_START,
	asOf: string = DEMO_DATE,
): EscalationLevel[] {
	if (state.isCompleted) return [];
	return ESCALATION_LADDER.filter((step) => {
		if (step.statutoryOnly && !state.isStatutory40Plus) return false;
		if (step.level === "T1" && state.isBooked) return false;
		return asOf >= addDays(windowStart, step.offsetDays);
	}).map((step) => step.level);
}

/** Plain-language stage names for the UI (no codes shown to users). */
export const ESCALATION_LABEL: Record<EscalationLevel, string> = {
	T1: "SSC reminder",
	T2: "HRBP follow-up",
	T3: "Talent Management",
	T4: "Head of HR SSC",
};

export function escalationOwner(level: EscalationLevel): string {
	const step = ESCALATION_LADDER.find((s) => s.level === level);
	if (!step) throw new Error(`Unknown escalation level: ${level}`);
	return step.ownerRole;
}
