/** Derives the user-facing check-up status for one employee (pure). */
import {
	addMonths,
	checkupGapMonths,
	evaluateEligibility,
	type EligibilityInput,
} from "./rules.ts";

export type CheckupStatus =
	| "NOT_ELIGIBLE"
	| "DUE_NEXT_YEAR"
	| "PENDING"
	| "SCHEDULED"
	| "COMPLETED";

export const CHECKUP_STATUS_LABEL: Record<CheckupStatus, string> = {
	NOT_ELIGIBLE: "Not eligible",
	DUE_NEXT_YEAR: "Due next year",
	PENDING: "Pending",
	SCHEDULED: "Scheduled",
	COMPLETED: "Completed",
};

export function deriveCheckupStatus(input: {
	isEligible?: boolean;
	isCompleted?: boolean;
	hasActiveAppointment: boolean;
	lastCheckupDate: string | null;
	age: number;
	hireDate: string;
	employmentStatus?: string;
	roleRiskCategory?: string;
	asOf: string;
}): CheckupStatus {
	if (input.isCompleted) return "COMPLETED";

	const eligibilityInput: EligibilityInput = {
		age: input.age,
		hireDate: input.hireDate,
		lastCheckupDate: input.lastCheckupDate,
		employmentStatus: input.employmentStatus,
		roleRiskCategory: input.roleRiskCategory,
	};
	const eligibility = evaluateEligibility(eligibilityInput, input.asOf);

	if (eligibility.isEligible) {
		return input.hasActiveAppointment ? "SCHEDULED" : "PENDING";
	}

	// Within the age-based gap after a checkup → treated as completed this cycle.
	if (eligibility.rule === "Rule_Cooldown_Active") return "COMPLETED";
	return "NOT_ELIGIBLE";
}

/** Date the cooldown ends (last check-up + age-based gap), or null. */
export function nextDueDate(
	lastCheckupDate: string | null,
	age: number,
): string | null {
	if (!lastCheckupDate) return null;
	return addMonths(lastCheckupDate, checkupGapMonths(age));
}
