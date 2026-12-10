import {
	getAhcDistinctBusinessUnits,
	getAhcDistinctIcs,
	getAhcEmployeeDetail,
	getAhcEmployeeDetailByEmail,
	listAhcEmployees,
	type AhcListStatus,
} from "@repo/database";
import { deriveCheckupStatus } from "./lib/status";

const iso = (d: Date | null | undefined) =>
	d ? d.toISOString().slice(0, 10) : null;
const isoFull = (d: Date | null | undefined) =>
	d ? d.toISOString() : null;

function ageFromDob(dob: Date, asOf = new Date()) {
	let age = asOf.getUTCFullYear() - dob.getUTCFullYear();
	const month = asOf.getUTCMonth() - dob.getUTCMonth();
	if (
		month < 0 ||
		(month === 0 && asOf.getUTCDate() < dob.getUTCDate())
	) {
		age -= 1;
	}
	return age;
}

type Detail = NonNullable<Awaited<ReturnType<typeof getAhcEmployeeDetail>>>;

function appointmentHistory(appointments: Detail["appointments"]) {
	return appointments.map((a) => ({
		id: a.id,
		psno: a.psno,
		staffName: a.staffName,
		date: iso(a.ahcDoneOn),
		ahcDoneFor: a.ahcDoneFor,
		hospitalName: a.hospitalName,
		city: a.city,
		source: a.source,
		comments: a.comments,
		icCode: a.icCode,
		jobCode: a.jobCode,
		createdAt: isoFull(a.createdAt),
		updatedAt: isoFull(a.updatedAt),
	}));
}

function voiceStatusView(status: Detail["voiceStatus"]) {
	if (!status) return null;
	return {
		booked: status.booked,
		bookingDate: iso(status.bookingDate),
		bookingProvider: status.bookingProvider,
		completed: status.completed,
		completionDate: iso(status.completionDate),
		completionProvider: status.completionProvider,
		pendingActions: status.pendingActions,
		notes: status.notes,
		updatedAt: status.updatedAt.toISOString(),
	};
}

export type PersonView = ReturnType<typeof personView>;

function personView(e: Detail) {
	const latest = e.appointments[0] ?? null;
	const asOf = iso(new Date())!;
	const age = ageFromDob(e.dateOfBirth);
	const hireDate = iso(e.dateOfHiring)!;
	const lastCheckupDate = iso(latest?.ahcDoneOn);
	const voiceStatus = voiceStatusView(e.voiceStatus);
	const ahcStatus = deriveCheckupStatus({
		age,
		hireDate,
		lastCheckupDate,
		hasActiveAppointment: voiceStatus?.booked === true,
		asOf,
	});

	return {
		employeeId: e.employeeId,
		email: e.email,
		fullName: e.username,
		username: e.username,
		age,
		gender: e.gender,
		phoneNumber: e.phoneNumber,
		dateOfBirth: iso(e.dateOfBirth),
		hireDate,
		ic: e.ic,
		icDescription: e.icDescription,
		sbg: e.sbg,
		sbgDescription: e.sbgDescription,
		businessUnit: e.businessUnit,
		businessUnitDescription: e.businessUnitDescription,
		baseLocation: e.baseLocation,
		baseLocationDescription: e.baseLocationDescription,
		payGrade: e.payGrade,
		grade: e.grade,
		hrmanagerId: e.hrmanagerId,
		hrmanagerName: e.hrmanagerName,
		lastCheckupDate,
		ahcStatus,
		latestAppointment: latest
			? {
					id: latest.id,
					date: iso(latest.ahcDoneOn),
					hospitalName: latest.hospitalName,
					city: latest.city,
					ahcDoneFor: latest.ahcDoneFor,
					source: latest.source,
					createdAt: isoFull(latest.createdAt),
					updatedAt: isoFull(latest.updatedAt),
				}
			: null,
		history: appointmentHistory(e.appointments),
		voiceStatus,
	};
}

export async function getPerson(employeeId: string) {
	const row = await getAhcEmployeeDetail(employeeId);
	return row ? personView(row) : null;
}

export async function getPersonByEmail(email: string) {
	const row = await getAhcEmployeeDetailByEmail(email);
	return row ? personView(row) : null;
}

export async function listPeople(input: {
	page?: number;
	pageSize?: number;
	search?: string;
	ic?: string;
	businessUnit?: string;
	ahcStatus?: AhcListStatus;
}) {
	const page = input.page ?? 1;
	const pageSize = input.pageSize ?? 20;
	const asOf = iso(new Date())!;
	const [{ total, rows }, ics, businessUnits] = await Promise.all([
		listAhcEmployees({
			page,
			pageSize,
			search: input.search,
			ic: input.ic,
			businessUnit: input.businessUnit,
			ahcStatus: input.ahcStatus,
		}),
		getAhcDistinctIcs(),
		getAhcDistinctBusinessUnits(),
	]);

	return {
		total,
		page,
		pageSize,
		filters: {
			ics: ics.map((r) => ({
				value: r.ic,
				label: r.icDescription || r.ic,
			})),
			businessUnits: businessUnits.map((r) => ({
				value: r.businessUnit,
				label: r.businessUnitDescription || r.businessUnit,
			})),
		},
		rows: rows.map((e) => {
			const latest = e.appointments[0] ?? null;
			const age = ageFromDob(e.dateOfBirth);
			const hireDate = iso(e.dateOfHiring)!;
			const lastCheckupDate = iso(latest?.ahcDoneOn);
			const ahcStatus = deriveCheckupStatus({
				age,
				hireDate,
				lastCheckupDate,
				// Current-cycle bookings aren't on the employee-master schema yet.
				// Outbound queue only means outreach is pending, not an appointment.
				hasActiveAppointment: false,
				asOf,
			});

			return {
				employeeId: e.employeeId,
				fullName: e.username,
				username: e.username,
				email: e.email,
				age,
				gender: e.gender,
				ic: e.ic,
				icDescription: e.icDescription,
				businessUnit: e.businessUnit,
				businessUnitDescription: e.businessUnitDescription,
				baseLocation: e.baseLocation,
				baseLocationDescription: e.baseLocationDescription,
				hrmanagerName: e.hrmanagerName,
				lastCheckupDate,
				latestHospital: latest?.hospitalName ?? null,
				ahcStatus,
			};
		}),
	};
}
