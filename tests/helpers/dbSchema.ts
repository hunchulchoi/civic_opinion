import { Client } from "pg";
import { randomBytes } from "node:crypto";

export async function withTestSchema(
  fn: (client: Client, schema: string) => Promise<void>,
): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL required for integration tests");
  const schema = `t_${randomBytes(6).toString("hex")}`;
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`SET search_path TO ${schema}`);
    await fn(client, schema);
  } finally {
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await client.end();
  }
}

export async function connectSchema(schema: string): Promise<Client> {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  await client.query(`SET search_path TO ${schema}`);
  return client;
}
