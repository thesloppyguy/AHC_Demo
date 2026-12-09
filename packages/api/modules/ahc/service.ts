import { createAhcAuditLog, getAhcEmployeeRollups, listAhcAuditLogs } from "@repo/database";
import { enqueue } from "@repo/queue";

const iso = (d: Date | null | undefined) =>
	d ? d.toISOString().slice(0, 10) : null;
const isoFull = (d: Date | null | undefined) =>
	d ? d.toISOString() : null;

function rollup(
	rows: Array<{
		key: string;
		label: string;
		hasAppointment: boolean;
	}>,
) {
	const map = new Map<
		string,
		{ key: string; label: string; headcount: number; withAhc: number }
	>();
	for (const row of rows) {
		const current = map.get(row.key) ?? {
			key: row.key,
			label: row.label,
			headcount: 0,
			withAhc: 0,
		};
		current.headcount += 1;
		if (row.hasAppointment) current.withAhc += 1;
		map.set(row.key, current);
	}
	return [...map.values()].sort((a, b) => b.headcount - a.headcount);
}

/** Employee-master dashboard: headcount and AHC history coverage. */
export async function getDashboardSummary() {
	const employees = await getAhcEmployeeRollups();
	const withAhc = employees.filter((e) => e.appointments.length > 0).length;

	const byIc = rollup(
		employees.map((e) => ({
			key: e.ic,
			label: e.icDescription || e.ic,
			hasAppointment: e.appointments.length > 0,
		})),
	);
	const byBusinessUnit = rollup(
		employees.map((e) => ({
			key: e.businessUnit,
			label: e.businessUnitDescription || e.businessUnit,
			hasAppointment: e.appointments.length > 0,
		})),
	);
	const byLocation = rollup(
		employees.map((e) => ({
			key: e.baseLocation,
			label: e.baseLocationDescription || e.baseLocation,
			hasAppointment: e.appointments.length > 0,
		})),
	);

	const auditLogs = await listAhcAuditLogs({ limit: 40 });

	return {
		headcount: employees.length,
		withAhcHistory: withAhc,
		withoutAhcHistory: employees.length - withAhc,
		coveragePct:
			employees.length === 0
				? 0
				: Math.round((withAhc / employees.length) * 100),
		byIc,
		byBusinessUnit,
		byLocation,
		recentCompletions: employees
			.filter((e) => e.appointments[0])
			.map((e) => ({
				employeeId: e.employeeId,
				ic: e.ic,
				lastCheckupDate: iso(e.appointments[0]?.ahcDoneOn),
			}))
			.sort((a, b) =>
				(b.lastCheckupDate ?? "").localeCompare(a.lastCheckupDate ?? ""),
			)
			.slice(0, 20),
		auditTrail: auditLogs.map((row) => ({
			id: row.id,
			actor: row.actor,
			action: row.action,
			subject: row.subject,
			detail: row.detail,
			createdAt: isoFull(row.createdAt),
		})),
	};
}

/** Enqueue Myzone employee-master + AHC dashboard history sync. */
export async function triggerEmployeeSync(actorEmail: string) {
	const job = await enqueue("employee-sync", {});
	await createAhcAuditLog({
		actor: actorEmail,
		action: "EMPLOYEE_SYNC_ENQUEUED",
		subject: job.id ?? null,
		detail: { jobId: job.id, source: "company-overview" },
	});
	return { jobId: job.id ?? null };
}
