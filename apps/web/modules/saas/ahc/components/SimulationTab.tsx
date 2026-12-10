"use client";

import { SimulationCallCard } from "./SimulationCallCard";

export function SimulationTab() {
	return (
		<div className="space-y-6">
			{/* <div>
				<h1 className="font-semibold text-xl tracking-tight">
					Simulation
				</h1>
				<p className="text-foreground/70 text-sm">
					Test an outbound AHC agent call with custom employee
					context.
				</p>
			</div> */}
			<SimulationCallCard />
		</div>
	);
}
