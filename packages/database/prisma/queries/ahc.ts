import { db } from "../client";

/** Full case rows for the rules engine: employees with booking and completion state. */
export async function getAhcEmployeesWithState() {
	return await db.ahcEmployee.findMany({
		orderBy: { employeeId: "asc" },
		include: {
			appointments: { select: { status: true, provider: true } },
			completions: {
				orderBy: { createdAt: "desc" },
				take: 1,
				select: { source: true, humanTouch: true, provider: true },
			},
			agentMessages: { select: { id: true } },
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
	return await db.ahcEmployee.findUnique({
		where: { email },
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
}: {
	employeeId: string;
	slotId: string;
	bookedBy: "HUMAN" | "AGENT" | "ADMIN";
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
		await tx.ahcSlot.update({
			where: { id: slotId },
			data: { bookedCount: { increment: 1 } },
		});
		return await tx.ahcAppointment.create({
			data: {
				employeeId,
				subject: "EMPLOYEE",
				provider: slot.diagnosticPartner,
				slotId,
				slotStart: slot.slotStart,
				appointmentDate: slot.slotDate,
				deliveryMode: employee.deliveryMode ?? "Center_Visit",
				status: "CONFIRMED",
				bookedBy,
				isCamp: false,
			},
		});
	});
}

export async function cancelAhcAppointment(employeeId: string) {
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
