import { Badge } from "@repo/ui/badge";
import { ShieldCheckIcon } from "lucide-react";

/** Statutory 40+ note and the privacy rule: status only, never clinical results. */
export function ComplianceBanner({ statutory }: { statutory?: boolean }) {
	return (
		<div className="flex flex-wrap items-center gap-3 rounded-xl border bg-muted/40 p-3 text-sm">
			<ShieldCheckIcon className="size-4 shrink-0 text-primary" />
			<p className="text-foreground/70 flex-1">
				{statutory
					? "A free annual medical examination is required for you under the OSH rules. "
					: ""}
				We keep only the status, date and provider of your check-up.
				Clinical results never enter this system.
			</p>
			{statutory && <Badge>Statutory 40+</Badge>}
		</div>
	);
}
