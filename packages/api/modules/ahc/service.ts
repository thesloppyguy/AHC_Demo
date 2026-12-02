import {
	getAhcCycle,
	getAhcEmployeesWithState,
	getAhcSlotUtilisation,
	listAhcAgentMessageLog,
	listAhcBillDocuments,
} from "@repo/database";
import {
	type CaseRow,
	computeKpis,
	computeTimeToRecord,
	dailySeries,
	EFFORT_MODEL,
	hoursReleasedPer1000,
	rollupBy,
	rollupByIc,
} from "./lib/metrics.ts";
import {
	AHC_WINDOW_START,
	addDays,
	DEMO_DATE,
	ESCALATION_LABEL,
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
	eligibilityRule: string;
	deliveryMode: string | null;
	spouseEligible: boolean;
	spouseBooked: boolean;
	lastCheckupDate: string | null;
	performedOn: string | null;
	recordedOn: string | null;
	bookedOn: string | null;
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
		const appointment = e.appointments.find(
			(a) => a.subject === "EMPLOYEE" && BOOKED.has(a.status),
		);
		const spouseBooked = e.appointments.some(
			(a) => a.subject === "SPOUSE" && BOOKED.has(a.status),
		);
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
			businessUnit: e.businessUnit,
			location: e.location,
			eligibilityRule: e.eligibilityRule,
			deliveryMode: e.deliveryMode,
			spouseEligible: e.spouseEligible,
			spouseBooked,
			lastCheckupDate: e.lastCheckupDate ? iso(e.lastCheckupDate) : null,
			performedOn: latest?.performedOn ? iso(latest.performedOn) : null,
			recordedOn: latest?.completedOn ? iso(latest.completedOn) : null,
			bookedOn: appointment ? iso(appointment.createdAt) : null,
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
	const [bills, utilisation, messages] = await Promise.all([
		listAhcBillDocuments(),
		getAhcSlotUtilisation(),
		listAhcAgentMessageLog(),
	]);
	const kpis = computeKpis(cases);
	const eligible = cases.filter((c) => c.isEligible);
	const completed = eligible.filter((c) => c.isCompleted);

	const escalationLadder = ESCALATION_LADDER.map((step) => ({
		level: step.level,
		label: ESCALATION_LABEL[step.level],
		ownerRole: step.ownerRole,
		statutoryOnly: step.statutoryOnly,
		triggerDate: addDays(windowStart, step.offsetDays),
		triggered: demoDate >= addDays(windowStart, step.offsetDays),
		open: kpis.openEscalations[step.level],
	}));

	const count = <T>(items: T[], key: (t: T) => string) => {
		const m = new Map<string, number>();
		for (const i of items) m.set(key(i), (m.get(key(i)) ?? 0) + 1);
		return [...m.entries()].map(([name, value]) => ({ name, value }));
	};

	const openBookable = eligible.filter((c) => !c.isCompleted);
	const exceptionBills = bills.filter((b) => b.status === "EXCEPTION");
	const spouseEligible = cases.filter(
		(c) => c.isEligible && c.spouseEligible,
	);

	// Outreach per day: invites vs nudges.
	const outreachByDay = new Map<
		string,
		{ invites: number; nudges: number }
	>();
	for (const m of messages) {
		const day = iso(m.createdAt);
		const row = outreachByDay.get(day) ?? { invites: 0, nudges: 0 };
		if (m.template.includes("NUDGE")) row.nudges += 1;
		else row.invites += 1;
		outreachByDay.set(day, row);
	}
	const outreach = [...outreachByDay.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([date, v]) => ({ date, ...v }));
	const channelMix = count(messages, (m) =>
		m.channel === "WHATSAPP" ? "WhatsApp" : "Email",
	);

	return {
		cycle: { demoDate, windowStart, windowEnd },
		kpis,
		funnel: {
			eligible: kpis.eligible,
			invited: kpis.invited,
			booked: kpis.booked,
			completed: kpis.completed,
		},
		timeToRecord: computeTimeToRecord(
			completed
				.filter((c) => c.recordedOn)
				.map((c) => ({
					performedOn: c.performedOn,
					recordedOn: c.recordedOn as string,
				})),
		),
		exceptions: {
			open: exceptionBills.length,
			total: bills.length,
			rate: bills.length === 0 ? 0 : exceptionBills.length / bills.length,
		},
		statutory40: {
			completed: kpis.statutory40Completed,
			open: kpis.statutory40Eligible - kpis.statutory40Completed,
		},
		spouse: {
			eligible: spouseEligible.length,
			booked: spouseEligible.filter((c) => c.spouseBooked).length,
		},
		deliveryMode: count(
			eligible.filter((c) => c.deliveryMode),
			(c) => (c.deliveryMode ?? "").replaceAll("_", " "),
		),
		notBookedByReason: count(
			openBookable.filter((c) => !c.isBooked),
			(c) => ELIGIBILITY_LABEL[c.eligibilityRule] ?? "Other",
		),
		bookingsOverTime: dailySeries(
			cases.flatMap((c) => (c.bookedOn ? [c.bookedOn] : [])),
			windowStart,
			demoDate,
		),
		slotUtilisation: utilisation,
		outreach,
		channelMix,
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
		businessUnitRollup: rollupBy(cases, (c) => c.businessUnit),
		locationRollup: rollupBy(cases, (c) => c.location),
	};
}

/** Why someone is eligible, in plain words (rule codes never reach the UI). */
const ELIGIBILITY_LABEL: Record<string, string> = {
	Rule_A_Age_40_Plus: "Aged 40 or over",
	Rule_B_Hazardous_Role: "Hazardous role",
	Rule_C_Tenure_12M_Plus: "Standard (12+ months)",
};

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
			highestStage: c.escalations.at(-1)
				? ESCALATION_LABEL[c.escalations.at(-1) as EscalationLevel]
				: null,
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
