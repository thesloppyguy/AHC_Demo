/**
 * Dashboard metrics (pure). Inputs are per-employee case rows already joined
 * with eligibility, booking, completion and escalation state.
 *
 * KPI definitions follow the Transformation Pack (PDF p.2-4):
 *  - completion rate      = completed / eligible
 *  - statutory 40+ coverage = completed / eligible 40+
 *  - touchless rate       = completed without human touch / eligible
 */

import type { EscalationLevel } from "./rules.ts";

export type CaseRow = {
	employeeId: string;
	ic: string;
	isEligible: boolean;
	isStatutory40Plus: boolean;
	isBooked: boolean;
	isCompleted: boolean;
	/** Completion came from provider feed or verified bill (no human touch). */
	completedWithoutHumanTouch: boolean;
	invited: boolean;
	escalations: EscalationLevel[];
};

export type Kpis = {
	eligible: number;
	invited: number;
	booked: number;
	completed: number;
	completionRate: number;
	statutory40Eligible: number;
	statutory40Completed: number;
	statutory40Coverage: number;
	touchlessRate: number;
	openEscalations: Record<EscalationLevel, number>;
};

const ratio = (num: number, den: number) =>
	den === 0 ? 0 : Math.round((num / den) * 1000) / 1000;

export function computeKpis(rows: CaseRow[]): Kpis {
	const eligible = rows.filter((r) => r.isEligible);
	const statutory = eligible.filter((r) => r.isStatutory40Plus);
	const completed = eligible.filter((r) => r.isCompleted);
	const open: Record<EscalationLevel, number> = {
		T1: 0,
		T2: 0,
		T3: 0,
		T4: 0,
	};
	for (const r of eligible) {
		for (const level of r.escalations) open[level] += 1;
	}

	return {
		eligible: eligible.length,
		invited: eligible.filter((r) => r.invited).length,
		booked: eligible.filter((r) => r.isBooked).length,
		completed: completed.length,
		completionRate: ratio(completed.length, eligible.length),
		statutory40Eligible: statutory.length,
		statutory40Completed: statutory.filter((r) => r.isCompleted).length,
		statutory40Coverage: ratio(
			statutory.filter((r) => r.isCompleted).length,
			statutory.length,
		),
		touchlessRate: ratio(
			completed.filter((r) => r.completedWithoutHumanTouch).length,
			eligible.length,
		),
		openEscalations: open,
	};
}

export type IcRollup = {
	ic: string;
	eligible: number;
	completed: number;
	completionRate: number;
	statutory40Open: number;
};

export function rollupByIc(rows: CaseRow[]): IcRollup[] {
	const groups = new Map<string, CaseRow[]>();
	for (const r of rows) {
		if (!r.isEligible) continue;
		const list = groups.get(r.ic) ?? [];
		list.push(r);
		groups.set(r.ic, list);
	}
	return [...groups.entries()]
		.map(([ic, list]) => {
			const completed = list.filter((r) => r.isCompleted).length;
			return {
				ic,
				eligible: list.length,
				completed,
				completionRate: ratio(completed, list.length),
				statutory40Open: list.filter(
					(r) => r.isStatutory40Plus && !r.isCompleted,
				).length,
			};
		})
		.sort((a, b) => a.completionRate - b.completionRate);
}

/** Before/after effort model from the transformation pack (labelled Assumption). */
export const EFFORT_MODEL = {
	beforeMinPerEmployee: 28,
	afterMinPerEmployee: 3,
	steps: { before: 17, after: 10 },
	manualSteps: { before: 15, after: 1 },
	listsReconciled: { before: 5, after: 0 },
} as const;

/** Hours released per 1,000 eligible staff per year, derived from the effort model. */
export function hoursReleasedPer1000(): number {
	const minutesSaved =
		(EFFORT_MODEL.beforeMinPerEmployee - EFFORT_MODEL.afterMinPerEmployee) *
		1000;
	return Math.round(minutesSaved / 60);
}
