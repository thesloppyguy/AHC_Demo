import {
	getAhcEmployeeDetail,
	getAhcEmployeeDetailByEmail,
	listAhcEmployees,
} from "@repo/database";

const iso = (d: Date | null | undefined) =>
	d ? d.toISOString().slice(0, 10) : null;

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
	}));
}

export type PersonView = ReturnType<typeof personView>;

function personView(e: Detail) {
	const latest = e.appointments[0] ?? null;
	return {
		employeeId: e.employeeId,
		email: e.email,
		fullName: e.username,
		username: e.username,
		age: ageFromDob(e.dateOfBirth),
		gender: e.gender,
		phoneNumber: e.phoneNumber,
		dateOfBirth: iso(e.dateOfBirth),
		hireDate: iso(e.dateOfHiring),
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
		lastCheckupDate: iso(latest?.ahcDoneOn),
		latestAppointment: latest
			? {
					id: latest.id,
					date: iso(latest.ahcDoneOn),
					hospitalName: latest.hospitalName,
					city: latest.city,
					ahcDoneFor: latest.ahcDoneFor,
					source: latest.source,
				}
			: null,
		history: appointmentHistory(e.appointments),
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
}) {
	const page = input.page ?? 1;
	const pageSize = input.pageSize ?? 20;
	const { total, rows } = await listAhcEmployees({
		page,
		pageSize,
		search: input.search,
		ic: input.ic,
	});

	return {
		total,
		page,
		pageSize,
		rows: rows.map((e) => {
			const latest = e.appointments[0] ?? null;
			return {
				employeeId: e.employeeId,
				fullName: e.username,
				username: e.username,
				email: e.email,
				age: ageFromDob(e.dateOfBirth),
				gender: e.gender,
				ic: e.ic,
				icDescription: e.icDescription,
				businessUnit: e.businessUnit,
				businessUnitDescription: e.businessUnitDescription,
				baseLocation: e.baseLocation,
				baseLocationDescription: e.baseLocationDescription,
				hrmanagerName: e.hrmanagerName,
				lastCheckupDate: iso(latest?.ahcDoneOn),
				latestHospital: latest?.hospitalName ?? null,
			};
		}),
	};
}
