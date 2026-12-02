"use client";

import { DropdownMenuSub } from "@radix-ui/react-dropdown-menu";
import { authClient } from "@repo/auth/client";
import { config } from "@repo/config";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuPortal,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { useSession } from "@saas/auth/hooks/use-session";
import { UserAvatar } from "@shared/components/UserAvatar";
import {
	HardDriveIcon,
	LogOutIcon,
	MoonIcon,
	SettingsIcon,
	ShieldIcon,
	SunIcon,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

export function UserMenu({ showUserName }: { showUserName?: boolean }) {
	const t = useTranslations();
	const { user } = useSession();
	const { setTheme: setCurrentTheme, theme: currentTheme } = useTheme();
	const [theme, setTheme] = useState<string>(currentTheme ?? "system");
	// Radix Menu generates useId-based attrs that can mismatch under Next/React 19 SSR.
	// Render the visible trigger on both sides first; attach the menu after mount.
	const [menuReady, setMenuReady] = useState(false);

	useEffect(() => {
		setMenuReady(true);
	}, []);

	const colorModeOptions = [
		{
			value: "system",
			label: "System",
			icon: HardDriveIcon,
		},
		{
			value: "light",
			label: "Light",
			icon: SunIcon,
		},
		{
			value: "dark",
			label: "Dark",
			icon: MoonIcon,
		},
	];

	const onLogout = () => {
		authClient.signOut({
			fetchOptions: {
				onSuccess: async () => {
					window.location.href = new URL(
						config.auth.redirectAfterLogout,
						window.location.origin,
					).toString();
				},
			},
		});
	};

	if (!user) {
		return null;
	}

	const { name, email, image } = user;

	const trigger = (
		<button
			type="button"
			className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl outline-hidden focus-visible:ring-2 focus-visible:ring-primary md:px-2 md:py-2 md:hover:bg-primary/10"
			aria-label="User menu"
		>
			<span className="flex items-center gap-2">
				<UserAvatar name={name ?? ""} avatarUrl={image} />
				{showUserName && (
					<span className="text-left leading-tight">
						<span className="font-medium text-sm">{name}</span>
						<span className="block text-xs opacity-70">
							{email}
						</span>
					</span>
				)}
			</span>
		</button>
	);

	if (!menuReady) {
		return trigger;
	}

	return (
		<DropdownMenu modal={false}>
			<DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>

			<DropdownMenuContent align="end">
				<DropdownMenuLabel>
					{name}
					<span className="block font-normal text-xs opacity-70">
						{email}
					</span>
				</DropdownMenuLabel>

				<DropdownMenuSeparator />

				{user.role === "admin" && (
					<DropdownMenuItem asChild>
						<Link href="/app/admin">
							<ShieldIcon className="mr-2 size-4" />
							{t("app.menu.admin")}
						</Link>
					</DropdownMenuItem>
				)}

				<DropdownMenuItem asChild>
					<Link href="/app/settings">
						<SettingsIcon className="mr-2 size-4" />
						{t("app.userMenu.settings")}
					</Link>
				</DropdownMenuItem>

				{/* Color mode selection */}
				<DropdownMenuSub>
					<DropdownMenuSubTrigger>
						<SunIcon className="mr-2 size-4" />
						Theme
					</DropdownMenuSubTrigger>
					<DropdownMenuPortal>
						<DropdownMenuSubContent>
							<DropdownMenuRadioGroup
								value={theme}
								onValueChange={(value) => {
									setTheme(value);
									setCurrentTheme(value);
								}}
							>
								{colorModeOptions.map((option) => (
									<DropdownMenuRadioItem
										key={option.value}
										value={option.value}
									>
										<option.icon className="mr-2 size-4 opacity-50" />
										{option.label}
									</DropdownMenuRadioItem>
								))}
							</DropdownMenuRadioGroup>
						</DropdownMenuSubContent>
					</DropdownMenuPortal>
				</DropdownMenuSub>

				<DropdownMenuSeparator />

				<DropdownMenuItem onClick={onLogout}>
					<LogOutIcon className="mr-2 size-4" />
					{t("app.userMenu.logout")}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
