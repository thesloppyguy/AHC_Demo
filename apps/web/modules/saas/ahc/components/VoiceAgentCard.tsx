"use client";

import {
	BarVisualizer,
	RoomAudioRenderer,
	RoomContext,
	useConnectionState,
	useVoiceAssistant,
} from "@livekit/components-react";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation } from "@tanstack/react-query";
import { ConnectionState, Room } from "livekit-client";
import { MicIcon, PhoneOffIcon } from "lucide-react";
import { useEffect, useState } from "react";

export type VoiceAgentKey = "faq" | "scheduler";

function CallBody({ onEnd }: { onEnd: () => void }) {
	const state = useConnectionState();
	const { state: agentState, audioTrack } = useVoiceAssistant();
	const label =
		state !== ConnectionState.Connected
			? "Connecting…"
			: agentState === "listening"
				? "Listening…"
				: agentState === "thinking"
					? "Thinking…"
					: agentState === "speaking"
						? "Speaking…"
						: "Waiting for agent…";
	return (
		<div className="flex flex-col items-center gap-4">
			<div className="h-20 w-full">
				<BarVisualizer
					state={agentState}
					trackRef={audioTrack}
					barCount={9}
					className="h-full"
				/>
			</div>
			<p className="text-foreground/70 text-sm">{label}</p>
			<Button variant="destructive" onClick={onEnd}>
				<PhoneOffIcon className="mr-2 size-4" /> End call
			</Button>
			<RoomAudioRenderer />
		</div>
	);
}

export function VoiceAgentCard({
	agent,
	title,
	description,
}: {
	agent: VoiceAgentKey;
	title: string;
	description: string;
}) {
	const [room] = useState(() => new Room());
	const [active, setActive] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const tokenMutation = useMutation(orpc.ahc.voice.token.mutationOptions());

	useEffect(() => () => void room.disconnect(), [room]);

	async function start() {
		setError(null);
		try {
			const { serverUrl, participantToken } =
				await tokenMutation.mutateAsync({ agent });
			setActive(true);
			await room.connect(serverUrl, participantToken);
			await room.localParticipant.setMicrophoneEnabled(true);
		} catch (e) {
			setActive(false);
			await room.disconnect();
			setError(
				e instanceof Error ? e.message : "Could not start the call.",
			);
		}
	}

	async function end() {
		await room.disconnect();
		setActive(false);
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>{title}</CardTitle>
				<p className="text-foreground/70 text-sm">{description}</p>
			</CardHeader>
			<CardContent>
				{active ? (
					<RoomContext.Provider value={room}>
						<CallBody onEnd={end} />
					</RoomContext.Provider>
				) : (
					<div className="flex flex-col items-center gap-3">
						<Button onClick={start} disabled={tokenMutation.isPending}>
							<MicIcon className="mr-2 size-4" />
							{tokenMutation.isPending ? "Starting…" : "Start call"}
						</Button>
						{error && <p className="text-destructive text-sm">{error}</p>}
					</div>
				)}
			</CardContent>
		</Card>
	);
}
