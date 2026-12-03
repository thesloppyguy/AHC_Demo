import { ORPCError, type } from "@orpc/server";
import {
	AccessToken,
	RoomAgentDispatch,
	RoomConfiguration,
	type VideoGrant,
} from "livekit-server-sdk";
import { protectedProcedure } from "../../orpc/procedures";
import { getPersonByEmail } from "./people";

/**
 * The two voice agents are deployed separately; we only need their registered
 * names (`agent_name` in the LiveKit worker) to dispatch them into a room.
 */
export const VOICE_AGENTS = {
	faq: process.env.LIVEKIT_AGENT_FAQ || "ahc-faq-rescheduler",
	scheduler: process.env.LIVEKIT_AGENT_SCHEDULER || "ahc-scheduler",
} as const;

export type VoiceAgentKey = keyof typeof VOICE_AGENTS;

export const voiceToken = protectedProcedure
	.route({
		method: "POST",
		path: "/ahc/voice/token",
		tags: ["AHC"],
		summary: "LiveKit join token for an AHC voice agent",
	})
	.input(type<{ agent: VoiceAgentKey }>())
	.handler(async ({ input, context }) => {
		const agentName = VOICE_AGENTS[input.agent];
		if (!agentName) {
			throw new ORPCError("BAD_REQUEST", { message: "Unknown agent" });
		}

		const url = process.env.LIVEKIT_URL;
		const apiKey = process.env.LIVEKIT_API_KEY;
		const apiSecret = process.env.LIVEKIT_API_SECRET;
		if (!(url && apiKey && apiSecret)) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "LiveKit is not configured on the server.",
			});
		}

		const me = await getPersonByEmail(context.user.email);
		const roomName = `ahc-${input.agent}-${context.user.id}-${Date.now().toString(36)}`;

		// Context handed to the agent as dispatch metadata (job.metadata).
		const baseMetadata = {
			agent: input.agent,
			userId: context.user.id,
			email: context.user.email,
			name: context.user.name,
			employeeId: me?.employeeId ?? null,
		};
		const fullName = me?.fullName ?? context.user.name ?? "";
		// Dispatch metadata feeds the agent prompt ({{metadata.first_name}} etc.).
		// Address is PII, so it only goes to the agent, not the client-visible token.
		const metadata = JSON.stringify({
			...baseMetadata,
			first_name: fullName.trim().split(/\s+/)[0] ?? "",
			address: me?.address ?? null,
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
		// Explicit dispatch: the named agent joins this room when the user connects.
		at.roomConfig = new RoomConfiguration({
			agents: [new RoomAgentDispatch({ agentName, metadata })],
		});

		return {
			serverUrl: url,
			roomName,
			agentName,
			participantToken: await at.toJwt(),
		};
	});
