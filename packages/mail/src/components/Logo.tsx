import { Img } from "@react-email/components";
import React from "react";

const LOGO_URL =
	"https://cdn.prod.website-files.com/5f83f66bf4e71b5523030f96/5f84048116bd79b3edc1e74f_Logo.svg";

export function Logo({ withLabel = true }: { withLabel?: boolean }) {
	return (
		<span className="flex items-center font-semibold text-primary leading-none">
			<Img
				src={LOGO_URL}
				alt="LokiBots"
				width={withLabel ? 140 : 32}
				height={withLabel ? 64 : 32}
				style={{
					display: "block",
					height: withLabel ? 32 : 28,
					width: "auto",
				}}
			/>
		</span>
	);
}
