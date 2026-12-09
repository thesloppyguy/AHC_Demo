"use client";

/** Scheduling is unavailable on the employee-master schema. */
export function ScheduleDialog(_props: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	mode?: "me" | "admin";
	employeeId?: string;
	subject?: string;
	defaultAddress?: string | null;
}) {
	return null;
}
