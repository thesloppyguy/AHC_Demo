import type { Prisma } from "../generated/client";
import { db } from "../client";

export type AhcCallLogSource = "SIMULATION" | "OUTBOUND" | "WEB";
export type AhcCallLogStatus =
	| "STARTED"
	| "IN_PROGRESS"
	| "COMPLETED"
	| "FAILED";
export type AhcRecordingStatus =
	| "PENDING"
	| "RECORDING"
	| "READY"
	| "FAILED"
	| "SKIPPED";

function asJson(value: unknown): Prisma.InputJsonValue | undefined {
	if (value === undefined) return undefined;
	return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export async function createAhcCallLog(input: {
	roomName: string;
	source: AhcCallLogSource;
	businessEmployeeId?: string | null;
	employeeName?: string | null;
	phoneE164?: string | null;
	createdBy?: string | null;
	detail?: unknown;
}) {
	const businessEmployeeId = input.businessEmployeeId?.trim() || null;
	let employeeId: string | null = null;
	if (businessEmployeeId) {
		const employee = await db.ahcEmployee.findUnique({
			where: { employeeId: businessEmployeeId },
			select: { id: true },
		});
		employeeId = employee?.id ?? null;
	}

	return await db.ahcCallLog.create({
		data: {
			roomName: input.roomName,
			source: input.source,
			employeeId,
			businessEmployeeId,
			employeeName: input.employeeName?.trim() || null,
			phoneE164: input.phoneE164?.trim() || null,
			createdBy: input.createdBy?.trim() || null,
			detail: asJson(input.detail),
			status: "STARTED",
			recordingStatus: "PENDING",
		},
	});
}

export async function getAhcCallLogById(id: string) {
	return await db.ahcCallLog.findUnique({
		where: { id },
		include: {
			employee: {
				select: {
					employeeId: true,
					username: true,
					email: true,
					ic: true,
					icDescription: true,
				},
			},
		},
	});
}

export async function getAhcCallLogByRoomName(roomName: string) {
	return await db.ahcCallLog.findUnique({
		where: { roomName },
	});
}

export async function updateAhcCallLogRecording(
	id: string,
	input: {
		egressId?: string | null;
		recordingKey?: string | null;
		recordingBucket?: string | null;
		recordingStatus?: AhcRecordingStatus;
		status?: AhcCallLogStatus;
		detail?: unknown;
	},
) {
	return await db.ahcCallLog.update({
		where: { id },
		data: {
			egressId: input.egressId === undefined ? undefined : input.egressId,
			recordingKey:
				input.recordingKey === undefined ? undefined : input.recordingKey,
			recordingBucket:
				input.recordingBucket === undefined
					? undefined
					: input.recordingBucket,
			recordingStatus: input.recordingStatus,
			status: input.status,
			detail:
				input.detail === undefined
					? undefined
					: asJson(input.detail),
		},
	});
}

export async function finalizeAhcCallLog(
	id: string,
	input: {
		status: AhcCallLogStatus;
		transcript?: unknown;
		endedAt?: Date;
		durationSeconds?: number | null;
		recordingStatus?: AhcRecordingStatus;
		detail?: unknown;
	},
) {
	return await db.ahcCallLog.update({
		where: { id },
		data: {
			status: input.status,
			transcript:
				input.transcript === undefined
					? undefined
					: asJson(input.transcript),
			endedAt: input.endedAt ?? new Date(),
			durationSeconds:
				input.durationSeconds === undefined
					? undefined
					: input.durationSeconds,
			recordingStatus: input.recordingStatus,
			detail:
				input.detail === undefined
					? undefined
					: asJson(input.detail),
		},
	});
}

export async function listAhcCallLogs({
	page = 1,
	pageSize = 20,
	source,
	status,
	search,
}: {
	page?: number;
	pageSize?: number;
	source?: AhcCallLogSource | "ALL";
	status?: AhcCallLogStatus | "ALL";
	search?: string;
} = {}) {
	const take = Math.min(Math.max(pageSize, 1), 100);
	const skip = (Math.max(page, 1) - 1) * take;
	const q = search?.trim();

	const where: Prisma.AhcCallLogWhereInput = {
		...(source && source !== "ALL" ? { source } : {}),
		...(status && status !== "ALL" ? { status } : {}),
		...(q
			? {
					OR: [
						{ roomName: { contains: q, mode: "insensitive" } },
						{
							businessEmployeeId: {
								contains: q,
								mode: "insensitive",
							},
						},
						{
							employeeName: {
								contains: q,
								mode: "insensitive",
							},
						},
						{ phoneE164: { contains: q, mode: "insensitive" } },
					],
				}
			: {}),
	};

	const [total, rows] = await Promise.all([
		db.ahcCallLog.count({ where }),
		db.ahcCallLog.findMany({
			where,
			orderBy: { startedAt: "desc" },
			skip,
			take,
			include: {
				employee: {
					select: {
						employeeId: true,
						username: true,
						email: true,
						ic: true,
					},
				},
			},
		}),
	]);

	return { total, page: Math.max(page, 1), pageSize: take, rows };
}
