import {
	cancelAhcAppointment,
	createAhcAuditLog,
	getAhcCampDemand,
	getAhcEmployeeDetail,
	getAhcEmployeeDetailByEmail,
	getAhcOpenSlotsAtCenters,
	getAhcPeople,
	requestAhcCamp,
	scheduleAhcAppointment,
	setAhcDoctorShareConsent,
	setAhcEmployeeLocation,
} from "@repo/database";
import { buildCampDemand, type CampDemand } from "./lib/camps.ts";
import { CAMP_THRESHOLD, nearestCenters, resolveLocality } from "./lib/geo.ts";
import { networkForPartner } from "./lib/providers.ts";
import {
	CHECKUP_STATUS_LABEL,
	type CheckupStatus,
	deriveCheckupStatus,
	nextDueDate,
} from "./lib/status.ts";
import { loadCases } from "./service";

const iso = (d: Date | null | undefined) =>
	d ? d.toISOString().slice(0, 10) : null;

const ACTIVE = new Set([
	"CONFIRMED",
	"PENDING_SLOT_CONFIRMATION",
	"PENDING_EMPLOYEE_ACTION",
	"RESCHEDULE_REQUESTED",
]);

type Detail = NonNullable<Awaited<ReturnType<typeof getAhcEmployeeDetail>>>;
type PeopleRow = Awaited<ReturnType<typeof getAhcPeople>>[number];

function statusFor(
	e: Detail | PeopleRow,
	demoDate: string,
): { status: CheckupStatus; active: Detail["appointments"][number] | null } {
	const active =
		e.appointments.find(
			(a) => a.subject === "EMPLOYEE" && ACTIVE.has(a.status),
		) ?? null;
	const status = deriveCheckupStatus({
		isEligible: e.isEligible,
		isCompleted: e.completionStatus === "COMPLETED",
		hasActiveAppointment: Boolean(active),
		lastCheckupDate: iso(e.lastCheckupDate),
		age: e.age,
		hireDate: iso(e.hireDate) ?? demoDate,
		employmentStatus: e.employmentStatus,
		roleRiskCategory: e.roleRiskCategory,
		asOf: demoDate,
	});
	return { status, active };
}

function appointmentView(a: Detail["appointments"][number]) {
	return {
		id: a.id,
		subject: a.subject,
		provider: a.provider,
		providerNetwork: a.providerNetwork,
		paymentMode: a.paymentMode,
		date: iso(a.appointmentDate),
		slotStart: a.slotStart,
		deliveryMode: a.deliveryMode,
		status: a.status,
		isCamp: a.isCamp,
		bookedBy: a.bookedBy,
		reimbursementStatus: a.reimbursementStatus,
		reimbursementAmount: a.reimbursementAmount,
		doctorShareConsent: a.doctorShareConsent,
	};
}

async function campDemand(): Promise<CampDemand[]> {
	return buildCampDemand(await getAhcCampDemand());
}

export async function getCampSuggestions() {
	return await campDemand();
}

function personView(e: Detail, demoDate: string, demand: CampDemand[]) {
	const { status, active } = statusFor(e, demoDate);
	const openCamp = e.campRequests.find((c) => c.status === "OPEN") ?? null;
	const campArea = openCamp
		? (demand.find(
				(d) =>
					d.city === openCamp.city &&
					d.locality === openCamp.locality,
			) ?? null)
		: null;
	return {
		employeeId: e.employeeId,
		email: e.email,
		fullName: e.fullName,
		age: e.age,
		gender: e.gender,
		city: e.city,
		address: e.address,
		locality: e.locality,
		department: e.department,
		ic: e.ic,
		businessUnit: e.businessUnit,
		hrbpName: e.hrbpName,
		hireDate: iso(e.hireDate),
		lastCheckupDate: iso(e.lastCheckupDate),
		isEligible: e.isEligible,
		eligibilityRule: e.eligibilityRule,
		isStatutory40Plus: e.isStatutory40Plus,
		packageTier: e.packageTier,
		deliveryMode: e.deliveryMode,
		spouse: e.spouseName
			? {
					name: e.spouseName,
					age: e.spouseAge,
					eligible: e.spouseEligible,
				}
			: null,
		status,
		statusLabel: CHECKUP_STATUS_LABEL[status],
		nextDueOn:
			status === "DUE_NEXT_YEAR"
				? nextDueDate(iso(e.lastCheckupDate))
				: null,
		activeAppointment: active ? appointmentView(active) : null,
		spouseAppointment: (() => {
			const sp = e.appointments.find(
				(a) => a.subject === "SPOUSE" && ACTIVE.has(a.status),
			);
			return sp ? appointmentView(sp) : null;
		})(),
		appointments: e.appointments.map(appointmentView),
		history: e.checkups.map((c) => ({
			id: c.id,
			subject: c.subject,
			year: c.year,
			performedOn: iso(c.performedOn),
			provider: c.provider,
			providerNetwork: c.providerNetwork,
			paymentMode: c.paymentMode,
			packageTier: c.packageTier,
			reportAvailable: c.reportAvailable,
			reportConsentStatus: c.reportConsentStatus,
			reimbursementStatus: c.reimbursementStatus,
			reimbursementAmount: c.reimbursementAmount,
			reimbursementUpdatedOn: iso(c.reimbursementUpdatedOn),
		})),
		campRequest: openCamp
			? {
					city: openCamp.city,
					locality: openCamp.locality,
					count: campArea?.count ?? 1,
					threshold: CAMP_THRESHOLD,
					enough: (campArea?.count ?? 0) >= CAMP_THRESHOLD,
				}
			: null,
		demoDate,
	};
}

export type PersonView = ReturnType<typeof personView>;

export async function getPersonByEmail(email: string) {
	const [e, { demoDate }, demand] = await Promise.all([
		getAhcEmployeeDetailByEmail(email),
		loadCases(),
		campDemand(),
	]);
	return e ? personView(e, demoDate, demand) : null;
}

export async function getPerson(employeeId: string) {
	const [e, { demoDate }, demand] = await Promise.all([
		getAhcEmployeeDetail(employeeId),
		loadCases(),
		campDemand(),
	]);
	return e ? personView(e, demoDate, demand) : null;
}

export async function listPeople(filter: {
	page?: number;
	pageSize?: number;
	search?: string;
	status?: CheckupStatus | "ALL" | "CAMP_REQUESTED";
	ic?: string;
}) {
	const [people, { demoDate }, demand] = await Promise.all([
		getAhcPeople(),
		loadCases(),
		campDemand(),
	]);
	const q = filter.search?.trim().toLowerCase();
	const rows = people
		.map((e) => {
			const { status, active } = statusFor(e, demoDate);
			const open = e.campRequests[0] ?? null;
			const area = open
				? demand.find(
						(d) =>
							d.city === open.city &&
							d.locality === open.locality,
					)
				: undefined;
			const latest = e.checkups[0] ?? null;
			return {
				employeeId: e.employeeId,
				fullName: e.fullName,
				city: e.city,
				locality: e.locality,
				ic: e.ic,
				age: e.age,
				status,
				statusLabel: CHECKUP_STATUS_LABEL[status],
				appointmentDate: iso(active?.appointmentDate),
				latestCheckupOn:
					iso(latest?.performedOn) ?? iso(e.lastCheckupDate),
				latestReimbursement: latest?.reimbursementStatus ?? null,
				camp: open
					? {
							locality: open.locality,
							count: area?.count ?? 1,
							threshold: CAMP_THRESHOLD,
							enough: (area?.count ?? 0) >= CAMP_THRESHOLD,
						}
					: null,
			};
		})
		.filter((r) => {
			if (filter.ic && r.ic !== filter.ic) return false;
			if (filter.status === "CAMP_REQUESTED" && !r.camp) return false;
			if (
				filter.status &&
				filter.status !== "ALL" &&
				filter.status !== "CAMP_REQUESTED" &&
				r.status !== filter.status
			)
				return false;
			if (
				q &&
				!`${r.fullName} ${r.employeeId} ${r.city} ${r.ic}`
					.toLowerCase()
					.includes(q)
			)
				return false;
			return true;
		});

	const pageSize = Math.min(Math.max(filter.pageSize ?? 15, 1), 50);
	const page = Math.max(filter.page ?? 1, 1);
	return {
		total: rows.length,
		page,
		pageSize,
		rows: rows.slice((page - 1) * pageSize, page * pageSize),
	};
}

/** Nearby centres (with open slots) for an address, plus the camp option. */
export async function getSchedulingOptions(address: string) {
	const { demoDate } = await loadCases();
	const locality = resolveLocality(address);
	if (!locality) {
		return {
			resolved: false as const,
			message:
				"Could not match that address to a supported area. Include your locality or city (Bengaluru, Chennai, Delhi, Hyderabad, Kochi, Mumbai, Pune).",
		};
	}
	const centers = nearestCenters(locality, 3);
	const slots = await getAhcOpenSlotsAtCenters({
		centerIds: centers.map((c) => c.centerId),
		fromDate: new Date(`${demoDate}T00:00:00Z`),
		limitPerCenter: 6,
	});
	const demand = (await campDemand()).find(
		(d) => d.city === locality.city && d.locality === locality.locality,
	);
	return {
		resolved: true as const,
		city: locality.city,
		locality: locality.locality,
		centers: centers.map((c) => ({
			centerId: c.centerId,
			name: c.name,
			providerNetwork: networkForPartner(c.name),
			distanceKm: c.distanceKm,
			slots: (slots.get(c.centerId) ?? []).map((s) => ({
				slotId: s.id,
				date: iso(s.slotDate) as string,
				start: s.slotStart,
				free: s.capacity - s.bookedCount,
			})),
		})),
		camp: {
			requested: demand?.count ?? 0,
			threshold: CAMP_THRESHOLD,
			willProceed: (demand?.count ?? 0) >= CAMP_THRESHOLD,
			note:
				(demand?.count ?? 0) >= CAMP_THRESHOLD
					? `${demand?.count} people from ${locality.locality} have asked for a camp; it is being proposed.`
					: `${demand?.count ?? 0} of ${CAMP_THRESHOLD} requests so far in ${locality.locality}. A camp needs ${CAMP_THRESHOLD}.`,
		},
	};
}

type Actor = { email: string; by: "HUMAN" | "AGENT" | "ADMIN" };

async function assertCanSchedule(employeeId: string) {
	const e = await getAhcEmployeeDetail(employeeId);
	if (!e) throw new Error("Employee not found.");
	if (e.completionStatus === "COMPLETED")
		throw new Error("This check-up is already completed for this cycle.");
	if (!e.isEligible)
		throw new Error("This employee is not eligible right now.");
	return e;
}

export async function scheduleCheckup(
	employeeId: string,
	slotId: string,
	actor: Actor,
	subject: "EMPLOYEE" | "SPOUSE" = "EMPLOYEE",
) {
	const e = await assertCanSchedule(employeeId);
	if (subject === "SPOUSE" && !(e.spouseName && e.spouseEligible)) {
		throw new Error("No eligible spouse is on record for this employee.");
	}
	const appt = await scheduleAhcAppointment({
		employeeId,
		slotId,
		bookedBy: actor.by,
		subject,
	});
	await createAhcAuditLog({
		actor: actor.email,
		action: "APPOINTMENT_SCHEDULED",
		subject: employeeId,
		detail: { slotId, via: actor.by, subject },
	});
	return appointmentView(appt);
}

export async function cancelCheckup(
	employeeId: string,
	actor: Actor,
	subject: "EMPLOYEE" | "SPOUSE" = "EMPLOYEE",
) {
	const result = await cancelAhcAppointment(employeeId, subject);
	await createAhcAuditLog({
		actor: actor.email,
		action: "APPOINTMENT_CANCELLED",
		subject: employeeId,
		detail: { via: actor.by },
	});
	return result;
}

export async function requestCamp(
	employeeId: string,
	address: string | undefined,
	actor: Actor,
) {
	const e = await assertCanSchedule(employeeId);
	let city = e.city;
	let locality = e.locality ?? "";
	if (address) {
		const resolved = resolveLocality(address);
		if (!resolved)
			throw new Error("Could not match that address to an area.");
		city = resolved.city;
		locality = resolved.locality;
		await setAhcEmployeeLocation(employeeId, {
			address,
			locality,
		});
	}
	if (!locality) throw new Error("Please provide your address first.");
	await requestAhcCamp({ employeeId, city, locality });
	await createAhcAuditLog({
		actor: actor.email,
		action: "CAMP_REQUESTED",
		subject: employeeId,
		detail: { city, locality, via: actor.by },
	});
	const demand = (await campDemand()).find(
		(d) => d.city === city && d.locality === locality,
	);
	return {
		city,
		locality,
		requested: demand?.count ?? 1,
		threshold: CAMP_THRESHOLD,
		willProceed: (demand?.count ?? 0) >= CAMP_THRESHOLD,
	};
}

export async function setDoctorShareConsent(
	employeeId: string,
	consent: "GRANTED" | "DENIED",
	actor: Actor,
) {
	const appt = await setAhcDoctorShareConsent(employeeId, consent);
	if (!appt)
		throw new Error("No active appointment to attach the consent to.");
	await createAhcAuditLog({
		actor: actor.email,
		action: "DOCTOR_SHARE_CONSENT",
		subject: employeeId,
		detail: { consent, via: actor.by },
	});
	return appointmentView(appt);
}
