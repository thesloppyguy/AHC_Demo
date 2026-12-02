/**
 * AHC rules engine (pure, no I/O).
 *
 * Eligibility precedence was reverse-engineered from the demo dataset
 * (`data/employee_and_spouse_health_check_eligibility_100.csv`) and matches
 * all 100 rows. See rules.test.ts.
 *
 * Dates are ISO strings (YYYY-MM-DD) so the logic is timezone-independent.
 */

export const DEMO_DATE = "2026-12-02";
export const AHC_WINDOW_START = "2026-11-01";
export const STATUTORY_AGE = 40;

export type EligibilityRule =
	| "Rule_A_Age_40_Plus"
	| "Rule_B_Hazardous_Role"
	| "Rule_C_Tenure_12M_Plus"
	| "Rule_D_Inactive_Or_Notice"
	| "Rule_D_Probation_Under_12M"
	| "Rule_D_Cooldown_Period_Active";

export type EligibilityInput = {
	age: number;
	hireDate: string;
	employmentStatus: string;
	roleRiskCategory: string;
	lastCheckupDate: string | null;
};

export type EligibilityResult = {
	isEligible: boolean;
	rule: EligibilityRule;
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

export function evaluateEligibility(
	input: EligibilityInput,
	asOf: string = DEMO_DATE,
): EligibilityResult {
	const tenureMonths = monthsBetween(input.hireDate, asOf);
	const coolingDown =
		input.lastCheckupDate !== null &&
		monthsBetween(input.lastCheckupDate, asOf) < 12;
	const isStatutory40Plus = input.age >= STATUTORY_AGE;

	const result = (
		isEligible: boolean,
		rule: EligibilityRule,
	): EligibilityResult => ({
		isEligible,
		rule,
		isStatutory40Plus: isStatutory40Plus && isEligible,
	});

	// 1. Hold cases are excluded before any other rule.
	if (
		input.employmentStatus === "Notice_Period" ||
		input.employmentStatus === "On_Sabbatical"
	) {
		return result(false, "Rule_D_Inactive_Or_Notice");
	}
	// 2. Hazardous roles are eligible regardless of tenure or cooldown.
	if (input.roleRiskCategory === "Hazardous") {
		return result(true, "Rule_B_Hazardous_Role");
	}
	// 3. Statutory 40+ is eligible unless the employee is in cooldown.
	if (isStatutory40Plus && !coolingDown) {
		return result(true, "Rule_A_Age_40_Plus");
	}
	// 4. Probation (under 12 months' tenure).
	if (tenureMonths < 12) {
		return result(false, "Rule_D_Probation_Under_12M");
	}
	// 5. Checked up within the last 12 months.
	if (coolingDown) {
		return result(false, "Rule_D_Cooldown_Period_Active");
	}
	// 6. Standard tenured employee.
	return result(true, "Rule_C_Tenure_12M_Plus");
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
