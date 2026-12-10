import { createAhcCallLog } from "@repo/database";
import {
	AgentDispatchClient,
	RoomServiceClient,
} from "livekit-server-sdk";
import {
	livekitApiKey,
	livekitApiSecret,
	livekitHttpUrl,
	outboundAgentName,
} from "./outbound-config";

export type OutboundDialInput = {
	employeeId: string;
	username: string;
	email: string | null;
	phoneE164: string;
	eligibilityReason: string;
	baseLocationDescription?: string | null;
	queueItemId?: string | null;
};

function clients() {
	const host = livekitHttpUrl();
	const key = livekitApiKey();
	const secret = livekitApiSecret();
	return {
		rooms: new RoomServiceClient(host, key, secret),
		agents: new AgentDispatchClient(host, key, secret),
	};
}

/**
 * Create a room and dispatch the AHC agent.
 * The agent dials `phone_number` from job metadata once it joins — do not
 * CreateSIPParticipant here or the callee gets two simultaneous INVITEs
 * (often surfacing as SIP 480 / failed_precondition).
 */
export async function placeOutboundCall(input: OutboundDialInput) {
	const agentName = outboundAgentName();
	const { rooms, agents } = clients();

	const roomName = `ahc-outbound-${input.employeeId}-${Date.now().toString(36)}`;
	const firstName = input.username.trim().split(/\s+/)[0] ?? input.username;

	const callLog = await createAhcCallLog({
		roomName,
		source: "OUTBOUND",
		businessEmployeeId: input.employeeId,
		employeeName: input.username,
		phoneE164: input.phoneE164,
		createdBy: "worker:outbound-call",
		detail: {
			agentName,
			eligibilityReason: input.eligibilityReason,
			queueItemId: input.queueItemId ?? null,
		},
	});

	const metadata = JSON.stringify({
		agent: "outbound",
		employeeId: input.employeeId,
		employee_id: input.employeeId,
		email: input.email,
		name: input.username,
		first_name: firstName,
		phone_number: input.phoneE164,
		address: input.baseLocationDescription ?? null,
		eligibilityReason: input.eligibilityReason,
		queue_item_id: input.queueItemId ?? null,
		call_log_id: callLog.id,
		callLogId: callLog.id,
	});

	await rooms.createRoom({
		name: roomName,
		emptyTimeout: 15 * 60,
		departureTimeout: 60,
		maxParticipants: 8,
		metadata,
	});

	await agents.createDispatch(roomName, agentName, { metadata });

	return {
		roomName,
		agentName,
		phoneE164: input.phoneE164,
		callLogId: callLog.id,
	};
}
