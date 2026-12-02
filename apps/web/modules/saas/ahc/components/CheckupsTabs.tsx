"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/tabs";
import { CompanyWide } from "./CompanyWide";
import { MyCheckups } from "./MyCheckups";

export function CheckupsTabs({ isAdmin }: { isAdmin: boolean }) {
	return (
		<div className="space-y-4">
			<Tabs defaultValue="mine">
				{isAdmin && (
					<TabsList>
						<TabsTrigger value="company">Company Wide</TabsTrigger>
						<TabsTrigger value="mine">My Checks</TabsTrigger>
					</TabsList>
				)}
				<TabsContent value="mine">
					<MyCheckups />
				</TabsContent>
				{isAdmin && (
					<TabsContent value="company">
						<CompanyWide />
					</TabsContent>
				)}
			</Tabs>
		</div>
	);
}
