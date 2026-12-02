import { expect, test } from "@playwright/test";

// The HR pages are admin only. Without a session they must send you to login.
test.describe("AHC admin pages", () => {
	for (const path of ["exceptions", "escalations", "camps"]) {
		test(`/app/ahc/${path} redirects to login when signed out`, async ({
			page,
		}) => {
			await page.goto(`/app/ahc/${path}`);
			await expect(page).toHaveURL(/\/auth\/login/);
		});
	}
});

test("/app/ahc/approvals redirects to login when signed out", async ({
	page,
}) => {
	await page.goto("/app/ahc/approvals");
	await expect(page).toHaveURL(/\/auth\/login/);
});
