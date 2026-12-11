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

export type AhcCompletionInput = {
	completionDate: Date;
	hospitalName: string;
	city: string;
	ahcDoneFor: "Self" | "Spouse" | "Both";
	notes?: string | null;
};

/**
 * Persist a voice-confirmed AHC completion to ahc_appointment (+ voice status).
 * Stand-in for the MyHealth push until that API is wired up.
 */
export async function recordAhcCompletion(
	businessEmployeeId: string,
	input: AhcCompletionInput,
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

	const hospitalName = input.hospitalName.trim();
	const city =
		input.city.trim() || employee.baseLocationDescription || "";
	const notes = input.notes?.trim() || null;
	const marksOwnAhc =
		input.ahcDoneFor === "Self" || input.ahcDoneFor === "Both";

	const existing = await db.ahcAppointment.findFirst({
		where: {
			psno: employee.employeeId,
			ahcDoneOn: input.completionDate,
			ahcDoneFor: input.ahcDoneFor,
		},
		select: { id: true },
	});

	let appointmentId = existing?.id ?? null;
	let status: "success" | "duplicate" = existing ? "duplicate" : "success";

	if (!existing) {
		try {
			const created = await db.ahcAppointment.create({
				data: {
					employeeId: employee.id,
					psno: employee.employeeId,
					staffName: employee.username,
					ahcDoneOn: input.completionDate,
					ahcDoneFor: input.ahcDoneFor,
					hospitalName,
					city,
					source: "VOICE_AGENT",
					comments: notes,
					icCode: employee.ic,
					jobCode: "",
				},
				select: { id: true },
			});
			appointmentId = created.id;
		} catch (error) {
			// Unique race on [psno, ahcDoneOn, ahcDoneFor].
			const code =
				error && typeof error === "object" && "code" in error
					? String((error as { code: unknown }).code)
					: "";
			if (code !== "P2002") throw error;
			status = "duplicate";
			const raced = await db.ahcAppointment.findFirst({
				where: {
					psno: employee.employeeId,
					ahcDoneOn: input.completionDate,
					ahcDoneFor: input.ahcDoneFor,
				},
				select: { id: true },
			});
			appointmentId = raced?.id ?? null;
		}
	}

	const voiceData = {
		...(marksOwnAhc
			? {
					completed: true as const,
					completionDate: input.completionDate,
					completionProvider: hospitalName,
				}
			: {}),
		notes,
		pendingActions: null as string | null,
	};

	const voiceStatus = await db.ahcVoiceStatus.upsert({
		where: { employeeId: employee.id },
		create: {
			employeeId: employee.id,
			booked: null,
			bookingDate: null,
			bookingProvider: null,
			completed: marksOwnAhc ? true : null,
			completionDate: marksOwnAhc ? input.completionDate : null,
			completionProvider: marksOwnAhc ? hospitalName : null,
			pendingActions: null,
			notes,
		},
		update: voiceData,
	});

	return {
		status,
		employee,
		voiceStatus,
		appointmentId,
	};
}
