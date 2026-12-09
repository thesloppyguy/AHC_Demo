import { ORPCError } from "@orpc/server";
import {
	createAhcOutboundQueueItem,
	findActiveOutboundQueueItem,
	getAhcEmployeeDetail,
	getAhcOutboundQueueItem,
	listAhcOutboundQueue,
	type OutboundQueueStatus,
	setAhcOutboundQueueStatus,
} from "@repo/database";
import { removeOutboundCallJob } from "@repo/queue";

const iso = (d: Date | null | undefined) =>
	d ? d.toISOString() : null;

function ageFromDob(dob: Date, asOf = new Date()) {
	let age = asOf.getUTCFullYear() - dob.getUTCFullYear();
	const month = asOf.getUTCMonth() - dob.getUTCMonth();
	if (month < 0 || (month === 0 && asOf.getUTCDate() < dob.getUTCDate())) {
		age -= 1;
	}
	return age;
}

function monthsBetween(from: Date, to: Date) {
	const fromIso = from.toISOString().slice(0, 10);
	const toIso = to.toISOString().slice(0, 10);
	const [fy, fm, fd] = fromIso.split("-").map(Number);
	const [ty, tm, td] = toIso.split("-").map(Number);
	let months = (ty - fy) * 12 + (tm - fm);
	if ((td ?? 0) < (fd ?? 0)) months -= 1;
	return months;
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
	const result = await listAhcOutboundQueue(input);
	return {
		...result,
		rows: result.rows.map(queueItemView),
	};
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
	const lastCheckup = employee.appointments[0]?.ahcDoneOn ?? null;
	const coolingDown =
		lastCheckup !== null && monthsBetween(lastCheckup, new Date()) < 12;
	const tenureMonths = monthsBetween(employee.dateOfHiring, new Date());

	let reason = "MANUAL";
	if (!input.force) {
		const eligible =
			(age >= 40 && !coolingDown) ||
			(tenureMonths >= 12 && !coolingDown);
		if (!eligible) {
			throw new ORPCError("BAD_REQUEST", {
				message: coolingDown
					? "Employee is in 12-month AHC cooldown"
					: "Employee does not meet outreach eligibility (use force to override)",
			});
		}
		reason =
			age >= 40 && !coolingDown
				? "Rule_A_Age_40_Plus"
				: "Rule_C_Tenure_12M_Plus";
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
