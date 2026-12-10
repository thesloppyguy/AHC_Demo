"use client";
import { config } from "@repo/config";
import { cn } from "@repo/ui/utils";
import { useSession } from "@saas/auth/hooks/use-session";
import { useAppSidebar } from "@saas/shared/components/app-sidebar-context";
import { UserMenu } from "@saas/shared/components/UserMenu";
import { Logo } from "@shared/components/Logo";
import {
	BuildingIcon,
	FileAudioIcon,
	FlaskConicalIcon,
	HeartPulseIcon,
	PhoneCallIcon,
	StethoscopeIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavBar() {
	const pathname = usePathname();
	const { user } = useSession();
	const { open } = useAppSidebar();

	const { useSidebarLayout } = config.ui.saas;

	const isAdmin = user?.role === "admin";

	const menuItems = [
		...(isAdmin
			? [
					{
						label: "Company Overview",
						href: "/app/ahc/overview",
						icon: BuildingIcon,
						isActive: pathname.startsWith("/app/ahc/overview"),
					},
				]
			: []),
		// {
		// 	label: "My Health",
		// 	href: "/app/ahc",
		// 	icon: HeartPulseIcon,
		// 	isActive: pathname === "/app/ahc",
		// },
		...(isAdmin
			? [
					{
						label: "Employees",
						href: "/app/ahc/checkup",
						icon: StethoscopeIcon,
						isActive: pathname.startsWith("/app/ahc/checkup"),
					},
					{
						label: "Outbound Queue",
						href: "/app/ahc/outbound-queue",
						icon: PhoneCallIcon,
						isActive: pathname.startsWith(
							"/app/ahc/outbound-queue",
						),
					},
					{
						label: "Call Logs",
						href: "/app/ahc/call-logs",
						icon: FileAudioIcon,
						isActive: pathname.startsWith("/app/ahc/call-logs"),
					},
				]
			: []),
		{
			label: "Simulation",
			href: "/app/ahc/simulation",
			icon: FlaskConicalIcon,
			isActive: pathname.startsWith("/app/ahc/simulation"),
		},
	];

	return (
		<nav
			className={cn("w-full", {
				"w-full md:fixed md:top-0 md:left-0 md:h-full md:w-[280px] md:bg-background md:transition-[width,transform] md:duration-200":
					useSidebarLayout,
				"md:pointer-events-none md:w-0 md:-translate-x-full md:overflow-hidden md:opacity-0":
					useSidebarLayout && !open,
			})}
		>
			<div
				className={cn("container max-w-6xl py-4", {
					"container max-w-6xl py-4 md:flex md:h-full md:flex-col md:px-4 md:pt-6 md:pb-0":
						useSidebarLayout,
				})}
			>
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div
						className={cn("flex items-center gap-4 md:gap-2", {
							"md:flex md:w-full md:flex-col md:items-stretch md:align-stretch":
								useSidebarLayout,
						})}
					>
						<Link href="/app" className="block md:px-2">
							<Logo />
						</Link>
					</div>

					<div
						className={cn(
							"mr-0 ml-auto flex items-center justify-end gap-4",
							{
								"md:hidden": useSidebarLayout,
							},
						)}
					>
						<UserMenu />
					</div>
				</div>

				<ul
					className={cn(
						"no-scrollbar -mx-4 -mb-4 mt-6 flex list-none items-center justify-start gap-4 overflow-x-auto px-4 text-sm",
						{
							"md:mx-0 md:mt-8 md:mb-0 md:flex md:min-h-0 md:flex-1 md:flex-col md:items-stretch md:gap-1.5 md:overflow-y-auto md:overflow-x-hidden md:px-0":
								useSidebarLayout,
						},
					)}
				>
					{menuItems.map((menuItem) => (
						<li key={menuItem.href}>
							<Link
								href={menuItem.href}
								prefetch
								className={cn(
									"flex items-center gap-2.5 whitespace-nowrap font-medium transition-colors",
									useSidebarLayout
										? cn(
												"border-b-2 px-1 pb-3 md:w-full md:rounded-xl md:border-0 md:px-3 md:py-2.5",
												menuItem.isActive
													? "border-primary text-primary md:border-transparent md:bg-primary md:text-primary-foreground md:shadow-sm"
													: "border-transparent text-foreground/70 md:hover:bg-primary/10 md:hover:text-foreground",
											)
										: cn(
												"border-b-2 px-1 pb-3",
												menuItem.isActive
													? "border-primary font-bold text-primary"
													: "border-transparent text-foreground/70",
											),
								)}
							>
								<menuItem.icon
									className={cn(
										"size-4 shrink-0",
										menuItem.isActive
											? useSidebarLayout
												? "text-primary md:text-primary-foreground"
												: "text-primary"
											: "opacity-60",
									)}
								/>
								<span>{menuItem.label}</span>
							</Link>
						</li>
					))}
				</ul>

				<div
					className={cn(
						"mt-auto mb-0 hidden border-t border-border/60 p-3",
						{
							"md:block": useSidebarLayout,
						},
					)}
				>
					<UserMenu showUserName />
				</div>
			</div>
		</nav>
	);
}
