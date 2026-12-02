/**
 * Dashboard metrics (pure). Inputs are per-employee case rows already joined
 * with eligibility, booking, completion and escalation state.
 *
 * KPI definitions follow the Transformation Pack (PDF p.2-4):
 *  - completion rate      = completed / eligible
 *  - statutory 40+ coverage = completed / eligible 40+
 *  - touchless rate       = completed without human touch / completed
 */

import type { EscalationLevel } from "./rules.ts";

export type CaseRow = {
	employeeId: string;
	ic: string;
	businessUnit?: string;
	location?: string;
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

export type GroupRollup = {
	name: string;
	eligible: number;
	completed: number;
	completionRate: number;
	statutory40Open: number;
};

/** Completion by any grouping (IC, business unit, location). Lowest rate first. */
export function rollupBy(
	rows: CaseRow[],
	pick: (r: CaseRow) => string | undefined,
): GroupRollup[] {
	const groups = new Map<string, CaseRow[]>();
	for (const r of rows) {
		if (!r.isEligible) continue;
		const key = pick(r) ?? "Unassigned";
		const list = groups.get(key) ?? [];
		list.push(r);
		groups.set(key, list);
	}
	return [...groups.entries()]
		.map(([name, list]) => {
			const completed = list.filter((r) => r.isCompleted).length;
			return {
				name,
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

export type IcRollup = GroupRollup & { ic: string };

export function rollupByIc(rows: CaseRow[]): IcRollup[] {
	return rollupBy(rows, (r) => r.ic).map((g) => ({ ...g, ic: g.name }));
}

export type TimeToRecord = {
	records: number;
	averageDays: number;
	withinTwoDaysRate: number;
};

/** Days from the check-up to the MyHealth record. Target: 2 days or less. */
export function computeTimeToRecord(
	events: { performedOn: string | null; recordedOn: string }[],
): TimeToRecord {
	const lags = events
		.filter((e) => e.performedOn)
		.map(
			(e) =>
				(Date.parse(e.recordedOn) -
					Date.parse(e.performedOn as string)) /
				86_400_000,
		);
	if (lags.length === 0)
		return { records: 0, averageDays: 0, withinTwoDaysRate: 0 };
	const sum = lags.reduce((a, b) => a + b, 0);
	return {
		records: lags.length,
		averageDays: Math.round((sum / lags.length) * 10) / 10,
		withinTwoDaysRate: ratio(
			lags.filter((l) => l <= 2).length,
			lags.length,
		),
	};
}

/** Counts per ISO day over [from, to], with a running total. Zero days included. */
export function dailySeries(
	dates: string[],
	from: string,
	to: string,
): { date: string; count: number; cumulative: number }[] {
	const counts = new Map<string, number>();
	for (const d of dates) counts.set(d, (counts.get(d) ?? 0) + 1);
	const out: { date: string; count: number; cumulative: number }[] = [];
	let running = 0;
	const cursor = new Date(`${from}T00:00:00Z`);
	const end = new Date(`${to}T00:00:00Z`);
	while (cursor <= end) {
		const day = cursor.toISOString().slice(0, 10);
		const count = counts.get(day) ?? 0;
		running += count;
		out.push({ date: day, count, cumulative: running });
		cursor.setUTCDate(cursor.getUTCDate() + 1);
	}
	return out;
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
