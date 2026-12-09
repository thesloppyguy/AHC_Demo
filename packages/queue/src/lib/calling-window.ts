import { outboundCpsIntervalMs } from "./outbound-config";

const IST = "Asia/Kolkata";

function intEnv(name: string, fallback: number): number {
	const raw = process.env[name]?.trim();
	if (!raw) return fallback;
	const n = Number(raw);
	return Number.isFinite(n) ? n : fallback;
}

/** Inclusive start hour in IST (default 10 = 10:00). */
export function outboundWindowStartHour(): number {
	return intEnv("OUTBOUND_WINDOW_START_HOUR", 10);
}

/** Exclusive end hour in IST (default 20 = 20:00 / 8 PM). */
export function outboundWindowEndHour(): number {
	return intEnv("OUTBOUND_WINDOW_END_HOUR", 20);
}

function istParts(date: Date) {
	const parts = new Intl.DateTimeFormat("en-GB", {
		timeZone: IST,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hour12: false,
	}).formatToParts(date);
	const get = (type: string) =>
		Number(parts.find((p) => p.type === type)?.value ?? "0");
	return {
		year: get("year"),
		month: get("month"),
		day: get("day"),
		hour: get("hour"),
		minute: get("minute"),
		second: get("second"),
	};
}

/** Convert an IST wall-clock time to a UTC Date. */
function dateFromIstParts(
	year: number,
	month: number,
	day: number,
	hour: number,
	minute = 0,
	second = 0,
): Date {
	// IST is always UTC+05:30.
	const utcMs = Date.UTC(year, month - 1, day, hour - 5, minute - 30, second);
	return new Date(utcMs);
}

export function isWithinOutboundCallingWindow(now = new Date()): boolean {
	const { hour } = istParts(now);
	const start = outboundWindowStartHour();
	const end = outboundWindowEndHour();
	return hour >= start && hour < end;
}

/**
 * Next time a call may start at or after `from`, clamped into the IST window
 * and spaced by CPS for `slotIndex` (0-based) within a batch.
 */
export function nextOutboundSlotAt(slotIndex: number, from = new Date()): Date {
	const intervalMs = outboundCpsIntervalMs();
	let cursor = new Date(from.getTime() + slotIndex * intervalMs);
	const startHour = outboundWindowStartHour();
	const endHour = outboundWindowEndHour();

	for (let guard = 0; guard < 14; guard += 1) {
		const p = istParts(cursor);
		const windowStart = dateFromIstParts(
			p.year,
			p.month,
			p.day,
			startHour,
			0,
			0,
		);
		const windowEnd = dateFromIstParts(p.year, p.month, p.day, endHour, 0, 0);

		if (cursor < windowStart) {
			cursor = new Date(windowStart.getTime() + slotIndex * intervalMs);
			continue;
		}
		if (cursor >= windowEnd) {
			// Move to next day's window start, then re-apply slot offset.
			const nextDay = dateFromIstParts(
				p.year,
				p.month,
				p.day + 1,
				startHour,
				0,
				0,
			);
			cursor = new Date(nextDay.getTime() + slotIndex * intervalMs);
			continue;
		}
		return cursor;
	}

	return cursor;
}

export function msUntil(date: Date, now = new Date()): number {
	return Math.max(0, date.getTime() - now.getTime());
}
