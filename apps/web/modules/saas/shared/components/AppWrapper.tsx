"use client";

import { config } from "@repo/config";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/utils";
import {
	AhcCopilotProvider,
	AhcCopilotRail,
	AhcCopilotSheet,
	useAhcCopilot,
} from "@saas/ahc/components/AhcCopilot";
import {
	AppSidebarProvider,
	useAppSidebar,
} from "@saas/shared/components/app-sidebar-context";
import { NavBar } from "@saas/shared/components/NavBar";
import { BotMessageSquareIcon, PanelLeftIcon } from "lucide-react";
import type { PropsWithChildren } from "react";

function AppShell({ children }: PropsWithChildren) {
	const { open, toggle } = useAppSidebar();
	const { open: copilotOpen, setOpen: setCopilotOpen } = useAhcCopilot();
	const useSidebarLayout = config.ui.saas.useSidebarLayout;

	return (
		<div className="flex h-svh flex-col overflow-hidden bg-background">
			<div>
				<NavBar />
			</div>
			<div
				className={cn(
					"flex min-h-0 flex-1 gap-4 py-4 md:pr-4",
					useSidebarLayout &&
						cn(
							"transition-[margin] duration-200",
							open ? "md:ml-[280px]" : "md:ml-0",
						),
				)}
			>
				<main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-3xl border border-border/50 bg-card shadow-sm">
					{useSidebarLayout && (
						<header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border/70 px-4 md:px-5">
							<Button
								type="button"
								variant="ghost"
								size="icon"
								className="-ml-1"
								aria-label={
									open ? "Collapse sidebar" : "Expand sidebar"
								}
								onClick={toggle}
							>
								<PanelLeftIcon className="size-4" />
							</Button>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								aria-label={
									copilotOpen
										? "Close AHC agent"
										: "Open AHC agent"
								}
								onClick={() => setCopilotOpen(!copilotOpen)}
							>
								<BotMessageSquareIcon className="size-4" />
							</Button>
						</header>
					)}
					<div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-6 md:px-8 md:py-8">
						{children}
					</div>
				</main>
				<AhcCopilotRail />
			</div>
			<AhcCopilotSheet />
		</div>
	);
}

export function AppWrapper({ children }: PropsWithChildren) {
	return (
		<AppSidebarProvider>
			<AhcCopilotProvider>
				<AppShell>{children}</AppShell>
			</AhcCopilotProvider>
		</AppSidebarProvider>
	);
}
