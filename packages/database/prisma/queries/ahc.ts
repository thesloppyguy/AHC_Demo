import {
	networkForPartner,
	paymentModeFor,
} from "../../../api/modules/ahc/lib/providers";
import { db } from "../client";

/** Full case rows for the rules engine: employees with booking and completion state. */
export async function getAhcEmployeesWithState() {
	return await db.ahcEmployee.findMany({
		orderBy: { employeeId: "asc" },
		include: {
			appointments: {
				select: {
					status: true,
					provider: true,
					subject: true,
					deliveryMode: true,
					createdAt: true,
				},
			},
			completions: {
				orderBy: { createdAt: "desc" },
				take: 1,
				select: {
					source: true,
					humanTouch: true,
					provider: true,
					performedOn: true,
					completedOn: true,
				},
			},
			agentMessages: {
				select: {
					id: true,
					template: true,
					channel: true,
					createdAt: true,
				},
			},
		},
	});
}

export async function getAhcCycle() {
	return await db.ahcCycle.findFirst({ orderBy: { createdAt: "desc" } });
}

export async function setAhcDemoDate(demoDate: Date) {
	const cycle = await getAhcCycle();
	if (!cycle) return null;
	return await db.ahcCycle.update({
		where: { id: cycle.id },
		data: { demoDate },
	});
}

export async function markAhcEmployeeCompleted({
	employeeId,
	source,
	provider,
	humanTouch,
	completedOn,
}: {
	employeeId: string;
	source: string;
	provider: string | null;
	humanTouch: boolean;
	completedOn: Date;
}) {
	return await db.$transaction([
		db.ahcCompletionEvent.create({
			data: { employeeId, source, provider, humanTouch, completedOn },
		}),
		db.ahcEmployee.update({
			where: { id: employeeId },
			data: { completionStatus: "COMPLETED" },
		}),
	]);
}

export async function countAhcAgentMessagesSince({
	employeeId,
	since,
}: {
	employeeId: string;
	since: Date;
}) {
	return await db.ahcAgentMessage.count({
		where: { employeeId, createdAt: { gte: since } },
	});
}

export async function createAhcAgentMessage(data: {
	employeeId: string;
	channel: string;
	template: string;
	body: string;
	status: string;
}) {
	return await db.ahcAgentMessage.create({ data });
}

export async function getAhcOpenSlotsInCity({
	city,
	fromDate,
	limit,
}: {
	city: string;
	fromDate: Date;
	limit: number;
}) {
	const slots = await db.ahcSlot.findMany({
		where: { city, isOpen: true, slotDate: { gte: fromDate } },
		orderBy: [{ slotDate: "asc" }, { slotStart: "asc" }],
		take: 200,
	});
	return slots.filter((s) => s.bookedCount < s.capacity).slice(0, limit);
}

export async function getAhcCampPlans() {
	return await db.ahcCampPlan.findMany({
		orderBy: { pendingHeadcount: "desc" },
	});
}

export async function setAhcCampPlanStatus(id: string, status: string) {
	return await db.ahcCampPlan.update({ where: { id }, data: { status } });
}

export async function createAhcBillDocument(data: {
	employeeId: string | null;
	provider: string | null;
	billDate: Date | null;
	patientName: string | null;
	amount: number | null;
	confidence: number;
	status: string;
	rawText: string;
}) {
	return await db.ahcBillDocument.create({ data });
}

export async function createAhcAuditLog(data: {
	actor: string;
	action: string;
	subject?: string | null;
	detail?: object;
}) {
	return await db.ahcAuditLog.create({
		data: {
			actor: data.actor,
			action: data.action,
			subject: data.subject ?? null,
			detail: data.detail ?? undefined,
		},
	});
}

export async function listAhcAuditLog(limit: number) {
	return await db.ahcAuditLog.findMany({
		orderBy: { createdAt: "desc" },
		take: limit,
	});
}

// ---------------------------------------------------------------------------
// Per-employee views, scheduling and camp demand
// ---------------------------------------------------------------------------

const ACTIVE_APPOINTMENT_STATUSES = [
	"CONFIRMED",
	"PENDING_SLOT_CONFIRMATION",
	"PENDING_EMPLOYEE_ACTION",
	"RESCHEDULE_REQUESTED",
];

const employeeDetailInclude = {
	appointments: { orderBy: { createdAt: "desc" as const } },
	checkups: { orderBy: { performedOn: "desc" as const } },
	campRequests: { orderBy: { createdAt: "desc" as const } },
	completions: { orderBy: { createdAt: "desc" as const }, take: 1 },
};

export async function getAhcEmployeeDetailByEmail(email: string) {
	return await db.ahcEmployee.findFirst({
		where: { email: { equals: email.trim(), mode: "insensitive" } },
		include: employeeDetailInclude,
	});
}

export async function getAhcEmployeeDetail(employeeId: string) {
	return await db.ahcEmployee.findUnique({
		where: { employeeId },
		include: employeeDetailInclude,
	});
}

export async function getAhcOpenSlotsAtCenters({
	centerIds,
	fromDate,
	limitPerCenter,
}: {
	centerIds: string[];
	fromDate: Date;
	limitPerCenter: number;
}) {
	const slots = await db.ahcSlot.findMany({
		where: {
			centerId: { in: centerIds },
			isOpen: true,
			slotDate: { gte: fromDate },
		},
		orderBy: [{ slotDate: "asc" }, { slotStart: "asc" }],
	});
	const byCenter = new Map<string, typeof slots>();
	for (const s of slots) {
		if (s.bookedCount >= s.capacity) continue;
		const list = byCenter.get(s.centerId) ?? [];
		if (list.length < limitPerCenter) list.push(s);
		byCenter.set(s.centerId, list);
	}
	return byCenter;
}

export async function setAhcEmployeeLocation(
	employeeId: string,
	data: { address: string; locality: string },
) {
	return await db.ahcEmployee.update({ where: { employeeId }, data });
}

/** Releases the slot held by an appointment, if any. */
async function releaseSlot(
	tx: Pick<typeof db, "ahcSlot">,
	slotId: string | null,
) {
	if (!slotId) return;
	await tx.ahcSlot.updateMany({
		where: { id: slotId, bookedCount: { gt: 0 } },
		data: { bookedCount: { decrement: 1 } },
	});
}

/**
 * Books a slot for an employee. Any active appointment is cancelled first
 * (this makes it a reschedule) and any open camp request is withdrawn.
 */
export async function scheduleAhcAppointment({
	employeeId,
	slotId,
	bookedBy,
	subject = "EMPLOYEE",
}: {
	employeeId: string;
	slotId: string;
	bookedBy: "HUMAN" | "AGENT" | "ADMIN";
	subject?: "EMPLOYEE" | "SPOUSE";
}) {
	return await db.$transaction(async (tx) => {
		const slot = await tx.ahcSlot.findUnique({ where: { id: slotId } });
		if (!slot || !slot.isOpen || slot.bookedCount >= slot.capacity) {
			throw new Error("That slot is no longer available.");
		}
		const employee = await tx.ahcEmployee.findUnique({
			where: { employeeId },
		});
		if (!employee) throw new Error("Employee not found.");

		const active = await tx.ahcAppointment.findMany({
			where: {
				employeeId,
				subject,
				status: { in: ACTIVE_APPOINTMENT_STATUSES },
			},
		});
		for (const a of active) {
			await tx.ahcAppointment.update({
				where: { id: a.id },
				data: { status: "CANCELLED" },
			});
			await releaseSlot(tx, a.slotId);
		}
		if (subject === "EMPLOYEE") {
			await tx.ahcCampRequest.updateMany({
				where: { employeeId, status: "OPEN" },
				data: { status: "CANCELLED" },
			});
		}
		await tx.ahcSlot.update({
			where: { id: slotId },
			data: { bookedCount: { increment: 1 } },
		});
		const network = networkForPartner(slot.diagnosticPartner);
		return await tx.ahcAppointment.create({
			data: {
				employeeId,
				subject,
				provider: slot.diagnosticPartner,
				providerNetwork: network,
				paymentMode: paymentModeFor(network),
				slotId,
				slotStart: slot.slotStart,
				appointmentDate: slot.slotDate,
				deliveryMode:
					subject === "SPOUSE"
						? "Center_Visit"
						: (employee.deliveryMode ?? "Center_Visit"),
				status: "CONFIRMED",
				bookedBy,
				isCamp: false,
			},
		});
	});
}

export async function cancelAhcAppointment(
	employeeId: string,
	subject: "EMPLOYEE" | "SPOUSE" = "EMPLOYEE",
) {
	return await db.$transaction(async (tx) => {
		const active = await tx.ahcAppointment.findMany({
			where: {
				employeeId,
				subject,
				status: { in: ACTIVE_APPOINTMENT_STATUSES },
			},
		});
		for (const a of active) {
			await tx.ahcAppointment.update({
				where: { id: a.id },
				data: { status: "CANCELLED" },
			});
			await releaseSlot(tx, a.slotId);
		}
		if (subject === "EMPLOYEE") {
			await tx.ahcCampRequest.updateMany({
				where: { employeeId, status: "OPEN" },
				data: { status: "CANCELLED" },
			});
		}
		return { cancelled: active.length };
	});
}

/** Opts the employee for an area camp (cancels any centre booking). */
export async function requestAhcCamp({
	employeeId,
	city,
	locality,
}: {
	employeeId: string;
	city: string;
	locality: string;
}) {
	return await db.$transaction(async (tx) => {
		const active = await tx.ahcAppointment.findMany({
			where: {
				employeeId,
				subject: "EMPLOYEE",
				status: { in: ACTIVE_APPOINTMENT_STATUSES },
			},
		});
		for (const a of active) {
			await tx.ahcAppointment.update({
				where: { id: a.id },
				data: { status: "CANCELLED" },
			});
			await releaseSlot(tx, a.slotId);
		}
		await tx.ahcCampRequest.updateMany({
			where: { employeeId, status: "OPEN" },
			data: { status: "CANCELLED" },
		});
		return await tx.ahcCampRequest.create({
			data: { employeeId, city, locality },
		});
	});
}

/** Open camp requests grouped by city and locality. */
export async function getAhcCampDemand() {
	const rows = await db.ahcCampRequest.groupBy({
		by: ["city", "locality"],
		where: { status: "OPEN" },
		_count: { _all: true },
	});
	return rows.map((r) => ({
		city: r.city,
		locality: r.locality,
		count: r._count._all,
	}));
}

export async function getAhcOpenCampRequests() {
	return await db.ahcCampRequest.findMany({ where: { status: "OPEN" } });
}

/** Every employee with the relations the people list needs. */
export async function getAhcPeople() {
	return await db.ahcEmployee.findMany({
		orderBy: { employeeId: "asc" },
		include: {
			appointments: { orderBy: { createdAt: "desc" } },
			campRequests: { where: { status: "OPEN" } },
			checkups: { orderBy: { performedOn: "desc" } },
			completions: { orderBy: { createdAt: "desc" }, take: 1 },
		},
	});
}

// ---------------------------------------------------------------------------
// Dashboard aggregates, exception queue, escalations, camp plans
// ---------------------------------------------------------------------------

/** Capacity and booked seats per centre and day (for the utilisation heatmap). */
export async function getAhcSlotUtilisation() {
	const rows = await db.ahcSlot.groupBy({
		by: ["diagnosticPartner", "city", "slotDate"],
		_sum: { capacity: true, bookedCount: true },
		orderBy: [{ diagnosticPartner: "asc" }, { slotDate: "asc" }],
	});
	return rows.map((r) => ({
		centre: r.diagnosticPartner,
		city: r.city,
		date: r.slotDate.toISOString().slice(0, 10),
		capacity: r._sum.capacity ?? 0,
		booked: r._sum.bookedCount ?? 0,
	}));
}

export async function listAhcBillDocuments(status?: string) {
	return await db.ahcBillDocument.findMany({
		where: status ? { status } : undefined,
		orderBy: { createdAt: "desc" },
		include: {
			employee: {
				select: {
					employeeId: true,
					fullName: true,
					city: true,
					ic: true,
				},
			},
		},
	});
}

export async function getAhcBillDocument(id: string) {
	return await db.ahcBillDocument.findUnique({
		where: { id },
		include: { employee: true },
	});
}

export async function setAhcBillStatus(
	id: string,
	data: { status: string; employeeId?: string | null },
) {
	return await db.ahcBillDocument.update({ where: { id }, data });
}

export async function getAhcEmployeeIdByName(fullName: string) {
	return await db.ahcEmployee.findFirst({
		where: { fullName: { equals: fullName, mode: "insensitive" } },
		select: { employeeId: true },
	});
}

/** Open escalations with the employee, most senior stage first. */
export async function listAhcOpenEscalations() {
	return await db.ahcEscalation.findMany({
		where: { resolvedAt: null, employee: { completionStatus: "OPEN" } },
		orderBy: [{ level: "desc" }, { triggeredOn: "asc" }],
		include: {
			employee: {
				select: {
					employeeId: true,
					fullName: true,
					age: true,
					city: true,
					ic: true,
					hrbpName: true,
					isStatutory40Plus: true,
				},
			},
		},
	});
}

/** Every invite and nudge with its send time (for the outreach timeline). */
export async function listAhcAgentMessageLog() {
	return await db.ahcAgentMessage.findMany({
		orderBy: { createdAt: "asc" },
		select: { template: true, channel: true, createdAt: true },
	});
}

/** Records the employee's consent to share the report with their doctor on the active appointment. */
export async function setAhcDoctorShareConsent(
	employeeId: string,
	consent: "GRANTED" | "DENIED",
	subject: "EMPLOYEE" | "SPOUSE" = "EMPLOYEE",
) {
	const active = await db.ahcAppointment.findFirst({
		where: {
			employeeId,
			subject,
			status: { in: ACTIVE_APPOINTMENT_STATUSES },
		},
		orderBy: { createdAt: "desc" },
	});
	if (!active) return null;
	return await db.ahcAppointment.update({
		where: { id: active.id },
		data: { doctorShareConsent: consent },
	});
}
