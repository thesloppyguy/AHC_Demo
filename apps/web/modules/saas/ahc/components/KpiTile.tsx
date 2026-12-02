import { Badge } from "@repo/ui/badge";
import { Card, CardContent } from "@repo/ui/card";

export type KpiTag =
	| "Baseline"
	| "Estimate"
	| "Assumption"
	| "Target"
	| "Calculated";

/** One headline number with its label, a short explanation and how it was derived. */
export function KpiTile({
	label,
	value,
	hint,
	tag,
	tone,
}: {
	label: string;
	value: string;
	hint: string;
	tag: KpiTag;
	/** Optional status colour for the value (never colour-only: the hint explains it). */
	tone?: "good" | "warn" | "bad";
}) {
	const toneClass =
		tone === "good"
			? "text-emerald-700 dark:text-emerald-300"
			: tone === "warn"
				? "text-amber-700 dark:text-amber-300"
				: tone === "bad"
					? "text-red-700 dark:text-red-300"
					: "";
	return (
		<Card>
			<CardContent className="space-y-1 pt-6">
				<div className="flex items-center justify-between gap-2">
					<span className="text-muted-foreground text-sm">
						{label}
					</span>
					<Badge variant="outline">{tag}</Badge>
				</div>
				<div className={`font-semibold text-3xl ${toneClass}`}>
					{value}
				</div>
				<div className="text-muted-foreground text-xs">{hint}</div>
			</CardContent>
		</Card>
	);
}
