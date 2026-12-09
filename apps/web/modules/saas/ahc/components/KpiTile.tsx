import type { LucideIcon } from "lucide-react";

export type KpiTag =
	| "Baseline"
	| "Estimate"
	| "Assumption"
	| "Target"
	| "Calculated";

/** Workforce-pulse style KPI: icon, uppercase label, value, hint, optional bar. */
export function KpiTile({
	label,
	value,
	icon: Icon,
	tone,
	progress,
}: {
	label: string;
	value: string;
	icon: LucideIcon;
	tag?: KpiTag;
	/** Optional status colour for the value (never colour-only: the hint explains it). */
	tone?: "good" | "warn" | "bad";
	/** Optional 0–100 fill shown as an accent progress bar. */
	progress?: number;
}) {
	const toneClass =
		tone === "good"
			? "text-emerald-600 dark:text-emerald-400"
			: tone === "warn"
				? "text-amber-600 dark:text-amber-400"
				: tone === "bad"
					? "text-rose-600 dark:text-rose-400"
					: "text-foreground";

	const clamped =
		typeof progress === "number"
			? Math.max(0, Math.min(100, progress))
			: null;

	return (
		<div className="flex h-full flex-col rounded-2xl border border-border/80 bg-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
			<div className="mb-4 flex size-9 items-center justify-center rounded-full bg-[rgba(240,106,37,0.12)] text-[#e85d1c]">
				<Icon className="size-4" strokeWidth={2.25} aria-hidden />
			</div>
			<div className="mb-2 font-medium text-[11px] text-[#e85d1c]/uppercase tracking-[0.14em]">
				{label}
			</div>
			<div
				className={`font-semibold text-3xl tracking-tight tabular-nums ${toneClass}`}
			>
				{value}
			</div>
			{clamped !== null ? (
				<div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[rgba(240,106,37,0.12)]">
					<div
						className="h-full rounded-full bg-[#e85d1c] transition-[width] duration-500 ease-out"
						style={{ width: `${clamped}%` }}
					/>
				</div>
			) : null}
		</div>
	);
}
