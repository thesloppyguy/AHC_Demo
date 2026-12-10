import { logger } from "@repo/logs";
import { type Job, Worker } from "bullmq";
import { closeConnection, getConnection } from "./connection";
import { dailyHousekeeping } from "./jobs/daily-housekeeping";
import { dispatchOutboundQueue } from "./jobs/dispatch-outbound-queue";
import { employeeSync } from "./jobs/employee-sync";
import { outboundCall } from "./jobs/outbound-call";
import { scheduleOutboundCalls } from "./jobs/schedule-outbound-calls";
import { sendEmail } from "./jobs/send-email";
import {
	closeQueues,
	outboundWorkerConcurrency,
	QUEUES,
	type QueueName,
} from "./queues";
import { registerSchedules } from "./schedules";

const handlers: Record<string, (job: Job<any>) => Promise<void>> = {
	"daily-housekeeping": dailyHousekeeping,
	"employee-sync": employeeSync,
	"schedule-outbound-calls": scheduleOutboundCalls,
	"dispatch-outbound-queue": dispatchOutboundQueue,
	"outbound-call": outboundCall,
	"send-email": sendEmail,
};

function createWorker(queue: QueueName, concurrency: number) {
	const worker = new Worker(
		queue,
		async (job) => {
			const handler = handlers[job.name];
			if (!handler) {
				throw new Error(`No handler for job "${job.name}"`);
			}
			await handler(job);
		},
		{
			connection: getConnection(),
			concurrency,
			// Campaign / sync jobs can run for minutes against a remote DB.
			// Default lockDuration (30s) + maxStalledCount (1) fails them on
			// brief Redis blips or `tsx watch` restarts during processing.
			lockDuration: 5 * 60 * 1000,
			stalledInterval: 60_000,
			maxStalledCount: 3,
		},
	);
	worker.on("completed", (job) =>
		logger.success(`[${queue}] ${job.name} #${job.id} done`),
	);
	worker.on("failed", (job, err) =>
		logger.error(
			`[${queue}] ${job?.name} #${job?.id} failed: ${err.message}`,
		),
	);
	worker.on("error", (err) =>
		logger.error(`[${queue}] worker error: ${err.message}`),
	);
	return worker;
}

async function main() {
	await registerSchedules();

	const outboundConcurrency = outboundWorkerConcurrency();
	const workers = [
		createWorker(QUEUES.scheduled, 1),
		createWorker(QUEUES.tasks, 5),
		createWorker(QUEUES.outboundCalls, outboundConcurrency),
	];
	logger.info(
		`[queue] workers started (outbound concurrency=${outboundConcurrency})`,
	);

	const shutdown = async () => {
		logger.info("[queue] shutting down");
		await Promise.all(workers.map((w) => w.close()));
		await closeQueues();
		await closeConnection();
		process.exit(0);
	};
	process.on("SIGINT", shutdown);
	process.on("SIGTERM", shutdown);
}

main().catch((err) => {
	logger.error(err);
	process.exit(1);
});
