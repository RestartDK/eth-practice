import { Hono } from "hono";
import { cors } from "hono/cors";

import { TicketingError, type TicketingStore } from "./db";

async function readJsonBody<T>(request: Request) {
  try {
    return (await request.json()) as T;
  } catch {
    throw new TicketingError(400, "Request body must be valid JSON.");
  }
}

function toId(value: string, label: string) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new TicketingError(400, `${label} must be a positive integer.`);
  }

  return parsed;
}

export function createTicketingApp(store: TicketingStore) {
  const app = new Hono();

  app.use("/*", cors({ origin: "*" }));

  app.onError((error, c) => {
    if (error instanceof TicketingError) {
      return c.json({ error: error.message }, error.statusCode);
    }

    console.error(error);
    return c.json({ error: "Unexpected server error." }, 500);
  });

  app.get("/", (c) => c.json({ name: "exercise-2-backend", status: "ok" }));
  app.get("/api/health", (c) => c.json({ status: "ok" }));

  app.get("/api/users", (c) => c.json(store.listUsers()));
  app.get("/api/events", (c) => c.json(store.listEvents()));
  app.get("/api/listings", (c) => c.json(store.listListings()));
  app.get("/api/users/:userId/tickets", (c) => {
    const userId = toId(c.req.param("userId"), "User id");
    return c.json(store.listUserTickets(userId));
  });

  app.post("/api/events", async (c) => {
    const body = await readJsonBody<{
      actorUserId: number;
      title: string;
      location: string;
      eventDate: string;
      priceCents: number;
      totalTickets: number;
    }>(c.req.raw);

    return c.json(store.createEvent(body), 201);
  });

  app.post("/api/events/:eventId/purchase", async (c) => {
    const eventId = toId(c.req.param("eventId"), "Event id");
    const body = await readJsonBody<{ actorUserId: number }>(c.req.raw);
    return c.json(store.purchaseTicket(body.actorUserId, eventId), 201);
  });

  app.post("/api/tickets/:ticketId/transfer", async (c) => {
    const ticketId = toId(c.req.param("ticketId"), "Ticket id");
    const body = await readJsonBody<{ actorUserId: number; toUserId: number }>(c.req.raw);
    return c.json(store.transferTicket(ticketId, body.actorUserId, body.toUserId));
  });

  app.post("/api/tickets/:ticketId/list", async (c) => {
    const ticketId = toId(c.req.param("ticketId"), "Ticket id");
    const body = await readJsonBody<{ actorUserId: number; listedPriceCents: number }>(c.req.raw);
    return c.json(store.listTicket(ticketId, body.actorUserId, body.listedPriceCents));
  });

  app.post("/api/tickets/:ticketId/cancel-listing", async (c) => {
    const ticketId = toId(c.req.param("ticketId"), "Ticket id");
    const body = await readJsonBody<{ actorUserId: number }>(c.req.raw);
    return c.json(store.cancelListing(ticketId, body.actorUserId));
  });

  app.post("/api/tickets/:ticketId/buy-listed", async (c) => {
    const ticketId = toId(c.req.param("ticketId"), "Ticket id");
    const body = await readJsonBody<{ actorUserId: number }>(c.req.raw);
    return c.json(store.buyListedTicket(ticketId, body.actorUserId));
  });

  return app;
}
