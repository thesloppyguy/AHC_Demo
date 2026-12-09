# @repo/queue

Background jobs and daily (cron) schedules, built on [BullMQ](https://docs.bullmq.io) and Redis.

- **Queue a job** from anywhere (API route, server action, oRPC procedure) with `enqueue()`.
- **Schedule a recurring job** by adding a line to `SCHEDULES`.
- A separate **worker process** runs the jobs. Nothing runs until the worker is up.

## Setup

1. Run Redis (e.g. `brew install redis && brew services start redis`).
2. Add to the root `.env`:
   ```bash
   REDIS_URL="redis://localhost:6379"
   QUEUE_TIMEZONE="Asia/Kolkata"   # IANA tz for cron schedules, defaults to UTC
   ```
3. Start the worker:
   ```bash
   pnpm --filter @repo/queue worker       # once
   pnpm --filter @repo/queue worker:dev   # watch mode
   ```

The worker is not part of `pnpm dev`, so the rest of the app still starts without Redis.
Calling `enqueue()` without a running Redis throws, so only call it where a failure is acceptable or wrap it in try/catch.

## Queue a job from anywhere

Add the package to the app or package that needs it (once):

```bash
pnpm --filter @repo/web add @repo/queue@workspace:*     # or @repo/api, etc.
```

Then:

```ts
import { enqueue } from "@repo/queue";

// Run as soon as a worker is free
await enqueue("send-email", {
	to: "user@example.com",
	subject: "Hello",
	body: "Hi there",
});

// Run once, later
await enqueue("send-email", payload, { delay: 60 * 60 * 1000 }); // in 1 hour

// Other useful BullMQ options (all optional)
await enqueue("send-email", payload, {
	attempts: 5,                 // default is 3
	priority: 1,                 // lower number = higher priority
	jobId: `welcome-${userId}`,  // dedupes: a job with the same id is not added twice
});
```

`enqueue(name, data, opts?)` is fully typed. `data` must match the payload declared for `name` in `JobPayloads`, and `opts` is BullMQ's `JobsOptions`. It returns the BullMQ `Job`, and `job.id` is its id.

## Schedule a daily (recurring) job

Recurring jobs live in [src/schedules.ts](src/schedules.ts):

```ts
export const SCHEDULES: Schedule[] = [
	{ id: "daily-housekeeping", pattern: "0 2 * * *", job: "daily-housekeeping" }, // 02:00 every day
	{ id: "weekly-report", pattern: "0 9 * * 1", job: "weekly-report" },           // Mondays 09:00
];
```

- `id` is stable. Re-registering the same id updates the schedule instead of duplicating it.
- `pattern` is a standard 5-field cron expression, evaluated in `QUEUE_TIMEZONE`.
- Schedules are registered every time the worker starts, and removing a line removes its schedule.
- Recurring jobs run on the `scheduled` queue, which has concurrency 1.

Recurring jobs take no input (`data` is `{}`), so declare them as `Record<string, never>` in `JobPayloads`.

## Add a new job type

1. **Declare the payload** in [src/queues.ts](src/queues.ts):
   ```ts
   export interface JobPayloads {
   	// ...
   	"send-reminder": { appointmentId: string };
   }
   ```
2. **Write the handler** in `src/jobs/send-reminder.ts`:
   ```ts
   import type { Job } from "bullmq";
   import type { JobPayloads } from "../queues";

   export async function sendReminder(job: Job<JobPayloads["send-reminder"]>) {
   	const { appointmentId } = job.data;
   	// do the work; throw to trigger a retry
   }
   ```
3. **Register it** in the `handlers` map in [src/worker.ts](src/worker.ts):
   ```ts
   "send-reminder": sendReminder,
   ```
4. **Use it**: call `enqueue("send-reminder", { appointmentId })`, or add it to `SCHEDULES` if it should recur.

Handlers run in the worker process, not in Next.js. They can import `@repo/database` and other workspace packages, but not anything that depends on a request context (cookies, headers).

### Employee sync

`employee-sync` pulls:
1. Myzone employee master per IC (SAP CPI `AHCAPI`)
2. AHC dashboard history (Azure APIM `getAHCDashboard`) into `AhcAppointment`

Both HTTP calls use **retry-until-success** with exponential backoff (`AHC_SYNC_RETRY_BASE_MS` / `AHC_SYNC_RETRY_MAX_MS`). Each attempt and outcome is written to `AhcAuditLog` and shown on Company Overview → Worker audit trail.

## How it fits together

| Queue            | Used for                                      | Worker concurrency              |
| ---------------- | --------------------------------------------- | ------------------------------- |
| `scheduled`      | cron jobs from `SCHEDULES`                    | 1                               |
| `tasks`          | ad-hoc jobs from `enqueue()`                  | 5                               |
| `outbound-calls` | LiveKit SIP dials for eligible employees      | `OUTBOUND_MAX_CONCURRENT_CALLS` |

### Outbound calls

Calling window: **10:00–20:00 Asia/Kolkata** (`OUTBOUND_WINDOW_START_HOUR` / `OUTBOUND_WINDOW_END_HOUR`).

1. `schedule-outbound-calls` (weekdays 09:55) adds eligible employees to `AhcOutboundQueueItem` (durable queue).
2. `dispatch-outbound-queue` (every minute 10–19 IST) releases `PENDING` items into the dial worker, paced by CPS and capped by concurrency.
3. `outbound-call` creates a LiveKit room, dispatches `LIVEKIT_AGENT_OUTBOUND`, and dials via `LIVEKIT_SIP_OUTBOUND_TRUNK_ID`. Skips paused/cancelled items; defers outside the window.

Admin UI: `/app/ahc/outbound-queue` — list, manual add, pause, unpause, remove.

Eligibility (Myzone master): dialable phone, not in 12‑month cooldown after last AHC, tenure ≥ 12 months (or age ≥ 40 outside cooldown). Manual add can `force` past eligibility.

Defaults (in `queues.ts`): 3 attempts with exponential backoff starting at 5s. Completed jobs are kept for 24h and failed jobs for 7 days. A job whose name has no entry in the `handlers` map fails with `No handler for job "<name>"`.

## Files

```
index.ts                  public API: enqueue, getQueue, QUEUES, SCHEDULES, registerSchedules
src/connection.ts         shared Redis connection (REDIS_URL)
src/queues.ts             queue names, JobPayloads, enqueue()
src/schedules.ts          recurring jobs (cron)
src/worker.ts             worker process entrypoint + handler registry
src/jobs/                 job handlers
```

## Deployment

The worker is a separate long-running process (`pnpm --filter @repo/queue worker`, with the env vars above). The root Dockerfile only builds `@repo/web`, so deploy the worker separately and point it and the web app at the same `REDIS_URL`. Run a single worker instance, or several if you want more throughput. Schedules are idempotent, so extra instances don't duplicate daily jobs.
