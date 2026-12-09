import { createAhcAuditLog } from "@repo/database";
import { db } from "@repo/database/prisma/client";
import { logger } from "@repo/logs";
import type { Job } from "bullmq";
import {
	type AhcAppointmentRecord,
	fetchAhcDashboardHistory,
} from "../lib/ahc-dashboard-api";
import {
	type AhcEmployeeRecord,
	fetchEmployeesForIc,
} from "../lib/ahc-master-api";
import { retryUntilSuccess } from "../lib/retry";
import { SYNC_ICS } from "../lib/sync-ics";
import type { JobPayloads } from "../queues";

const ACTOR = "worker:employee-sync";

async function audit(
	action: string,
	detail?: unknown,
	subject?: string,
) {
	try {
		await createAhcAuditLog({
			actor: ACTOR,
			action,
			subject: subject ?? null,
			detail,
		});
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		logger.warn(`[queue] audit write failed (${action}): ${message}`);
	}
}

async function upsertEmployee(record: AhcEmployeeRecord) {
	const { employeeId, ...data } = record;
	await db.ahcEmployee.upsert({
		where: { employeeId },
		create: { employeeId, ...data },
		update: data,
	});
}

async function syncEmployeesForIcs(ics: string[], jobId: string | undefined) {
	let totalUpserted = 0;
	let totalSkipped = 0;
	const failures: string[] = [];

	for (const ic of ics) {
		try {
			const { rawCount, employees, skipped } = await retryUntilSuccess(
				`Myzone IC ${ic}`,
				() => fetchEmployeesForIc(ic),
				async ({ attempt, error, delayMs }) => {
					await audit(
						"EMPLOYEE_SYNC_IC_RETRY",
						{ ic, attempt, error, delayMs, jobId },
						ic,
					);
				},
			);

			let upserted = 0;
			for (const employee of employees) {
				try {
					await upsertEmployee(employee);
					upserted += 1;
				} catch (err) {
					totalSkipped += 1;
					const message =
						err instanceof Error ? err.message : String(err);
					logger.warn(
						`[queue] employee-sync skip ${employee.employeeId} (${ic}): ${message}`,
					);
				}
			}

			totalUpserted += upserted;
			totalSkipped += skipped;
			logger.info(
				`[queue] employee-sync ${ic}: fetched=${rawCount} upserted=${upserted} skipped=${skipped}`,
			);
			await audit(
				"EMPLOYEE_SYNC_IC_OK",
				{ ic, rawCount, upserted, skipped, jobId },
				ic,
			);
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err);
			failures.push(`${ic}: ${message}`);
			logger.error(`[queue] employee-sync ${ic} failed: ${message}`);
			await audit(
				"EMPLOYEE_SYNC_IC_FAILED",
				{ ic, error: message, jobId },
				ic,
			);
		}
	}

	return { totalUpserted, totalSkipped, failures };
}

async function syncDashboardAppointments(jobId: string | undefined) {
	const { rawCount, appointments, skipped } = await retryUntilSuccess(
		"AHC dashboard history",
		() => fetchAhcDashboardHistory(),
		async ({ attempt, error, delayMs }) => {
			await audit("AHC_DASHBOARD_SYNC_RETRY", {
				attempt,
				error,
				delayMs,
				jobId,
			});
		},
	);

	const employees = await db.ahcEmployee.findMany({
		select: { id: true, employeeId: true },
	});
	const idByEmployeeId = new Map(
		employees.map((e) => [e.employeeId, e.id] as const),
	);

	const rows: Array<AhcAppointmentRecord & { employeeId: string }> = [];
	let unmatched = 0;
	for (const row of appointments) {
		const internalId = idByEmployeeId.get(row.psno);
		if (!internalId) {
			unmatched += 1;
			continue;
		}
		rows.push({ ...row, employeeId: internalId });
	}

	const touchedEmployeeIds = [...new Set(rows.map((r) => r.employeeId))];
	if (touchedEmployeeIds.length > 0) {
		await db.ahcAppointment.deleteMany({
			where: { employeeId: { in: touchedEmployeeIds } },
		});
	}

	const chunkSize = 1_000;
	let written = 0;
	for (let i = 0; i < rows.length; i += chunkSize) {
		const chunk = rows.slice(i, i + chunkSize).map((r) => ({
			employeeId: r.employeeId,
			psno: r.psno,
			staffName: r.staffName,
			ahcDoneOn: r.ahcDoneOn,
			ahcDoneFor: r.ahcDoneFor,
			hospitalName: r.hospitalName,
			city: r.city,
			source: r.source,
			comments: r.comments,
			icCode: r.icCode,
			jobCode: r.jobCode,
		}));
		const result = await db.ahcAppointment.createMany({
			data: chunk,
			skipDuplicates: true,
		});
		written += result.count;
	}

	logger.info(
		`[queue] employee-sync dashboard: raw=${rawCount} withDate=${appointments.length} written=${written} skippedNoDate=${skipped} unmatched=${unmatched}`,
	);
	await audit("AHC_DASHBOARD_SYNC_OK", {
		rawCount,
		withDate: appointments.length,
		written,
		skippedNoDate: skipped,
		unmatched,
		jobId,
	});

	return { rawCount, written, skipped, unmatched };
}

/** Daily job: sync Myzone employee master + AHC dashboard history. */
export async function employeeSync(job: Job<JobPayloads["employee-sync"]>) {
	const ics =
		job.data.ics && job.data.ics.length > 0 ? job.data.ics : [...SYNC_ICS];

	logger.info(
		`[queue] employee-sync started (job ${job.id}) for ${ics.length} ICs`,
	);
	await audit("EMPLOYEE_SYNC_STARTED", {
		jobId: job.id,
		ics,
	});

	const { totalUpserted, totalSkipped, failures } = await syncEmployeesForIcs(
		ics,
		job.id,
	);

	let dashboard: Awaited<ReturnType<typeof syncDashboardAppointments>> | null =
		null;
	try {
		dashboard = await syncDashboardAppointments(job.id);
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		failures.push(`dashboard: ${message}`);
		await audit("AHC_DASHBOARD_SYNC_FAILED", {
			error: message,
			jobId: job.id,
		});
	}

	logger.info(
		`[queue] employee-sync finished upserted=${totalUpserted} skipped=${totalSkipped} dashboardWritten=${dashboard?.written ?? 0} failures=${failures.length}`,
	);
	await audit("EMPLOYEE_SYNC_FINISHED", {
		jobId: job.id,
		totalUpserted,
		totalSkipped,
		dashboard,
		failures,
	});

	if (failures.length > 0) {
		throw new Error(
			`employee-sync failed for ${failures.length} step(s): ${failures.join("; ")}`,
		);
	}
}
