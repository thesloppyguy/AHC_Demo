import { cn } from "@repo/ui/utils";

export function Logo({
	withLabel = true,
	className,
}: {
	className?: string;
	withLabel?: boolean;
}) {
	return (
		<span
			className={cn(
				"flex items-center font-semibold text-foreground leading-none",
				className,
			)}
		>
			{withLabel ? (
				<>
					{/* eslint-disable-next-line @next/next/no-img-element */}
					<img
						src="/images/lokibots-logo.svg"
						alt="LokiBots"
						width={140}
						height={64}
						className="h-8 w-auto dark:hidden"
					/>
					{/* eslint-disable-next-line @next/next/no-img-element */}
					<img
						src="/images/lokibots-logo-white.svg"
						alt="LokiBots"
						width={140}
						height={64}
						className="hidden h-8 w-auto dark:block"
					/>
				</>
			) : (
				// eslint-disable-next-line @next/next/no-img-element
				<img
					src="/images/lokibots-mark.svg"
					alt="LokiBots"
					width={32}
					height={24}
					className="h-8 w-auto"
				/>
			)}
		</span>
	);
}
