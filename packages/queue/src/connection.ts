import IORedis from "ioredis";

let connection: IORedis | undefined;

/**
 * Shared Redis connection for queues. Workers need `maxRetriesPerRequest: null`
 * (BullMQ requirement), so we use it everywhere.
 */
export function getConnection(): IORedis {
	if (!connection) {
		const url = process.env.REDIS_URL;
		if (!url) {
			throw new Error("REDIS_URL is not set");
		}
		connection = new IORedis(url, { maxRetriesPerRequest: null });
	}
	return connection;
}

export async function closeConnection() {
	await connection?.quit();
	connection = undefined;
}
