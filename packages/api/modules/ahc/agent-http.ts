import { timingSafeEqual } from "node:crypto";
import {
	createAhcAuditLog,
	finalizeAhcCallLog,
	getAhcCallLogById,
	getAhcCallLogByRoomName,
	updateAhcCallLogRecording,
	upsertAhcVoiceStatus,
} from "@repo/database";
import { z } from "zod";
import { getPerson } from "./people";

/**
 * Bearer-auth HTTP tools for the LiveKit voice agent (service-to-service).
 * Auth: `Authorization: Bearer $AHC_AGENT_API_KEY`.
 */

const FAQ = {
	cost: "AHC history is synced from MyHealth. Cost and network rules will return once scheduling is re-enabled.",
	camps: "Camp planning is not available in the employee-master phase.",
	privacy:
		"The assistant only handles employee master fields and AHC history (date, hospital, city, source). It never sees clinical results.",
	scheduling:
		"Scheduling is not available in the employee-master phase. Ask HR or use My Health for synced history.",
	eligibility:
		"Eligibility rules are not computed in the employee-master phase. Use get_appointment_details for the employee's profile and history.",
} as const;

const topicSchema = z.enum(
	Object.keys(FAQ) as [keyof typeof FAQ, ...(keyof typeof FAQ)[]],
);

const dateString = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
	.nullable()
	.optional();

const updateSchema = z.object({
	employeeId: z.string().min(1),
	booked: z.boolean().nullable().optional(),
	bookingDate: dateString,
	bookingProvider: z.string().nullable().optional(),
	completed: z.boolean().nullable().optional(),
	completionDate: dateString,
	completionProvider: z.string().nullable().optional(),
	pendingActions: z.string().nullable().optional(),
	notes: z.string().nullable().optional(),
});

const recordingUpdateSchema = z.object({
	callLogId: z.string().min(1).optional(),
	roomName: z.string().min(1).optional(),
	egressId: z.string().nullable().optional(),
	recordingKey: z.string().nullable().optional(),
	recordingBucket: z.string().nullable().optional(),
	recordingStatus: z
		.enum(["PENDING", "RECORDING", "READY", "FAILED", "SKIPPED"])
		.optional(),
	detail: z.unknown().optional(),
});

const finalizeCallSchema = z.object({
	callLogId: z.string().min(1).optional(),
	roomName: z.string().min(1).optional(),
	status: z.enum(["COMPLETED", "FAILED"]).default("COMPLETED"),
	transcript: z.unknown().optional(),
	durationSeconds: z.number().int().nonnegative().nullable().optional(),
	recordingStatus: z
		.enum(["PENDING", "RECORDING", "READY", "FAILED", "SKIPPED"])
		.optional(),
	detail: z.unknown().optional(),
});

async function resolveCallLog(input: {
	callLogId?: string;
	roomName?: string;
}) {
	if (input.callLogId) {
		const byId = await getAhcCallLogById(input.callLogId);
		if (byId) return byId;
	}
	if (input.roomName) {
		return await getAhcCallLogByRoomName(input.roomName);
	}
	return null;
}

function authorized(req: Request) {
	const key = process.env.AHC_AGENT_API_KEY;
	if (!key) return false;
	const given =
		req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
	const a = Buffer.from(given);
	const b = Buffer.from(key);
	return a.length === b.length && timingSafeEqual(a, b);
}

function json(data: unknown, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "content-type": "application/json" },
	});
}

function parseDate(value: string | null | undefined) {
	if (!value) return null;
	const d = new Date(`${value}T00:00:00.000Z`);
	return Number.isNaN(d.getTime()) ? null : d;
}

async function readJson(req: Request) {
	try {
		return await req.json();
	} catch {
		return null;
	}
}

async function getAppointmentDetails(employeeId: string) {
	const person = await getPerson(employeeId);
	if (!person) {
		throw new Error("No AHC record for that employeeId.");
	}
	return {
		fullName: person.fullName,
		employeeId: person.employeeId,
		ic: person.ic,
		icDescription: person.icDescription,
		businessUnit: person.businessUnitDescription,
		baseLocation: person.baseLocationDescription,
		hrmanagerName: person.hrmanagerName,
		lastCheckupDate: person.lastCheckupDate,
		latestAppointment: person.latestAppointment,
		history: person.history,
		voiceStatus: person.voiceStatus,
	};
}

export async function handleAhcAgentApi(req: Request): Promise<Response> {
	if (!authorized(req)) {
		return json({ error: "Unauthorized" }, 401);
	}

	const url = new URL(req.url);
	const path = url.pathname.replace(/\/+$/, "");

	if (req.method === "POST" && path.endsWith("/get-ahc-info")) {
		const body = await readJson(req);
		const parsed = topicSchema.safeParse(
			(body as { topic?: unknown } | null)?.topic,
		);
		if (!parsed.success) {
			return json(
				{
					error: `topic must be one of: ${Object.keys(FAQ).join(", ")}`,
				},
				400,
			);
		}
		return json({ topic: parsed.data, answer: FAQ[parsed.data] });
	}

	if (req.method === "POST" && path.endsWith("/get-appointment-details")) {
		const body = await readJson(req);
		const employeeId = String(
			(body as { employeeId?: unknown } | null)?.employeeId ?? "",
		).trim();
		if (!employeeId) {
			return json({ error: "employeeId is required" }, 400);
		}
		try {
			return json(await getAppointmentDetails(employeeId));
		} catch (e) {
			return json(
				{ error: e instanceof Error ? e.message : "Request failed" },
				404,
			);
		}
	}

	if (req.method === "POST" && path.endsWith("/update-appointment-status")) {
		const body = await readJson(req);
		const parsed = updateSchema.safeParse(body);
		if (!parsed.success) {
			return json(
				{ error: parsed.error.issues[0]?.message ?? "Invalid body" },
				400,
			);
		}

		const input = parsed.data;
		const result = await upsertAhcVoiceStatus(input.employeeId, {
			booked: input.booked,
			bookingDate: parseDate(input.bookingDate),
			bookingProvider: input.bookingProvider,
			completed: input.completed,
			completionDate: parseDate(input.completionDate),
			completionProvider: input.completionProvider,
			pendingActions: input.pendingActions,
			notes: input.notes,
		});

		if (!result) {
			return json({ error: "No AHC record for that employeeId." }, 404);
		}

		await createAhcAuditLog({
			actor: "voice-agent",
			action: "VOICE_STATUS_UPDATE",
			subject: input.employeeId,
			detail: input,
		});

		const details = await getAppointmentDetails(input.employeeId);
		return json({
			ok: true,
			message: "Record updated",
			voiceStatus: details.voiceStatus,
			lastCheckupDate: details.lastCheckupDate,
			latestAppointment: details.latestAppointment,
		});
	}

	if (req.method === "POST" && path.endsWith("/update-call-recording")) {
		const body = await readJson(req);
		const parsed = recordingUpdateSchema.safeParse(body);
		if (!parsed.success) {
			return json(
				{ error: parsed.error.issues[0]?.message ?? "Invalid body" },
				400,
			);
		}
		if (!(parsed.data.callLogId || parsed.data.roomName)) {
			return json(
				{ error: "callLogId or roomName is required" },
				400,
			);
		}

		const existing = await resolveCallLog(parsed.data);
		if (!existing) {
			return json({ error: "Call log not found" }, 404);
		}

		const recordingStatus =
			parsed.data.recordingStatus ?? "RECORDING";
		const updated = await updateAhcCallLogRecording(existing.id, {
			egressId: parsed.data.egressId,
			recordingKey: parsed.data.recordingKey,
			recordingBucket: parsed.data.recordingBucket,
			recordingStatus,
			status:
				recordingStatus === "FAILED" ? "FAILED" : "IN_PROGRESS",
			detail: parsed.data.detail,
		});

		await createAhcAuditLog({
			actor: "voice-agent",
			action:
				recordingStatus === "RECORDING"
					? "CALL_RECORDING_STARTED"
					: "CALL_RECORDING_UPDATE",
			subject: existing.businessEmployeeId ?? existing.roomName,
			detail: {
				callLogId: updated.id,
				egressId: updated.egressId,
				recordingKey: updated.recordingKey,
				recordingStatus,
			},
		});

		return json({ ok: true, callLogId: updated.id });
	}

	if (req.method === "POST" && path.endsWith("/finalize-call-log")) {
		const body = await readJson(req);
		const parsed = finalizeCallSchema.safeParse(body);
		if (!parsed.success) {
			return json(
				{ error: parsed.error.issues[0]?.message ?? "Invalid body" },
				400,
			);
		}
		if (!(parsed.data.callLogId || parsed.data.roomName)) {
			return json(
				{ error: "callLogId or roomName is required" },
				400,
			);
		}

		const existing = await resolveCallLog(parsed.data);
		if (!existing) {
			return json({ error: "Call log not found" }, 404);
		}

		const recordingStatus =
			parsed.data.recordingStatus ??
			(existing.egressId || existing.recordingKey
				? "READY"
				: existing.recordingStatus === "SKIPPED"
					? "SKIPPED"
					: existing.recordingStatus);

		const updated = await finalizeAhcCallLog(existing.id, {
			status: parsed.data.status,
			transcript: parsed.data.transcript,
			durationSeconds: parsed.data.durationSeconds,
			recordingStatus:
				recordingStatus as
					| "PENDING"
					| "RECORDING"
					| "READY"
					| "FAILED"
					| "SKIPPED",
			detail: parsed.data.detail,
		});

		await createAhcAuditLog({
			actor: "voice-agent",
			action: "CALL_LOG_FINALIZED",
			subject: existing.businessEmployeeId ?? existing.roomName,
			detail: {
				callLogId: updated.id,
				status: updated.status,
				recordingStatus: updated.recordingStatus,
				transcriptTurns: Array.isArray(parsed.data.transcript)
					? parsed.data.transcript.length
					: null,
				durationSeconds: updated.durationSeconds,
			},
		});

		return json({ ok: true, callLogId: updated.id });
	}

	return json({ error: "Not found" }, 404);
}
