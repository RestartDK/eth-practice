import { Database } from "bun:sqlite";

export type UserRole = "admin" | "customer";

export type UserRecord = {
  id: number;
  name: string;
  role: UserRole;
};

export type EventRecord = {
  id: number;
  title: string;
  location: string;
  eventDate: string;
  priceCents: number;
  totalTickets: number;
  ticketsRemaining: number;
  createdBy: number;
  createdByName: string;
};

export type TicketRecord = {
  id: number;
  eventId: number;
  eventTitle: string;
  eventDate: string;
  location: string;
  ownerUserId: number;
  ownerName: string;
  listed: boolean;
  listedPriceCents: number | null;
  originalPriceCents: number;
};

export class TicketingError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "TicketingError";
  }
}

type EventRow = {
  id: number;
  title: string;
  location: string;
  event_date: string;
  price_cents: number;
  total_tickets: number;
  tickets_remaining: number;
  created_by: number;
  created_by_name: string;
};

type TicketRow = {
  id: number;
  event_id: number;
  event_title: string;
  event_date: string;
  location: string;
  owner_user_id: number;
  owner_name: string;
  listed: number;
  listed_price_cents: number | null;
  original_price_cents: number;
};

export type TicketingStore = ReturnType<typeof createTicketingStore>;

function mapEvent(row: EventRow): EventRecord {
  return {
    id: row.id,
    title: row.title,
    location: row.location,
    eventDate: row.event_date,
    priceCents: row.price_cents,
    totalTickets: row.total_tickets,
    ticketsRemaining: row.tickets_remaining,
    createdBy: row.created_by,
    createdByName: row.created_by_name,
  };
}

function mapTicket(row: TicketRow): TicketRecord {
  return {
    id: row.id,
    eventId: row.event_id,
    eventTitle: row.event_title,
    eventDate: row.event_date,
    location: row.location,
    ownerUserId: row.owner_user_id,
    ownerName: row.owner_name,
    listed: row.listed === 1,
    listedPriceCents: row.listed_price_cents,
    originalPriceCents: row.original_price_cents,
  };
}

export function createDatabase(databasePath = ":memory:") {
  const db = new Database(databasePath, { create: true });
  db.run("PRAGMA foreign_keys = ON");
  initSchema(db);
  seedDatabase(db);
  return db;
}

export function initSchema(db: Database) {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'customer'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      location TEXT NOT NULL,
      event_date TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      total_tickets INTEGER NOT NULL,
      tickets_remaining INTEGER NOT NULL,
      created_by INTEGER NOT NULL REFERENCES users(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id),
      owner_user_id INTEGER NOT NULL REFERENCES users(id),
      original_price_cents INTEGER NOT NULL,
      listed INTEGER NOT NULL DEFAULT 0,
      listed_price_cents INTEGER
    )
  `);
}

export function seedDatabase(db: Database) {
  const userCount = db.query<{ total: number }, []>("SELECT COUNT(*) AS total FROM users").get();
  if (!userCount || userCount.total === 0) {
    db.run("INSERT INTO users (name, role) VALUES (?, ?)", "Admin", "admin");
    db.run("INSERT INTO users (name, role) VALUES (?, ?)", "Alice", "customer");
    db.run("INSERT INTO users (name, role) VALUES (?, ?)", "Bob", "customer");
  }

  const eventCount = db.query<{ total: number }, []>("SELECT COUNT(*) AS total FROM events").get();
  if (!eventCount || eventCount.total === 0) {
    db.run(
      `INSERT INTO events (title, location, event_date, price_cents, total_tickets, tickets_remaining, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)` ,
      "Campus Blockchain Summit",
      "Aula Magna",
      new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      2500,
      40,
      40,
      1,
    );
    db.run(
      `INSERT INTO events (title, location, event_date, price_cents, total_tickets, tickets_remaining, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)` ,
      "Ethereum Security Workshop",
      "Innovation Lab",
      new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      1800,
      30,
      30,
      1,
    );
  }
}

export function createTicketingStore(db: Database) {
  const listUsersStatement = db.query<UserRecord, []>(
    "SELECT id, name, role FROM users ORDER BY CASE WHEN role = 'admin' THEN 0 ELSE 1 END, id",
  );
  const getUserStatement = db.query<UserRecord, [number]>(
    "SELECT id, name, role FROM users WHERE id = ?",
  );
  const listEventsStatement = db.query<EventRow, []>(`
    SELECT
      events.id,
      events.title,
      events.location,
      events.event_date,
      events.price_cents,
      events.total_tickets,
      events.tickets_remaining,
      events.created_by,
      users.name AS created_by_name
    FROM events
    JOIN users ON users.id = events.created_by
    ORDER BY events.event_date ASC, events.id ASC
  `);
  const getEventStatement = db.query<EventRow, [number]>(`
    SELECT
      events.id,
      events.title,
      events.location,
      events.event_date,
      events.price_cents,
      events.total_tickets,
      events.tickets_remaining,
      events.created_by,
      users.name AS created_by_name
    FROM events
    JOIN users ON users.id = events.created_by
    WHERE events.id = ?
  `);
  const ticketDetailsStatement = db.query<TicketRow, [number]>(`
    SELECT
      tickets.id,
      tickets.event_id,
      events.title AS event_title,
      events.event_date,
      events.location,
      tickets.owner_user_id,
      users.name AS owner_name,
      tickets.listed,
      tickets.listed_price_cents,
      tickets.original_price_cents
    FROM tickets
    JOIN events ON events.id = tickets.event_id
    JOIN users ON users.id = tickets.owner_user_id
    WHERE tickets.id = ?
  `);
  const listTicketsByUserStatement = db.query<TicketRow, [number]>(`
    SELECT
      tickets.id,
      tickets.event_id,
      events.title AS event_title,
      events.event_date,
      events.location,
      tickets.owner_user_id,
      users.name AS owner_name,
      tickets.listed,
      tickets.listed_price_cents,
      tickets.original_price_cents
    FROM tickets
    JOIN events ON events.id = tickets.event_id
    JOIN users ON users.id = tickets.owner_user_id
    WHERE tickets.owner_user_id = ?
    ORDER BY tickets.id ASC
  `);
  const listListingsStatement = db.query<TicketRow, []>(`
    SELECT
      tickets.id,
      tickets.event_id,
      events.title AS event_title,
      events.event_date,
      events.location,
      tickets.owner_user_id,
      users.name AS owner_name,
      tickets.listed,
      tickets.listed_price_cents,
      tickets.original_price_cents
    FROM tickets
    JOIN events ON events.id = tickets.event_id
    JOIN users ON users.id = tickets.owner_user_id
    WHERE tickets.listed = 1
    ORDER BY tickets.id ASC
  `);

  function requireUser(userId: number) {
    const user = getUserStatement.get(userId);
    if (!user) {
      throw new TicketingError(404, "User not found.");
    }

    return user;
  }

  function requireEvent(eventId: number) {
    const event = getEventStatement.get(eventId);
    if (!event) {
      throw new TicketingError(404, "Event not found.");
    }

    return event;
  }

  function requireTicket(ticketId: number) {
    const ticket = ticketDetailsStatement.get(ticketId);
    if (!ticket) {
      throw new TicketingError(404, "Ticket not found.");
    }

    return ticket;
  }

  const purchaseTicketTransaction = db.transaction((actorUserId: number, eventId: number) => {
    const user = requireUser(actorUserId);
    const event = requireEvent(eventId);

    if (event.tickets_remaining <= 0) {
      throw new TicketingError(400, "Event is sold out.");
    }

    db.run("UPDATE events SET tickets_remaining = tickets_remaining - 1 WHERE id = ?", eventId);
    const result = db.run(
      `INSERT INTO tickets (event_id, owner_user_id, original_price_cents, listed, listed_price_cents)
       VALUES (?, ?, ?, 0, NULL)`,
      eventId,
      user.id,
      event.price_cents,
    );

    return mapTicket(requireTicket(Number(result.lastInsertRowid)));
  });

  const transferTicketTransaction = db.transaction(
    (ticketId: number, actorUserId: number, toUserId: number) => {
      const actor = requireUser(actorUserId);
      const recipient = requireUser(toUserId);

      if (actor.id === recipient.id) {
        throw new TicketingError(400, "Choose a different recipient.");
      }

      const ticket = requireTicket(ticketId);
      if (ticket.owner_user_id !== actor.id) {
        throw new TicketingError(403, "Only the current owner can transfer this ticket.");
      }

      db.run(
        `UPDATE tickets
         SET owner_user_id = ?, listed = 0, listed_price_cents = NULL
         WHERE id = ?`,
        recipient.id,
        ticketId,
      );

      return mapTicket(requireTicket(ticketId));
    },
  );

  const listTicketTransaction = db.transaction(
    (ticketId: number, actorUserId: number, listedPriceCents: number) => {
      const actor = requireUser(actorUserId);
      const ticket = requireTicket(ticketId);

      if (ticket.owner_user_id !== actor.id) {
        throw new TicketingError(403, "Only the current owner can list this ticket.");
      }

      if (listedPriceCents <= 0) {
        throw new TicketingError(400, "Listing price must be positive.");
      }

      db.run(
        "UPDATE tickets SET listed = 1, listed_price_cents = ? WHERE id = ?",
        listedPriceCents,
        ticketId,
      );

      return mapTicket(requireTicket(ticketId));
    },
  );

  const cancelListingTransaction = db.transaction((ticketId: number, actorUserId: number) => {
    const actor = requireUser(actorUserId);
    const ticket = requireTicket(ticketId);

    if (ticket.owner_user_id !== actor.id) {
      throw new TicketingError(403, "Only the current owner can cancel this listing.");
    }

    if (!ticket.listed) {
      throw new TicketingError(400, "Ticket is not currently listed.");
    }

    db.run("UPDATE tickets SET listed = 0, listed_price_cents = NULL WHERE id = ?", ticketId);
    return mapTicket(requireTicket(ticketId));
  });

  const buyListedTicketTransaction = db.transaction((ticketId: number, actorUserId: number) => {
    const buyer = requireUser(actorUserId);
    const ticket = requireTicket(ticketId);

    if (!ticket.listed) {
      throw new TicketingError(400, "Ticket is not listed for resale.");
    }

    if (ticket.owner_user_id === buyer.id) {
      throw new TicketingError(400, "You already own this ticket.");
    }

    db.run(
      "UPDATE tickets SET owner_user_id = ?, listed = 0, listed_price_cents = NULL WHERE id = ?",
      buyer.id,
      ticketId,
    );

    return mapTicket(requireTicket(ticketId));
  });

  return {
    listUsers() {
      return listUsersStatement.all();
    },

    listEvents() {
      return listEventsStatement.all().map(mapEvent);
    },

    listListings() {
      return listListingsStatement.all().map(mapTicket);
    },

    listUserTickets(userId: number) {
      requireUser(userId);
      return listTicketsByUserStatement.all(userId).map(mapTicket);
    },

    createEvent(input: {
      actorUserId: number;
      title: string;
      location: string;
      eventDate: string;
      priceCents: number;
      totalTickets: number;
    }) {
      const actor = requireUser(input.actorUserId);

      if (actor.role !== "admin") {
        throw new TicketingError(403, "Only admin users can create events.");
      }

      if (!input.title.trim() || !input.location.trim()) {
        throw new TicketingError(400, "Title and location are required.");
      }

      if (!Number.isInteger(input.priceCents) || input.priceCents <= 0) {
        throw new TicketingError(400, "Price must be a positive integer number of cents.");
      }

      if (!Number.isInteger(input.totalTickets) || input.totalTickets <= 0) {
        throw new TicketingError(400, "Total tickets must be a positive integer.");
      }

      if (Number.isNaN(new Date(input.eventDate).getTime())) {
        throw new TicketingError(400, "Event date must be a valid ISO date string.");
      }

      const result = db.run(
        `INSERT INTO events (title, location, event_date, price_cents, total_tickets, tickets_remaining, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        input.title.trim(),
        input.location.trim(),
        input.eventDate,
        input.priceCents,
        input.totalTickets,
        input.totalTickets,
        actor.id,
      );

      return mapEvent(requireEvent(Number(result.lastInsertRowid)));
    },

    purchaseTicket(actorUserId: number, eventId: number) {
      return purchaseTicketTransaction.immediate(actorUserId, eventId);
    },

    transferTicket(ticketId: number, actorUserId: number, toUserId: number) {
      return transferTicketTransaction.immediate(ticketId, actorUserId, toUserId);
    },

    listTicket(ticketId: number, actorUserId: number, listedPriceCents: number) {
      return listTicketTransaction.immediate(ticketId, actorUserId, listedPriceCents);
    },

    cancelListing(ticketId: number, actorUserId: number) {
      return cancelListingTransaction.immediate(ticketId, actorUserId);
    },

    buyListedTicket(ticketId: number, actorUserId: number) {
      return buyListedTicketTransaction.immediate(ticketId, actorUserId);
    },
  };
}
