"use client";

import {
	RoomAudioRenderer,
	RoomContext,
	useConnectionState,
	useLocalParticipant,
	useVoiceAssistant,
} from "@livekit/components-react";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@repo/ui/select";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation } from "@tanstack/react-query";
import { ConnectionState, Room } from "livekit-client";
import { MicIcon, MicOffIcon, PhoneOffIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { AgentAudioVisualizerAura } from "./agents-ui/agent-audio-visualizer-aura";

export type VoiceAgentKey = "faq" | "scheduler";

export const SCENARIOS: {
	value: VoiceAgentKey;
	title: string;
	description: string;
}[] = [
	{
		value: "scheduler",
		title: "Scheduler",
		description:
			"Share your availability, choose a centre, home or camp, get registered, and consent to share your report with your doctor.",
	},
	{
		value: "faq",
		title: "FAQ & Rescheduler",
		description:
			"General AHC info, your current appointment details, and rescheduling or cancelling.",
	},
];

function CallPanel({ onEnd }: { onEnd: () => void }) {
	const connection = useConnectionState();
	const { state, audioTrack } = useVoiceAssistant();
	const { localParticipant, isMicrophoneEnabled } = useLocalParticipant();
	const connected = connection === ConnectionState.Connected;
	const label = !connected
		? "Connecting…"
		: state === "listening"
			? "Listening…"
			: state === "thinking"
				? "Thinking…"
				: state === "speaking"
					? "Speaking…"
					: "Waiting for agent…";
	return (
		<div className="flex h-[420px] flex-col rounded-2xl border bg-black p-4 text-white">
			<div className="flex flex-1 flex-col items-center justify-center gap-3">
				<AgentAudioVisualizerAura
					size="lg"
					color="#FFFFFF"
					state={connected ? state : "connecting"}
					audioTrack={audioTrack}
				/>
				<p className="text-sm text-white/70">{label}</p>
			</div>
			<div className="flex items-center justify-between rounded-full border border-white/10 bg-white/5 p-2">
				<Button
					type="button"
					size="icon"
					variant="ghost"
					className="rounded-full text-white hover:bg-white/10 hover:text-white"
					onClick={() =>
						localParticipant.setMicrophoneEnabled(
							!isMicrophoneEnabled,
						)
					}
					aria-label={isMicrophoneEnabled ? "Mute" : "Unmute"}
				>
					{isMicrophoneEnabled ? (
						<MicIcon className="size-4" />
					) : (
						<MicOffIcon className="size-4 text-red-400" />
					)}
				</Button>
				<Button
					type="button"
					variant="ghost"
					className="rounded-full bg-red-500/15 font-mono text-red-400 uppercase tracking-wider hover:bg-red-500/25 hover:text-red-300"
					onClick={onEnd}
				>
					<PhoneOffIcon className="mr-2 size-4" /> End call
				</Button>
			</div>
			<RoomAudioRenderer />
		</div>
	);
}

export function VoiceAgentCard() {
	const [room] = useState(() => new Room());
	const [agent, setAgent] = useState<VoiceAgentKey>("scheduler");
	const [active, setActive] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const tokenMutation = useMutation(orpc.ahc.voice.token.mutationOptions());
	const scenario = SCENARIOS.find((s) => s.value === agent) ?? SCENARIOS[0];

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
		<Card className="mx-auto w-full max-w-xl">
			<CardHeader>
				<CardTitle>Web call</CardTitle>
				<p className="text-foreground/70 text-sm">
					Pick a scenario, then start a call. Allow microphone access
					when prompted.
				</p>
			</CardHeader>
			<CardContent className="space-y-6">
				<div className="space-y-2">
					<Select
						value={agent}
						onValueChange={(v) => setAgent(v as VoiceAgentKey)}
						disabled={active || tokenMutation.isPending}
					>
						<SelectTrigger>
							<SelectValue placeholder="Select a scenario" />
						</SelectTrigger>
						<SelectContent>
							{SCENARIOS.map((s) => (
								<SelectItem key={s.value} value={s.value}>
									{s.title}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<p className="text-foreground/70 text-sm">
						{scenario.description}
					</p>
				</div>
				{active ? (
					<RoomContext.Provider value={room}>
						<CallPanel onEnd={end} />
					</RoomContext.Provider>
				) : (
					<div className="flex flex-col items-center gap-3">
						<Button
							onClick={start}
							disabled={tokenMutation.isPending}
						>
							<MicIcon className="mr-2 size-4" />
							{tokenMutation.isPending
								? "Starting…"
								: "Start call"}
						</Button>
						{error && (
							<p className="text-destructive text-sm">{error}</p>
						)}
					</div>
				)}
			</CardContent>
		</Card>
	);
}
