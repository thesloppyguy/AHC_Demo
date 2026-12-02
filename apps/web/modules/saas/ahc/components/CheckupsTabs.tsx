"use client";

import { CompanyWide } from "./CompanyWide";

export function CheckupsTabs({ isAdmin }: { isAdmin: boolean }) {
	return (
		<div className="space-y-4">
			<CompanyWide />
		</div>
	);
}
