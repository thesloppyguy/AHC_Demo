/** Claims models were removed with the Myzone employee-master schema rewrite. */

export async function listAhcClaimQueue() {
	return [];
}

export async function getAhcClaim(_id: string) {
	return null;
}

export async function createAhcClaim(_data: unknown) {
	throw new Error("AHC claims are not available with the employee-master schema.");
}

export async function getAhcClaimFile(_id: string) {
	return null;
}

export async function addAhcClaimNote(_data: unknown) {
	throw new Error("AHC claims are not available with the employee-master schema.");
}

export async function decideAhcClaim(_data: unknown) {
	throw new Error("AHC claims are not available with the employee-master schema.");
}
