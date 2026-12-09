import { Card, CardContent } from "@repo/ui/card";

export default function ExceptionsPage() {
	return (
		<Card>
			<CardContent className="p-6 text-sm">
				Exception queues are unavailable while the app runs on the
				employee-master schema.
			</CardContent>
		</Card>
	);
}
