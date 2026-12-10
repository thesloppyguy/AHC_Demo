import { ORPCError } from "@orpc/server";
import { config } from "@repo/config";
import {
	getAhcCallLogById,
	listAhcCallLogs,
	type AhcCallLogSource,
	type AhcCallLogStatus,
} from "@repo/database";
import { getSignedUrl } from "@repo/storage";

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

function transcriptTurns(transcript: unknown) {
	if (!Array.isArray(transcript)) return [];
	return transcript.map((item) => {
		const row = (item ?? {}) as Record<string, unknown>;
		return {
			id: typeof row.id === "string" ? row.id : null,
			role: typeof row.role === "string" ? row.role : "unknown",
			content: typeof row.content === "string" ? row.content : "",
			createdAt:
				typeof row.createdAt === "string" ? row.createdAt : null,
		};
	});
}

function callLogListItem(
	row: Awaited<ReturnType<typeof listAhcCallLogs>>["rows"][number],
) {
	return {
		id: row.id,
		roomName: row.roomName,
		source: row.source,
		status: row.status,
		businessEmployeeId: row.businessEmployeeId,
		employeeName:
			row.employeeName ?? row.employee?.username ?? null,
		phoneE164: row.phoneE164,
		recordingStatus: row.recordingStatus,
		hasRecording: Boolean(row.recordingKey && row.recordingBucket),
		hasTranscript: Array.isArray(row.transcript)
			? row.transcript.length > 0
			: Boolean(row.transcript),
		startedAt: iso(row.startedAt),
		endedAt: iso(row.endedAt),
		durationSeconds: row.durationSeconds,
		createdBy: row.createdBy,
		employee: row.employee
			? {
					employeeId: row.employee.employeeId,
					username: row.employee.username,
					email: row.employee.email,
					ic: row.employee.ic,
				}
			: null,
	};
}

export async function listCallLogs(input: {
	page?: number;
	pageSize?: number;
	source?: AhcCallLogSource | "ALL";
	status?: AhcCallLogStatus | "ALL";
	search?: string;
}) {
	const result = await listAhcCallLogs(input);
	return {
		total: result.total,
		page: result.page,
		pageSize: result.pageSize,
		rows: result.rows.map(callLogListItem),
	};
}

export async function getCallLog(id: string) {
	const row = await getAhcCallLogById(id);
	if (!row) {
		throw new ORPCError("NOT_FOUND", { message: "Call log not found" });
	}

	let recordingUrl: string | null = null;
	if (row.recordingKey && row.recordingBucket) {
		try {
			recordingUrl = await getSignedUrl(row.recordingKey, {
				bucket:
					row.recordingBucket ||
					config.storage.bucketNames.recordings,
				expiresIn: 60 * 30,
			});
		} catch {
			recordingUrl = null;
		}
	}

	return {
		...callLogListItem(row),
		recordingKey: row.recordingKey,
		recordingBucket: row.recordingBucket,
		egressId: row.egressId,
		recordingUrl,
		transcript: transcriptTurns(row.transcript),
		detail: row.detail,
		createdAt: iso(row.createdAt),
		updatedAt: iso(row.updatedAt),
	};
}
