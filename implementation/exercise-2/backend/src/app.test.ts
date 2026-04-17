import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import { createTicketingApp } from "./app";
import { createDatabase, createTicketingStore } from "./db";

let db: ReturnType<typeof createDatabase>;
let app: ReturnType<typeof createTicketingApp>;

beforeEach(() => {
  db = createDatabase(":memory:");
  app = createTicketingApp(createTicketingStore(db));
});

afterEach(() => {
  db.close();
});

describe("exercise-2 backend", () => {
  test("returns seeded users and events", async () => {
    const usersResponse = await app.request("/api/users");
    const eventsResponse = await app.request("/api/events");

    const users = await usersResponse.json();
    const events = await eventsResponse.json();

    expect(usersResponse.status).toBe(200);
    expect(users).toHaveLength(3);
    expect(eventsResponse.status).toBe(200);
    expect(events).toHaveLength(2);
  });

  test("rejects event creation by non-admin users", async () => {
    const response = await app.request("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actorUserId: 2,
        title: "Student Meetup",
        location: "Lab 2",
        eventDate: new Date(Date.now() + 86_400_000).toISOString(),
        priceCents: 1200,
        totalTickets: 15,
      }),
    });

    const payload = await response.json();

    expect(response.status).toBe(403);
    expect(payload.error).toBe("Only admin users can create events.");
  });

  test("supports an end-to-end buy, list, and resale flow", async () => {
    const purchaseResponse = await app.request("/api/events/1/purchase", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actorUserId: 2 }),
    });
    const purchasedTicket = await purchaseResponse.json();

    expect(purchaseResponse.status).toBe(201);
    expect(purchasedTicket.ownerUserId).toBe(2);

    const listResponse = await app.request(`/api/tickets/${purchasedTicket.id}/list`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actorUserId: 2, listedPriceCents: 3100 }),
    });

    expect(listResponse.status).toBe(200);

    const listingsResponse = await app.request("/api/listings");
    const listings = await listingsResponse.json();

    expect(listingsResponse.status).toBe(200);
    expect(listings).toHaveLength(1);
    expect(listings[0]?.listedPriceCents).toBe(3100);

    const resaleResponse = await app.request(`/api/tickets/${purchasedTicket.id}/buy-listed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actorUserId: 3 }),
    });
    const resoldTicket = await resaleResponse.json();

    expect(resaleResponse.status).toBe(200);
    expect(resoldTicket.ownerUserId).toBe(3);
    expect(resoldTicket.listed).toBe(false);

    const aliceTicketsResponse = await app.request("/api/users/2/tickets");
    const bobTicketsResponse = await app.request("/api/users/3/tickets");

    const aliceTickets = await aliceTicketsResponse.json();
    const bobTickets = await bobTicketsResponse.json();

    expect(aliceTickets).toHaveLength(0);
    expect(bobTickets).toHaveLength(1);
  });

  test("supports admin event creation and customer transfer", async () => {
    const createResponse = await app.request("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actorUserId: 1,
        title: "Zero Knowledge Night",
        location: "Auditorium B",
        eventDate: new Date(Date.now() + 21 * 86_400_000).toISOString(),
        priceCents: 2000,
        totalTickets: 20,
      }),
    });
    const newEvent = await createResponse.json();

    expect(createResponse.status).toBe(201);
    expect(newEvent.title).toBe("Zero Knowledge Night");

    const purchaseResponse = await app.request(`/api/events/${newEvent.id}/purchase`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actorUserId: 2 }),
    });
    const purchasedTicket = await purchaseResponse.json();

    const transferResponse = await app.request(`/api/tickets/${purchasedTicket.id}/transfer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actorUserId: 2, toUserId: 3 }),
    });
    const transferredTicket = await transferResponse.json();

    expect(transferResponse.status).toBe(200);
    expect(transferredTicket.ownerUserId).toBe(3);
  });
});
