import { createAhcCallLog } from "@repo/database";
import {
	AgentDispatchClient,
	RoomServiceClient,
	SipClient,
} from "livekit-server-sdk";
import {
	livekitApiKey,
	livekitApiSecret,
	livekitHttpUrl,
	outboundAgentName,
	outboundFromNumber,
	outboundSipTrunkId,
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
		sip: new SipClient(host, key, secret),
	};
}

/** Create a room, dispatch the AHC agent, and dial the employee via SIP. */
export async function placeOutboundCall(input: OutboundDialInput) {
	const trunkId = outboundSipTrunkId();
	const agentName = outboundAgentName();
	const fromNumber = outboundFromNumber();
	const { rooms, agents, sip } = clients();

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

	const participant = await sip.createSipParticipant(
		trunkId,
		input.phoneE164,
		roomName,
		{
			participantIdentity: `sip-${input.employeeId}`,
			participantName: input.username,
			participantMetadata: metadata,
			fromNumber,
			playDialtone: true,
			waitUntilAnswered: true,
			ringingTimeout: 60,
			maxCallDuration: 20 * 60,
			timeout: 90,
		},
	);

	return {
		roomName,
		agentName,
		phoneE164: input.phoneE164,
		callLogId: callLog.id,
		participantIdentity: participant.participantIdentity,
		participantId: participant.participantId,
	};
}
