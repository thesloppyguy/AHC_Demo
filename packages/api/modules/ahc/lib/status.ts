/** Derives the user-facing check-up status for one employee (pure). */
import { addDays, evaluateEligibility } from "./rules.ts";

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
	isEligible: boolean;
	isCompleted: boolean;
	hasActiveAppointment: boolean;
	lastCheckupDate: string | null;
	age: number;
	hireDate: string;
	employmentStatus: string;
	roleRiskCategory: string;
	asOf: string;
}): CheckupStatus {
	if (input.isCompleted) return "COMPLETED";
	if (input.isEligible) {
		return input.hasActiveAppointment ? "SCHEDULED" : "PENDING";
	}
	// Ineligible: in cooldown means the next check-up is due after the window.
	const rule = evaluateEligibility(
		{
			age: input.age,
			hireDate: input.hireDate,
			employmentStatus: input.employmentStatus,
			roleRiskCategory: input.roleRiskCategory,
			lastCheckupDate: input.lastCheckupDate,
		},
		input.asOf,
	).rule;
	return rule === "Rule_D_Cooldown_Period_Active"
		? "DUE_NEXT_YEAR"
		: "NOT_ELIGIBLE";
}

/** Date the cooldown ends (last check-up + 12 months), or null. */
export function nextDueDate(lastCheckupDate: string | null): string | null {
	if (!lastCheckupDate) return null;
	return addDays(lastCheckupDate, 365);
}
