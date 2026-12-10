"use client";

import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import { Input } from "@repo/ui/input";
import { Label } from "@repo/ui/label";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation } from "@tanstack/react-query";
import { PhoneCallIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type SimulationResult = {
	roomName: string;
	agentName: string;
	phoneE164: string;
	employeeId: string;
	name: string;
};

export function SimulationCallCard() {
	const [employeeId, setEmployeeId] = useState("");
	const [name, setName] = useState("");
	const [phoneNumber, setPhoneNumber] = useState("");
	const [lastCall, setLastCall] = useState<SimulationResult | null>(null);

	const callMutation = useMutation(
		orpc.ahc.voice.simulateCall.mutationOptions(),
	);

	async function onSubmit(e: React.FormEvent) {
		e.preventDefault();
		try {
			const result = await callMutation.mutateAsync({
				employeeId: employeeId.trim(),
				name: name.trim(),
				phoneNumber: phoneNumber.trim(),
			});
			setLastCall(result);
			toast.success(`Calling ${result.phoneE164}…`);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not start the call.",
			);
		}
	}

	const busy = callMutation.isPending;
	const canSubmit =
		employeeId.trim().length > 0 &&
		name.trim().length > 0 &&
		phoneNumber.trim().length > 0 &&
		!busy;

	return (
		<Card className="mx-auto w-full max-w-xl">
			<CardHeader>
				<CardTitle>Outbound simulation</CardTitle>
				<p className="text-foreground/70 text-sm">
					Enter employee details and a phone number. The AHC agent will
					place an outbound call with that context.
				</p>
			</CardHeader>
			<CardContent>
				<form className="space-y-4" onSubmit={onSubmit}>
					<div className="space-y-2">
						<Label htmlFor="sim-employee-id">Employee ID</Label>
						<Input
							id="sim-employee-id"
							autoComplete="off"
							placeholder="e.g. EMP-1101"
							value={employeeId}
							onChange={(e) => setEmployeeId(e.target.value)}
							disabled={busy}
							required
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="sim-name">Name</Label>
						<Input
							id="sim-name"
							autoComplete="name"
							placeholder="e.g. Aarav Sharma"
							value={name}
							onChange={(e) => setName(e.target.value)}
							disabled={busy}
							required
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="sim-phone">Phone number</Label>
						<Input
							id="sim-phone"
							type="tel"
							autoComplete="tel"
							placeholder="e.g. +919876543210"
							value={phoneNumber}
							onChange={(e) => setPhoneNumber(e.target.value)}
							disabled={busy}
							required
						/>
						<p className="text-foreground/60 text-xs">
							Use E.164 (+91…) or local digits; +91 is assumed when
							no country code is given.
						</p>
					</div>
					<Button type="submit" disabled={!canSubmit} className="w-full">
						<PhoneCallIcon className="mr-2 size-4" />
						{busy ? "Starting call…" : "Initiate call"}
					</Button>
				</form>

				{lastCall && (
					<div className="mt-6 space-y-1 rounded-lg border bg-muted/40 p-3 text-sm">
						<p className="font-medium">Call started</p>
						<p className="text-foreground/70">
							{lastCall.name} ({lastCall.employeeId}) →{" "}
							{lastCall.phoneE164}
						</p>
						<p className="text-foreground/50 font-mono text-xs">
							room {lastCall.roomName}
						</p>
					</div>
				)}
			</CardContent>
		</Card>
	);
}
