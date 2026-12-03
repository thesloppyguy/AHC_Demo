import { logger } from "@repo/logs";
import { type Job, Worker } from "bullmq";
import { closeConnection, getConnection } from "./connection";
import { dailyHousekeeping } from "./jobs/daily-housekeeping";
import { sendEmail } from "./jobs/send-email";
import { closeQueues, QUEUES, type QueueName } from "./queues";
import { registerSchedules } from "./schedules";

const handlers: Record<string, (job: Job<any>) => Promise<void>> = {
	"daily-housekeeping": dailyHousekeeping,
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
		{ connection: getConnection(), concurrency },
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

	const workers = [
		createWorker(QUEUES.scheduled, 1),
		createWorker(QUEUES.tasks, 5),
	];
	logger.info("[queue] workers started");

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
