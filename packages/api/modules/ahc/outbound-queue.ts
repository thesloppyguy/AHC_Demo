import { ORPCError } from "@orpc/server";
import {
	cancelActiveOutboundQueueItems,
	createAhcAuditLog,
	createAhcOutboundQueueItem,
	findActiveOutboundQueueItem,
	getAhcEmployeeDetail,
	getAhcOutboundQueueItem,
	isOutboundConsumptionPaused,
	listActiveOutboundQueueItems,
	listAhcOutboundQueue,
	type OutboundQueueStatus,
	setAhcOutboundQueueStatus,
	setOutboundConsumptionPaused,
} from "@repo/database";
import {
	enqueueOutboundCampaign,
	removeOutboundCallJob,
} from "@repo/queue";
import { evaluateEligibility } from "./lib/rules";

const iso = (d: Date | null | undefined) =>
	d ? d.toISOString() : null;

const isoDate = (d: Date | null | undefined) =>
	d ? d.toISOString().slice(0, 10) : null;

function ageFromDob(dob: Date, asOf = new Date()) {
	let age = asOf.getUTCFullYear() - dob.getUTCFullYear();
	const month = asOf.getUTCMonth() - dob.getUTCMonth();
	if (month < 0 || (month === 0 && asOf.getUTCDate() < dob.getUTCDate())) {
		age -= 1;
	}
	return age;
}

function normalizePhone(phoneNumber: string, countryCode = "+91") {
	const trimmed = phoneNumber.trim();
	if (!trimmed) return null;
	if (trimmed.startsWith("+")) {
		const digits = trimmed.slice(1).replace(/\D/g, "");
		return digits.length >= 8 ? `+${digits}` : null;
	}
	let digits = trimmed.replace(/\D/g, "");
	if (digits.startsWith("0") && digits.length >= 10) digits = digits.slice(1);
	const cc = countryCode.replace(/\D/g, "");
	if (digits.length >= 8 && digits.length <= 12) return `+${cc}${digits}`;
	return digits.length >= 8 ? `+${digits}` : null;
}

function queueItemView(
	row: Awaited<ReturnType<typeof listAhcOutboundQueue>>["rows"][number],
) {
	return {
		id: row.id,
		status: row.status,
		source: row.source,
		phoneE164: row.phoneE164,
		eligibilityReason: row.eligibilityReason,
		scheduledFor: iso(row.scheduledFor),
		attempts: row.attempts,
		lastError: row.lastError,
		createdBy: row.createdBy,
		createdAt: iso(row.createdAt),
		updatedAt: iso(row.updatedAt),
		startedAt: iso(row.startedAt),
		completedAt: iso(row.completedAt),
		employee: {
			employeeId: row.employee.employeeId,
			fullName: row.employee.username,
			email: row.employee.email,
			phoneNumber: row.employee.phoneNumber,
			ic: row.employee.ic,
			icDescription: row.employee.icDescription,
			baseLocationDescription: row.employee.baseLocationDescription,
			businessUnitDescription: row.employee.businessUnitDescription,
		},
	};
}

export async function listOutboundQueue(input: {
	status?: OutboundQueueStatus | "ACTIVE" | "ALL";
	page?: number;
	pageSize?: number;
}) {
	const [result, consumptionPaused] = await Promise.all([
		listAhcOutboundQueue(input),
		isOutboundConsumptionPaused(),
	]);
	return {
		...result,
		consumptionPaused,
		rows: result.rows.map(queueItemView),
	};
}

export async function getOutboundQueueControl() {
	return {
		consumptionPaused: await isOutboundConsumptionPaused(),
	};
}

export async function pauseOutboundQueueConsumption(actorEmail: string) {
	await setOutboundConsumptionPaused(true, actorEmail);
	await createAhcAuditLog({
		actor: actorEmail,
		action: "OUTBOUND_QUEUE_CONSUMPTION_PAUSED",
		subject: "outbound-queue",
	});
	return { consumptionPaused: true };
}

export async function unpauseOutboundQueueConsumption(actorEmail: string) {
	await setOutboundConsumptionPaused(false, actorEmail);
	await createAhcAuditLog({
		actor: actorEmail,
		action: "OUTBOUND_QUEUE_CONSUMPTION_UNPAUSED",
		subject: "outbound-queue",
	});
	return { consumptionPaused: false };
}

/** Cancel every active item and drop any pending dial jobs. */
export async function dequeueAllOutboundQueue(actorEmail: string) {
	const active = await listActiveOutboundQueueItems();
	for (const item of active) {
		await removeOutboundCallJob(item.bullJobId);
	}
	const cancelled = await cancelActiveOutboundQueueItems();
	await createAhcAuditLog({
		actor: actorEmail,
		action: "OUTBOUND_QUEUE_DEQUEUE_ALL",
		subject: "outbound-queue",
		detail: { cancelled },
	});
	return { cancelled };
}

/** Enqueue the campaign job that scans employees and fills the outbound queue. */
export async function enqueueOutboundQueueCampaign(actorEmail: string) {
	const job = await enqueueOutboundCampaign({});
	await createAhcAuditLog({
		actor: actorEmail,
		action: "OUTBOUND_QUEUE_CAMPAIGN_ENQUEUED",
		subject: job.id ?? null,
		detail: { jobId: job.id, source: "outbound-queue-ui" },
	});
	return { jobId: job.id ?? null };
}

export async function addEmployeeToOutboundQueue(input: {
	employeeId: string;
	createdBy?: string;
	force?: boolean;
}) {
	const employee = await getAhcEmployeeDetail(input.employeeId);
	if (!employee) {
		throw new ORPCError("NOT_FOUND", { message: "Employee not found" });
	}

	const existing = await findActiveOutboundQueueItem(employee.id);
	if (existing) {
		throw new ORPCError("CONFLICT", {
			message: `Employee already in queue (${existing.status})`,
		});
	}

	const phoneE164 = normalizePhone(employee.phoneNumber);
	if (!phoneE164) {
		throw new ORPCError("BAD_REQUEST", {
			message: "Employee has no dialable phone number",
		});
	}

	const age = ageFromDob(employee.dateOfBirth);
	const lastCheckupDate = isoDate(employee.appointments[0]?.ahcDoneOn);
	const hireDate = isoDate(employee.dateOfHiring)!;
	const asOf = isoDate(new Date())!;
	const eligibility = evaluateEligibility(
		{ age, hireDate, lastCheckupDate },
		asOf,
	);

	let reason = "MANUAL";
	if (!input.force) {
		if (!eligibility.isEligible) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					eligibility.rule === "Rule_Cooldown_Active"
						? `Employee is within the ${eligibility.gapMonths}-month AHC cycle`
						: eligibility.rule === "Rule_Tenure_Under_11M"
							? "Employee has less than 11 months tenure"
							: "Employee does not meet outreach eligibility (use force to override)",
			});
		}
		reason = eligibility.rule;
	}

	const created = await createAhcOutboundQueueItem({
		employeeId: employee.id,
		phoneE164,
		eligibilityReason: reason,
		source: "MANUAL",
		scheduledFor: null,
		createdBy: input.createdBy ?? null,
	});

	return queueItemView(
		created as Awaited<ReturnType<typeof listAhcOutboundQueue>>["rows"][number],
	);
}

export async function pauseOutboundQueueItem(id: string) {
	const item = await getAhcOutboundQueueItem(id);
	if (!item) throw new ORPCError("NOT_FOUND", { message: "Queue item not found" });
	if (!["PENDING", "DIALING"].includes(item.status)) {
		throw new ORPCError("BAD_REQUEST", {
			message: `Cannot pause item in status ${item.status}`,
		});
	}
	await removeOutboundCallJob(item.bullJobId);
	return setAhcOutboundQueueStatus(id, "PAUSED", { bullJobId: null });
}

export async function unpauseOutboundQueueItem(id: string) {
	const item = await getAhcOutboundQueueItem(id);
	if (!item) throw new ORPCError("NOT_FOUND", { message: "Queue item not found" });
	if (item.status !== "PAUSED") {
		throw new ORPCError("BAD_REQUEST", {
			message: `Cannot unpause item in status ${item.status}`,
		});
	}
	return setAhcOutboundQueueStatus(id, "PENDING", {
		bullJobId: null,
		scheduledFor: null,
		lastError: null,
	});
}

export async function removeOutboundQueueItem(id: string) {
	const item = await getAhcOutboundQueueItem(id);
	if (!item) throw new ORPCError("NOT_FOUND", { message: "Queue item not found" });
	if (["COMPLETED", "CANCELLED"].includes(item.status)) {
		throw new ORPCError("BAD_REQUEST", {
			message: `Item already ${item.status}`,
		});
	}
	await removeOutboundCallJob(item.bullJobId);
	return setAhcOutboundQueueStatus(id, "CANCELLED", {
		bullJobId: null,
		completedAt: new Date(),
	});
}
