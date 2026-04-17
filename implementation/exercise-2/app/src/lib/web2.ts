export type UserRecord = {
  id: number;
  name: string;
  role: "admin" | "customer";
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

const apiBaseUrl = import.meta.env.VITE_WEB2_API_URL ?? "http://localhost:3001/api";

async function requestJson<T>(path: string, init?: RequestInit) {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const payload = (await response.json()) as T | { error: string };

  if (!response.ok) {
    const errorPayload = payload as { error?: string };
    throw new Error(errorPayload.error ?? "Request failed.");
  }

  return payload as T;
}

export function listUsers() {
  return requestJson<UserRecord[]>("/users");
}

export function listEvents() {
  return requestJson<EventRecord[]>("/events");
}

export function listListings() {
  return requestJson<TicketRecord[]>("/listings");
}

export function listUserTickets(userId: number) {
  return requestJson<TicketRecord[]>(`/users/${userId}/tickets`);
}

export function createEvent(input: {
  actorUserId: number;
  title: string;
  location: string;
  eventDate: string;
  priceCents: number;
  totalTickets: number;
}) {
  return requestJson<EventRecord>("/events", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function purchaseTicket(eventId: number, actorUserId: number) {
  return requestJson<TicketRecord>(`/events/${eventId}/purchase`, {
    method: "POST",
    body: JSON.stringify({ actorUserId }),
  });
}

export function transferTicket(ticketId: number, actorUserId: number, toUserId: number) {
  return requestJson<TicketRecord>(`/tickets/${ticketId}/transfer`, {
    method: "POST",
    body: JSON.stringify({ actorUserId, toUserId }),
  });
}

export function listTicketForSale(ticketId: number, actorUserId: number, listedPriceCents: number) {
  return requestJson<TicketRecord>(`/tickets/${ticketId}/list`, {
    method: "POST",
    body: JSON.stringify({ actorUserId, listedPriceCents }),
  });
}

export function cancelListing(ticketId: number, actorUserId: number) {
  return requestJson<TicketRecord>(`/tickets/${ticketId}/cancel-listing`, {
    method: "POST",
    body: JSON.stringify({ actorUserId }),
  });
}

export function buyListedTicket(ticketId: number, actorUserId: number) {
  return requestJson<TicketRecord>(`/tickets/${ticketId}/buy-listed`, {
    method: "POST",
    body: JSON.stringify({ actorUserId }),
  });
}
