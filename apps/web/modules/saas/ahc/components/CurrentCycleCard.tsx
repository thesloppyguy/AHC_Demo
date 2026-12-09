"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";

/** Current-cycle booking UI is unavailable on the employee-master schema. */
export function CurrentCycleCard({
	me,
}: {
	me: {
		lastCheckupDate?: string | null;
		latestAppointment?: {
			date: string | null;
			hospitalName: string;
			city: string;
		} | null;
	};
}) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>Latest AHC</CardTitle>
			</CardHeader>
			<CardContent className="text-sm">
				{me.latestAppointment ? (
					<p>
						{me.latestAppointment.date} ·{" "}
						{me.latestAppointment.hospitalName} ·{" "}
						{me.latestAppointment.city}
					</p>
				) : (
					<p className="text-foreground/60">
						{me.lastCheckupDate
							? `Last check-up: ${me.lastCheckupDate}`
							: "No AHC history synced yet."}
					</p>
				)}
			</CardContent>
		</Card>
	);
}
