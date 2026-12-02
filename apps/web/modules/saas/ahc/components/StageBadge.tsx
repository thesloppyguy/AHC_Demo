import { Badge } from "@repo/ui/badge";

const STAGE_STYLE: Record<string, string> = {
	"SSC reminder": "bg-blue-500/15 text-blue-700 dark:text-blue-300",
	"HRBP follow-up": "bg-amber-500/15 text-amber-700 dark:text-amber-300",
	"Talent Management":
		"bg-orange-500/15 text-orange-700 dark:text-orange-300",
	"Head of HR SSC": "bg-red-500/15 text-red-700 dark:text-red-300",
};

/** Escalation stage shown by its plain name. */
export function StageBadge({ stage }: { stage: string }) {
	return <Badge className={STAGE_STYLE[stage] ?? ""}>{stage}</Badge>;
}
