import { ORPCError, type } from "@orpc/server";
import { createAhcAuditLog, createAhcCallLog } from "@repo/database";
import { normalizePhoneNumber, outboundAgentName } from "@repo/queue";
import {
	AccessToken,
	AgentDispatchClient,
	RoomAgentDispatch,
	RoomConfiguration,
	RoomServiceClient,
	type VideoGrant,
} from "livekit-server-sdk";
import { protectedProcedure } from "../../orpc/procedures";
import { getPersonByEmail } from "./people";

function requireLiveKitConfig() {
	const url = process.env.LIVEKIT_URL?.trim();
	const apiKey = process.env.LIVEKIT_API_KEY?.trim();
	const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();
	if (!(url && apiKey && apiSecret)) {
		throw new ORPCError("INTERNAL_SERVER_ERROR", {
			message: "LiveKit is not configured on the server.",
		});
	}
	return { url, apiKey, apiSecret };
}

function livekitHttpUrl(url: string) {
	return url.replace(/^wss:/i, "https:").replace(/^ws:/i, "http:");
}

export const voiceToken = protectedProcedure
	.route({
		method: "POST",
		path: "/ahc/voice/token",
		tags: ["AHC"],
		summary: "LiveKit join token for the AHC helper voice agent",
	})
	.handler(async ({ context }) => {
		const { url, apiKey, apiSecret } = requireLiveKitConfig();
		const agentName = outboundAgentName();

		const me = await getPersonByEmail(context.user.email);
		const roomName = `ahc-helper-${context.user.id}-${Date.now().toString(36)}`;
		const fullName = me?.fullName ?? context.user.name ?? "";

		const callLog = await createAhcCallLog({
			roomName,
			source: "WEB",
			businessEmployeeId: me?.employeeId ?? null,
			employeeName: fullName || null,
			createdBy: context.user.email,
			detail: { agentName, userId: context.user.id },
		});

		const baseMetadata = {
			agent: "helper",
			userId: context.user.id,
			email: context.user.email,
			name: context.user.name,
			employeeId: me?.employeeId ?? null,
			call_log_id: callLog.id,
			callLogId: callLog.id,
		};
		const metadata = JSON.stringify({
			...baseMetadata,
			first_name: fullName.trim().split(/\s+/)[0] ?? "",
			address: me?.baseLocationDescription ?? null,
			employee_id: me?.employeeId ?? null,
		});

		const at = new AccessToken(apiKey, apiSecret, {
			identity: context.user.id,
			name: context.user.name,
			metadata: JSON.stringify(baseMetadata),
			ttl: "15m",
		});
		const grant: VideoGrant = {
			room: roomName,
			roomJoin: true,
			canPublish: true,
			canSubscribe: true,
			canPublishData: true,
		};
		at.addGrant(grant);
		at.roomConfig = new RoomConfiguration({
			agents: [new RoomAgentDispatch({ agentName, metadata })],
		});

		return {
			serverUrl: url,
			roomName,
			agentName,
			callLogId: callLog.id,
			participantToken: await at.toJwt(),
		};
	});

/**
 * Simulation: dispatch ahc-helper with caller context.
 * The worker dials `phone_number` from job metadata once it joins the room.
 */
export const simulateOutboundCall = protectedProcedure
	.route({
		method: "POST",
		path: "/ahc/voice/simulate-call",
		tags: ["AHC"],
		summary: "Start a simulated outbound AHC call to a phone number",
	})
	.input(
		type<{
			employeeId: string;
			name: string;
			phoneNumber: string;
		}>(),
	)
	.handler(async ({ input, context }) => {
		const employeeId = input.employeeId.trim();
		const name = input.name.trim();
		if (!employeeId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Employee ID is required",
			});
		}
		if (!name) {
			throw new ORPCError("BAD_REQUEST", { message: "Name is required" });
		}

		const countryCode =
			process.env.OUTBOUND_DEFAULT_COUNTRY_CODE?.trim() || "+91";
		const phoneE164 = normalizePhoneNumber(input.phoneNumber, countryCode);
		if (!phoneE164) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Enter a valid phone number (E.164 or local digits)",
			});
		}

		const { url, apiKey, apiSecret } = requireLiveKitConfig();
		const host = livekitHttpUrl(url);
		const agentName = outboundAgentName();
		const roomName = `ahc-sim-${employeeId}-${Date.now().toString(36)}`;
		const firstName = name.split(/\s+/)[0] ?? name;

		const callLog = await createAhcCallLog({
			roomName,
			source: "SIMULATION",
			businessEmployeeId: employeeId,
			employeeName: name,
			phoneE164,
			createdBy: context.user.email,
			detail: { agentName, eligibilityReason: "SIMULATION" },
		});

		const metadata = JSON.stringify({
			agent: "helper",
			employeeId,
			employee_id: employeeId,
			email: null,
			name,
			first_name: firstName,
			phone_number: phoneE164,
			address: null,
			eligibilityReason: "SIMULATION",
			simulatedBy: context.user.email,
			call_log_id: callLog.id,
			callLogId: callLog.id,
		});

		const rooms = new RoomServiceClient(host, apiKey, apiSecret);
		const agents = new AgentDispatchClient(host, apiKey, apiSecret);

		await rooms.createRoom({
			name: roomName,
			emptyTimeout: 15 * 60,
			departureTimeout: 60,
			maxParticipants: 8,
			metadata,
		});

		await agents.createDispatch(roomName, agentName, { metadata });

		await createAhcAuditLog({
			actor: context.user.email,
			action: "VOICE_SIMULATION_CALL",
			subject: employeeId,
			detail: {
				roomName,
				agentName,
				phoneE164,
				name,
				callLogId: callLog.id,
			},
		});

		return {
			roomName,
			agentName,
			phoneE164,
			employeeId,
			name,
			callLogId: callLog.id,
		};
	});
