/**
 * Legacy CSV seed for the demo AHC schema.
 *
 * Employee data now comes from the daily Myzone sync:
 *   pnpm --filter @repo/queue worker
 *
 * This script is intentionally disabled against the employee-master schema.
 */

console.error(
	"seed-ahc is disabled. Use the employee-sync queue job to load Myzone employee master data.",
);
process.exit(1);
