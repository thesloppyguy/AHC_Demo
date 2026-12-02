import { getAhcCycle, getAhcEmployeesWithState } from "@repo/database";
import {
	type CaseRow,
	computeKpis,
	EFFORT_MODEL,
	hoursReleasedPer1000,
	rollupByIc,
} from "./lib/metrics.ts";
import {
	AHC_WINDOW_START,
	addDays,
	DEMO_DATE,
	ESCALATION_LADDER,
	type EscalationLevel,
	triggeredEscalations,
} from "./lib/rules.ts";

/** Booking statuses that count as "booked" (a slot is held). */
const BOOKED = new Set([
	"CONFIRMED",
	"COMPLETED",
	"PENDING_SLOT_CONFIRMATION",
	"RESCHEDULE_REQUESTED",
]);

const iso = (d: Date) => d.toISOString().slice(0, 10);

export type CaseView = CaseRow & {
	fullName: string;
	city: string;
	age: number;
	bookingStatus: string;
	provider: string | null;
	statusLabel: string;
	completionSource: string | null;
	escalations: EscalationLevel[];
};

/** Loads every employee and derives the live case state from the demo clock. */
export async function loadCases(): Promise<{
	cases: CaseView[];
	demoDate: string;
	windowStart: string;
	windowEnd: string;
}> {
	const [employees, cycle] = await Promise.all([
		getAhcEmployeesWithState(),
		getAhcCycle(),
	]);
	const demoDate = cycle ? iso(cycle.demoDate) : DEMO_DATE;
	const windowStart = cycle ? iso(cycle.windowStart) : AHC_WINDOW_START;
	const windowEnd = cycle ? iso(cycle.windowEnd) : "2026-12-31";

	const cases: CaseView[] = employees.map((e) => {
		const appointment = e.appointments.find((a) => BOOKED.has(a.status));
		const isBooked = Boolean(appointment);
		const isCompleted = e.completionStatus === "COMPLETED";
		const latest = e.completions[0];
		const escalations =
			e.isEligible && !isCompleted
				? triggeredEscalations(
						{
							isBooked,
							isCompleted,
							isStatutory40Plus: e.isStatutory40Plus,
						},
						windowStart,
						demoDate,
					)
				: [];
		const bookingStatus = appointment?.status ?? "NOT_BOOKED";

		return {
			provider: appointment?.provider ?? null,
			employeeId: e.employeeId,
			ic: e.ic,
			fullName: e.fullName,
			city: e.city,
			age: e.age,
			isEligible: e.isEligible,
			isStatutory40Plus: e.isStatutory40Plus,
			isBooked,
			isCompleted,
			completedWithoutHumanTouch: Boolean(
				isCompleted && latest && !latest.humanTouch,
			),
			invited: e.isEligible && e.agentMessages.length > 0,
			escalations,
			bookingStatus,
			statusLabel: isCompleted
				? "Completed"
				: isBooked
					? "Booked"
					: e.isEligible
						? "Not booked"
						: "Not eligible",
			completionSource: latest?.source ?? null,
		};
	});

	return { cases, demoDate, windowStart, windowEnd };
}

export async function getDashboardSummary() {
	const { cases, demoDate, windowStart, windowEnd } = await loadCases();
	const kpis = computeKpis(cases);

	const escalationLadder = ESCALATION_LADDER.map((step) => ({
		level: step.level,
		ownerRole: step.ownerRole,
		statutoryOnly: step.statutoryOnly,
		triggerDate: addDays(windowStart, step.offsetDays),
		triggered: demoDate >= addDays(windowStart, step.offsetDays),
		open: kpis.openEscalations[step.level],
	}));

	return {
		cycle: { demoDate, windowStart, windowEnd },
		kpis,
		funnel: {
			eligible: kpis.eligible,
			invited: kpis.invited,
			booked: kpis.booked,
			completed: kpis.completed,
		},
		escalationLadder,
		effort: {
			steps: EFFORT_MODEL.steps,
			manualSteps: EFFORT_MODEL.manualSteps,
			listsReconciled: EFFORT_MODEL.listsReconciled,
			minutesPerEmployee: {
				before: EFFORT_MODEL.beforeMinPerEmployee,
				after: EFFORT_MODEL.afterMinPerEmployee,
			},
			hoursReleasedPer1000: hoursReleasedPer1000(),
		},
		icRollup: rollupByIc(cases),
	};
}

const LEVEL_RANK: Record<EscalationLevel, number> = {
	T1: 1,
	T2: 2,
	T3: 3,
	T4: 4,
};

/** Open statutory 40+ cases, most-escalated first. This is the F13 40+ view. */
export async function getStatutory40Cases() {
	const { cases, demoDate } = await loadCases();
	return cases
		.filter((c) => c.isStatutory40Plus && c.isEligible && !c.isCompleted)
		.map((c) => ({
			employeeId: c.employeeId,
			fullName: c.fullName,
			age: c.age,
			ic: c.ic,
			city: c.city,
			statusLabel: c.statusLabel,
			bookingStatus: c.bookingStatus,
			highestLevel: c.escalations.at(-1) ?? null,
		}))
		.sort(
			(a, b) =>
				(LEVEL_RANK[b.highestLevel ?? "T1"] ?? 0) -
					(LEVEL_RANK[a.highestLevel ?? "T1"] ?? 0) ||
				a.employeeId.localeCompare(b.employeeId),
		)
		.map((c) => ({ ...c, asOf: demoDate }));
}

export async function listCases(filter: {
	ic?: string;
	status?: "open" | "booked" | "completed";
	statutory40Only?: boolean;
	limit?: number;
}) {
	const { cases } = await loadCases();
	return cases
		.filter((c) => {
			if (filter.ic && c.ic !== filter.ic) return false;
			if (filter.statutory40Only && !c.isStatutory40Plus) return false;
			if (filter.status === "completed" && !c.isCompleted) return false;
			if (filter.status === "booked" && !(c.isBooked && !c.isCompleted))
				return false;
			if (
				filter.status === "open" &&
				!(c.isEligible && !c.isBooked && !c.isCompleted)
			)
				return false;
			return true;
		})
		.slice(0, filter.limit ?? 50);
}

export type { CaseRow };
