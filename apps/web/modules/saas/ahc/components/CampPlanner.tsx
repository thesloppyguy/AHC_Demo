"use client";

import { Badge } from "@repo/ui/badge";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useQuery } from "@tanstack/react-query";
import { TentIcon } from "lucide-react";
import Link from "next/link";

export function CampPlanner() {
	const demand = useQuery(orpc.ahc.admin.camps.queryOptions());

	return (
		<div className="space-y-6">
			<header className="space-y-1">
				<h1 className="font-semibold text-2xl">Camp demand</h1>
				<p className="text-muted-foreground text-sm">
					Employees who asked for an on-site camp, by area. A camp
					goes ahead once enough people ask. Remote-site camp plans
					are approved on the{" "}
					<Link
						href="/app/ahc/approvals"
						className="text-primary underline-offset-2 hover:underline"
					>
						Approvals page
					</Link>
					.
				</p>
			</header>

			<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
				{(demand.data ?? []).map((d) => (
					<div
						key={`${d.city}-${d.locality}`}
						className="flex items-start gap-3 rounded-xl border p-3 text-sm"
					>
						<TentIcon className="mt-0.5 size-4 shrink-0 text-primary" />
						<div className="space-y-1">
							<div className="flex items-center gap-2 font-medium">
								{d.locality}, {d.city}
								<Badge
									variant={
										d.status === "SUGGEST_CAMP"
											? "default"
											: "outline"
									}
								>
									{d.count} of {d.threshold}
								</Badge>
							</div>
							<p className="text-foreground/70 text-xs">
								{d.rationale}
							</p>
						</div>
					</div>
				))}
			</div>
		</div>
	);
}
