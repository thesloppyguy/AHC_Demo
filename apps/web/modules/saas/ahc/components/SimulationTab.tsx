"use client";

import { VoiceAgentCard } from "./VoiceAgentCard";

export function SimulationTab() {
	return (
		<div className="space-y-6 p-6">
			<div>
				<h1 className="font-semibold text-2xl">Simulation</h1>
				<p className="mt-1 text-foreground/70 text-sm">
					Talk to the AHC voice agents. Allow microphone access when
					prompted.
				</p>
			</div>
			<div className="grid gap-6 md:grid-cols-2">
				<VoiceAgentCard
					agent="faq"
					title="FAQ & Rescheduler"
					description="General AHC info, your current appointment details, and rescheduling or cancelling."
				/>
				<VoiceAgentCard
					agent="scheduler"
					title="Scheduler"
					description="Share your availability, choose a centre, home or camp, get registered, and consent to share your report with your doctor."
				/>
			</div>
		</div>
	);
}
