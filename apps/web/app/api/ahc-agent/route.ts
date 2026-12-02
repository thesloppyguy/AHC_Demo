import { runAhcAgent } from "@repo/api";
import { auth } from "@repo/auth";
import type { UIMessage } from "ai";

export const maxDuration = 60;

/** Streams the AHC Completion Agent. Requires a signed-in session. */
export async function POST(req: Request) {
	const session = await auth.api.getSession({ headers: req.headers });
	if (!session) {
		return new Response("Unauthorized", { status: 401 });
	}

	const { messages }: { messages: UIMessage[] } = await req.json();
	return runAhcAgent({
		messages,
		actorEmail: session.user.email,
		actorRole: session.user.role,
	});
}
