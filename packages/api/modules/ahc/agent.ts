import {
	ahcAgentModel,
	convertToModelMessages,
	stepCountIs,
	streamText,
	type UIMessage,
} from "@repo/ai";
import { AHC_AGENT_SYSTEM_PROMPT, buildAhcAgentTools } from "./agent-tools";

/** Streams the AHC Completion Agent (Claude + AHC tools) as a UI message stream. */
export function runAhcAgent({
	messages,
	actorEmail,
	actorRole,
}: {
	messages: UIMessage[];
	actorEmail: string;
	actorRole?: string | null;
}) {
	const result = streamText({
		model: ahcAgentModel,
		system: AHC_AGENT_SYSTEM_PROMPT,
		messages: convertToModelMessages(messages),
		tools: buildAhcAgentTools({ email: actorEmail, role: actorRole }),
		stopWhen: stepCountIs(8),
	});
	return result.toUIMessageStreamResponse();
}
