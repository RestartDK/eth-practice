import { useEffect, useMemo, useState } from "react";
import { Navigate, NavLink, Route, Routes } from "react-router-dom";
import { formatEther, parseEther } from "viem";

import {
  buyListedTicket as buyListedWeb2Ticket,
  cancelListing as cancelWeb2Listing,
  createEvent as createWeb2Event,
  listEvents,
  listListings,
  listTicketForSale,
  listUserTickets,
  listUsers,
  purchaseTicket as purchaseWeb2Ticket,
  transferTicket as transferWeb2Ticket,
  type EventRecord,
  type TicketRecord,
  type UserRecord,
} from "./lib/web2";
import {
  buyListedTicket as buyListedWeb3Ticket,
  cancelListing as cancelWeb3Listing,
  connectWallet,
  createEvent as createWeb3Event,
  getWalletStatus,
  listTicket as listWeb3Ticket,
  purchaseTicket as purchaseWeb3Ticket,
  readAdmin,
  readEvents as readWeb3Events,
  readListings as readWeb3Listings,
  readOwnedTickets,
  transferTicket as transferWeb3Ticket,
  type ConnectedWallet,
  type TicketingEvent,
  type TicketView,
} from "./lib/web3";

function formatCents(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(value / 100);
}

function formatEth(value: bigint) {
  return `${Number(formatEther(value)).toFixed(4)} ETH`;
}

function App() {
  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Exercise 2</p>
          <h1>Ticketing: Web2 and Web3</h1>
          <p className="subtle">
            Compare a centralized SQLite backend with an on-chain ticket marketplace using the same UI structure.
          </p>
        </div>

        <nav className="nav-tabs" aria-label="Exercise 2 modes">
          <NavLink to="/web2">Web2</NavLink>
          <NavLink to="/web3">Web3</NavLink>
        </nav>
      </header>

      <Routes>
        <Route index element={<Navigate replace to="/web2" />} />
        <Route path="/web2" element={<Web2Page />} />
        <Route path="/web3" element={<Web3Page />} />
      </Routes>
    </div>
  );
}

function Web2Page() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [listings, setListingsState] = useState<TicketRecord[]>([]);
  const [ownedTickets, setOwnedTickets] = useState<TicketRecord[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [message, setMessage] = useState("Web2 mode uses the Bun + Hono + SQLite backend.");
  const [refreshKey, setRefreshKey] = useState(0);
  const [eventForm, setEventForm] = useState({
    title: "",
    location: "",
    eventDate: "",
    priceCents: "",
    totalTickets: "",
  });
  const [transferTargets, setTransferTargets] = useState<Record<number, string>>({});
  const [listingPrices, setListingPrices] = useState<Record<number, string>>({});

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      try {
        const [nextUsers, nextEvents, nextListings] = await Promise.all([
          listUsers(),
          listEvents(),
          listListings(),
        ]);

        if (cancelled) {
          return;
        }

        setUsers(nextUsers);
        setEvents(nextEvents);
        setListingsState(nextListings);
        setSelectedUserId((current) => current ?? nextUsers[0]?.id ?? null);

        const targetUserId = selectedUserId ?? nextUsers[0]?.id;
        if (targetUserId) {
          const tickets = await listUserTickets(targetUserId);
          if (!cancelled) {
            setOwnedTickets(tickets);
          }
        }
      } catch (error) {
        if (!cancelled) {
          setMessage(error instanceof Error ? error.message : "Failed to load Web2 data.");
        }
      }
    }

    void loadData();

    return () => {
      cancelled = true;
    };
  }, [refreshKey, selectedUserId]);

  const activeUser = useMemo(
    () => users.find((user) => user.id === selectedUserId) ?? null,
    [selectedUserId, users],
  );

  const otherUsers = useMemo(
    () => users.filter((user) => user.id !== selectedUserId),
    [selectedUserId, users],
  );

  async function refreshWithMessage(nextMessage: string) {
    setMessage(nextMessage);
    setRefreshKey((value) => value + 1);
  }

  async function handleCreateEvent() {
    if (!activeUser) {
      return;
    }

    try {
      await createWeb2Event({
        actorUserId: activeUser.id,
        title: eventForm.title,
        location: eventForm.location,
        eventDate: new Date(eventForm.eventDate).toISOString(),
        priceCents: Number(eventForm.priceCents),
        totalTickets: Number(eventForm.totalTickets),
      });
      setEventForm({ title: "", location: "", eventDate: "", priceCents: "", totalTickets: "" });
      await refreshWithMessage("New Web2 event created.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to create event.");
    }
  }

  async function handlePurchase(eventId: number) {
    if (!activeUser) {
      return;
    }

    try {
      await purchaseWeb2Ticket(eventId, activeUser.id);
      await refreshWithMessage("Web2 ticket purchase completed.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to purchase ticket.");
    }
  }

  async function handleTransfer(ticketId: number) {
    if (!activeUser) {
      return;
    }

    const toUserId = Number(transferTargets[ticketId]);
    if (!toUserId) {
      setMessage("Choose a recipient before transferring.");
      return;
    }

    try {
      await transferWeb2Ticket(ticketId, activeUser.id, toUserId);
      await refreshWithMessage("Web2 ticket transferred.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to transfer ticket.");
    }
  }

  async function handleListTicket(ticketId: number) {
    if (!activeUser) {
      return;
    }

    const listedPriceCents = Number(listingPrices[ticketId]);
    if (!listedPriceCents) {
      setMessage("Enter a positive resale price.");
      return;
    }

    try {
      await listTicketForSale(ticketId, activeUser.id, listedPriceCents);
      await refreshWithMessage("Web2 ticket listed for resale.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to list ticket.");
    }
  }

  async function handleCancelListing(ticketId: number) {
    if (!activeUser) {
      return;
    }

    try {
      await cancelWeb2Listing(ticketId, activeUser.id);
      await refreshWithMessage("Web2 listing canceled.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to cancel listing.");
    }
  }

  async function handleBuyListing(ticketId: number) {
    if (!activeUser) {
      return;
    }

    try {
      await buyListedWeb2Ticket(ticketId, activeUser.id);
      await refreshWithMessage("Web2 resale purchase completed.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to buy listed ticket.");
    }
  }

  return (
    <section className="mode-layout">
      <section className="panel stack-gap">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Web2 Backend</p>
            <h2>Centralized mode</h2>
          </div>
          <div className="selector-block">
            <label>
              Current user
              <select
                value={selectedUserId ?? ""}
                onChange={(event) => setSelectedUserId(Number(event.target.value))}
              >
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name} ({user.role})
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <p className="notice">{message}</p>

        <div className="content-grid">
          <article className="subpanel stack-gap">
            <div>
              <p className="eyebrow">Events</p>
              <h3>Primary market</h3>
            </div>
            <div className="card-list">
              {events.map((eventRecord) => (
                <article className="ticket-card" key={eventRecord.id}>
                  <div>
                    <h4>{eventRecord.title}</h4>
                    <p>
                      {eventRecord.location} · {new Date(eventRecord.eventDate).toLocaleString()}
                    </p>
                  </div>
                  <dl className="metric-list compact">
                    <div>
                      <dt>Price</dt>
                      <dd>{formatCents(eventRecord.priceCents)}</dd>
                    </div>
                    <div>
                      <dt>Available</dt>
                      <dd>{eventRecord.ticketsRemaining}</dd>
                    </div>
                  </dl>
                  <button onClick={() => void handlePurchase(eventRecord.id)} type="button">
                    Buy ticket
                  </button>
                </article>
              ))}
            </div>
          </article>

          <article className="subpanel stack-gap">
            <div>
              <p className="eyebrow">Admin</p>
              <h3>Create event</h3>
            </div>
            <div className="form-grid">
              <label>
                Title
                <input
                  value={eventForm.title}
                  onChange={(event) => setEventForm((current) => ({ ...current, title: event.target.value }))}
                />
              </label>
              <label>
                Location
                <input
                  value={eventForm.location}
                  onChange={(event) => setEventForm((current) => ({ ...current, location: event.target.value }))}
                />
              </label>
              <label>
                Date and time
                <input
                  type="datetime-local"
                  value={eventForm.eventDate}
                  onChange={(event) => setEventForm((current) => ({ ...current, eventDate: event.target.value }))}
                />
              </label>
              <label>
                Price (cents)
                <input
                  type="number"
                  value={eventForm.priceCents}
                  onChange={(event) => setEventForm((current) => ({ ...current, priceCents: event.target.value }))}
                />
              </label>
              <label>
                Total tickets
                <input
                  type="number"
                  value={eventForm.totalTickets}
                  onChange={(event) => setEventForm((current) => ({ ...current, totalTickets: event.target.value }))}
                />
              </label>
              <button disabled={activeUser?.role !== "admin"} onClick={() => void handleCreateEvent()} type="button">
                Create event
              </button>
            </div>
          </article>
        </div>

        <div className="content-grid">
          <article className="subpanel stack-gap">
            <div>
              <p className="eyebrow">Ownership</p>
              <h3>My tickets</h3>
            </div>
            <div className="card-list">
              {ownedTickets.map((ticket) => (
                <article className="ticket-card" key={ticket.id}>
                  <div>
                    <h4>{ticket.eventTitle}</h4>
                    <p>
                      Owner: {ticket.ownerName} · Ticket #{ticket.id}
                    </p>
                  </div>

                  <label>
                    Transfer to
                    <select
                      value={transferTargets[ticket.id] ?? ""}
                      onChange={(event) =>
                        setTransferTargets((current) => ({ ...current, [ticket.id]: event.target.value }))
                      }
                    >
                      <option value="">Choose user</option>
                      {otherUsers.map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button onClick={() => void handleTransfer(ticket.id)} type="button">
                    Transfer
                  </button>

                  <label>
                    Resale price (cents)
                    <input
                      type="number"
                      value={listingPrices[ticket.id] ?? ""}
                      onChange={(event) =>
                        setListingPrices((current) => ({ ...current, [ticket.id]: event.target.value }))
                      }
                    />
                  </label>
                  <div className="action-row">
                    <button onClick={() => void handleListTicket(ticket.id)} type="button">
                      List ticket
                    </button>
                    {ticket.listed && (
                      <button onClick={() => void handleCancelListing(ticket.id)} type="button">
                        Cancel listing
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </article>

          <article className="subpanel stack-gap">
            <div>
              <p className="eyebrow">Secondary Market</p>
              <h3>Available listings</h3>
            </div>
            <div className="card-list">
              {listings.map((ticket) => (
                <article className="ticket-card" key={ticket.id}>
                  <div>
                    <h4>{ticket.eventTitle}</h4>
                    <p>
                      Seller: {ticket.ownerName} · Ticket #{ticket.id}
                    </p>
                  </div>
                  <strong>{formatCents(ticket.listedPriceCents ?? 0)}</strong>
                  <button onClick={() => void handleBuyListing(ticket.id)} type="button">
                    Buy listed ticket
                  </button>
                </article>
              ))}
            </div>
          </article>
        </div>
      </section>
    </section>
  );
}

function Web3Page() {
  const [wallet, setWallet] = useState<ConnectedWallet | null>(null);
  const [adminAddress, setAdminAddress] = useState<string | null>(null);
  const [events, setEvents] = useState<TicketingEvent[]>([]);
  const [ownedTickets, setOwnedTickets] = useState<TicketView[]>([]);
  const [listings, setListingsState] = useState<TicketView[]>([]);
  const [message, setMessage] = useState("Web3 mode uses the Ticketing smart contract and an injected wallet.");
  const [refreshKey, setRefreshKey] = useState(0);
  const [eventForm, setEventForm] = useState({
    name: "",
    venue: "",
    startsAt: "",
    priceEth: "",
    totalTickets: "",
  });
  const [transferTargets, setTransferTargets] = useState<Record<string, string>>({});
  const [listingPrices, setListingPrices] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      try {
        const [nextWallet, nextAdmin, nextEvents, nextListings] = await Promise.all([
          getWalletStatus(),
          readAdmin(),
          readWeb3Events(),
          readWeb3Listings(),
        ]);

        if (cancelled) {
          return;
        }

        setWallet(nextWallet);
        setAdminAddress(nextAdmin);
        setEvents(nextEvents);
        setListingsState(nextListings);

        if (nextWallet) {
          const tickets = await readOwnedTickets(nextWallet.address);
          if (!cancelled) {
            setOwnedTickets(tickets);
          }
        } else {
          setOwnedTickets([]);
        }
      } catch (error) {
        if (!cancelled) {
          setMessage(error instanceof Error ? error.message : "Failed to load Web3 data.");
        }
      }
    }

    void loadData();

    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const isAdmin = useMemo(() => {
    if (!wallet || !adminAddress) {
      return false;
    }

    return wallet.address.toLowerCase() === adminAddress.toLowerCase();
  }, [adminAddress, wallet]);

  async function refreshWithMessage(nextMessage: string) {
    setMessage(nextMessage);
    setRefreshKey((value) => value + 1);
  }

  async function handleConnect() {
    try {
      const nextWallet = await connectWallet();
      setWallet(nextWallet);
      await refreshWithMessage(`Connected ${nextWallet.address}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to connect wallet.");
    }
  }

  async function handleCreateEvent() {
    if (!wallet) {
      return;
    }

    try {
      await createWeb3Event(wallet.client, {
        name: eventForm.name,
        venue: eventForm.venue,
        startsAt: BigInt(Math.floor(new Date(eventForm.startsAt).getTime() / 1000)),
        priceWei: parseEther(eventForm.priceEth),
        totalTickets: BigInt(Number(eventForm.totalTickets)),
      });
      setEventForm({ name: "", venue: "", startsAt: "", priceEth: "", totalTickets: "" });
      await refreshWithMessage("New on-chain event created.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to create on-chain event.");
    }
  }

  async function handlePurchase(eventId: bigint, priceWei: bigint) {
    if (!wallet) {
      setMessage("Connect a wallet before purchasing tickets.");
      return;
    }

    try {
      await purchaseWeb3Ticket(wallet.client, eventId, priceWei);
      await refreshWithMessage("On-chain ticket purchase confirmed.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to purchase on-chain ticket.");
    }
  }

  async function handleTransfer(ticketId: bigint) {
    if (!wallet) {
      return;
    }

    const target = transferTargets[ticketId.toString()];
    if (!target) {
      setMessage("Enter a recipient address before transferring.");
      return;
    }

    try {
      await transferWeb3Ticket(wallet.client, ticketId, target as `0x${string}`);
      await refreshWithMessage("On-chain ticket transferred.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to transfer on-chain ticket.");
    }
  }

  async function handleListTicket(ticketId: bigint) {
    if (!wallet) {
      return;
    }

    const rawPrice = listingPrices[ticketId.toString()];
    if (!rawPrice) {
      setMessage("Enter a resale price in ETH.");
      return;
    }

    try {
      await listWeb3Ticket(wallet.client, ticketId, parseEther(rawPrice));
      await refreshWithMessage("On-chain listing created.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to create listing.");
    }
  }

  async function handleCancelListing(ticketId: bigint) {
    if (!wallet) {
      return;
    }

    try {
      await cancelWeb3Listing(wallet.client, ticketId);
      await refreshWithMessage("On-chain listing canceled.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to cancel listing.");
    }
  }

  async function handleBuyListing(ticketId: bigint, priceWei: bigint) {
    if (!wallet) {
      return;
    }

    try {
      await buyListedWeb3Ticket(wallet.client, ticketId, priceWei);
      await refreshWithMessage("On-chain resale purchase confirmed.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to buy listed ticket.");
    }
  }

  return (
    <section className="mode-layout">
      <section className="panel stack-gap">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Web3 Contract</p>
            <h2>Decentralized mode</h2>
          </div>
          <button className="primary-button" onClick={() => void handleConnect()} type="button">
            {wallet ? "Reconnect wallet" : "Connect wallet"}
          </button>
        </div>

        <div className="status-grid">
          <article className="info-card">
            <span className="label">Wallet</span>
            <strong>{wallet?.address ?? "Not connected"}</strong>
          </article>
          <article className="info-card">
            <span className="label">Admin</span>
            <strong>{adminAddress ?? "Run the deploy script first"}</strong>
          </article>
          <article className="info-card">
            <span className="label">Status</span>
            <strong>{message}</strong>
          </article>
        </div>

        <div className="content-grid">
          <article className="subpanel stack-gap">
            <div>
              <p className="eyebrow">Events</p>
              <h3>Primary market</h3>
            </div>
            <div className="card-list">
              {events.map((eventRecord) => (
                <article className="ticket-card" key={eventRecord.id.toString()}>
                  <div>
                    <h4>{eventRecord.name}</h4>
                    <p>
                      {eventRecord.venue} · {new Date(Number(eventRecord.startsAt) * 1000).toLocaleString()}
                    </p>
                  </div>
                  <dl className="metric-list compact">
                    <div>
                      <dt>Price</dt>
                      <dd>{formatEth(eventRecord.priceWei)}</dd>
                    </div>
                    <div>
                      <dt>Available</dt>
                      <dd>{(eventRecord.totalTickets - eventRecord.ticketsSold).toString()}</dd>
                    </div>
                  </dl>
                  <button onClick={() => void handlePurchase(eventRecord.id, eventRecord.priceWei)} type="button">
                    Buy on-chain ticket
                  </button>
                </article>
              ))}
            </div>
          </article>

          <article className="subpanel stack-gap">
            <div>
              <p className="eyebrow">Admin</p>
              <h3>Create on-chain event</h3>
            </div>
            <div className="form-grid">
              <label>
                Title
                <input value={eventForm.name} onChange={(event) => setEventForm((current) => ({ ...current, name: event.target.value }))} />
              </label>
              <label>
                Venue
                <input value={eventForm.venue} onChange={(event) => setEventForm((current) => ({ ...current, venue: event.target.value }))} />
              </label>
              <label>
                Date and time
                <input
                  type="datetime-local"
                  value={eventForm.startsAt}
                  onChange={(event) => setEventForm((current) => ({ ...current, startsAt: event.target.value }))}
                />
              </label>
              <label>
                Price (ETH)
                <input
                  type="number"
                  step="0.001"
                  value={eventForm.priceEth}
                  onChange={(event) => setEventForm((current) => ({ ...current, priceEth: event.target.value }))}
                />
              </label>
              <label>
                Total tickets
                <input
                  type="number"
                  value={eventForm.totalTickets}
                  onChange={(event) => setEventForm((current) => ({ ...current, totalTickets: event.target.value }))}
                />
              </label>
              <button disabled={!isAdmin} onClick={() => void handleCreateEvent()} type="button">
                Create on-chain event
              </button>
            </div>
          </article>
        </div>

        <div className="content-grid">
          <article className="subpanel stack-gap">
            <div>
              <p className="eyebrow">Ownership</p>
              <h3>My tickets</h3>
            </div>
            <div className="card-list">
              {ownedTickets.map((ticket) => (
                <article className="ticket-card" key={ticket.ticketId.toString()}>
                  <div>
                    <h4>{ticket.eventName}</h4>
                    <p>
                      Ticket #{ticket.ticketId.toString()} · Owner {ticket.owner}
                    </p>
                  </div>
                  <label>
                    Transfer to address
                    <input
                      value={transferTargets[ticket.ticketId.toString()] ?? ""}
                      onChange={(event) =>
                        setTransferTargets((current) => ({
                          ...current,
                          [ticket.ticketId.toString()]: event.target.value,
                        }))
                      }
                      placeholder="0x..."
                    />
                  </label>
                  <button onClick={() => void handleTransfer(ticket.ticketId)} type="button">
                    Transfer
                  </button>
                  <label>
                    Resale price (ETH)
                    <input
                      value={listingPrices[ticket.ticketId.toString()] ?? ""}
                      onChange={(event) =>
                        setListingPrices((current) => ({
                          ...current,
                          [ticket.ticketId.toString()]: event.target.value,
                        }))
                      }
                      placeholder="0.03"
                    />
                  </label>
                  <div className="action-row">
                    <button onClick={() => void handleListTicket(ticket.ticketId)} type="button">
                      List ticket
                    </button>
                    {ticket.listed && (
                      <button onClick={() => void handleCancelListing(ticket.ticketId)} type="button">
                        Cancel listing
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </article>

          <article className="subpanel stack-gap">
            <div>
              <p className="eyebrow">Secondary Market</p>
              <h3>Active on-chain listings</h3>
            </div>
            <div className="card-list">
              {listings.map((ticket) => (
                <article className="ticket-card" key={ticket.ticketId.toString()}>
                  <div>
                    <h4>{ticket.eventName}</h4>
                    <p>
                      Seller: {ticket.owner} · Ticket #{ticket.ticketId.toString()}
                    </p>
                  </div>
                  <strong>{formatEth(ticket.listingPriceWei)}</strong>
                  <button onClick={() => void handleBuyListing(ticket.ticketId, ticket.listingPriceWei)} type="button">
                    Buy listed ticket
                  </button>
                </article>
              ))}
            </div>
          </article>
        </div>
      </section>
    </section>
  );
}

export default App;
