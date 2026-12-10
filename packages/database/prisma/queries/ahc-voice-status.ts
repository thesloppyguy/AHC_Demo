import { db } from "../client";

export type AhcVoiceStatusInput = {
	booked?: boolean | null;
	bookingDate?: Date | null;
	bookingProvider?: string | null;
	completed?: boolean | null;
	completionDate?: Date | null;
	completionProvider?: string | null;
	pendingActions?: string | null;
	notes?: string | null;
};

export async function getAhcVoiceStatusByEmployeeId(employeeId: string) {
	const employee = await db.ahcEmployee.findUnique({
		where: { employeeId },
		select: {
			id: true,
			employeeId: true,
			username: true,
			baseLocationDescription: true,
			ic: true,
			voiceStatus: true,
		},
	});
	return employee;
}

export async function upsertAhcVoiceStatus(
	businessEmployeeId: string,
	input: AhcVoiceStatusInput,
) {
	const employee = await db.ahcEmployee.findUnique({
		where: { employeeId: businessEmployeeId },
		select: {
			id: true,
			employeeId: true,
			username: true,
			baseLocationDescription: true,
			ic: true,
		},
	});
	if (!employee) {
		return null;
	}

	const data = {
		booked: input.booked ?? null,
		bookingDate: input.bookingDate ?? null,
		bookingProvider: input.bookingProvider?.trim() || null,
		completed: input.completed ?? null,
		completionDate: input.completionDate ?? null,
		completionProvider: input.completionProvider?.trim() || null,
		pendingActions: input.pendingActions?.trim() || null,
		notes: input.notes?.trim() || null,
	};

	const voiceStatus = await db.ahcVoiceStatus.upsert({
		where: { employeeId: employee.id },
		create: {
			employeeId: employee.id,
			...data,
		},
		update: data,
	});

	// When the caller confirms completion, also land a history row so dashboards see it.
	if (data.completed && data.completionDate) {
		const hospitalName =
			data.completionProvider || data.bookingProvider || "Unknown";
		const existing = await db.ahcAppointment.findFirst({
			where: {
				psno: employee.employeeId,
				ahcDoneOn: data.completionDate,
				ahcDoneFor: "Self",
			},
			select: { id: true },
		});
		if (!existing) {
			await db.ahcAppointment.create({
				data: {
					employeeId: employee.id,
					psno: employee.employeeId,
					staffName: employee.username,
					ahcDoneOn: data.completionDate,
					ahcDoneFor: "Self",
					hospitalName,
					city: employee.baseLocationDescription || "",
					source: "VOICE_AGENT",
					comments: data.notes,
					icCode: employee.ic,
					jobCode: "",
				},
			});
		}
	}

	return { employee, voiceStatus };
}
