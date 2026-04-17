import path from "node:path";
import { mkdir } from "node:fs/promises";

import { createTicketingApp } from "./app";
import { createDatabase, createTicketingStore } from "./db";

const port = Number(process.env.PORT ?? 3001);
const databasePath = process.env.DATABASE_PATH ?? path.join(import.meta.dir, "..", "data", "ticketing.sqlite");

await mkdir(path.dirname(databasePath), { recursive: true });

const db = createDatabase(databasePath);
const store = createTicketingStore(db);
const app = createTicketingApp(store);

if (import.meta.main) {
  Bun.serve({
    port,
    fetch: app.fetch,
  });

  console.log(`Exercise 2 backend listening on http://localhost:${port}`);
  console.log(`Database path: ${databasePath}`);
}
