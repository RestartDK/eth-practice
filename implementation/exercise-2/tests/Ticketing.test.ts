import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { network } from "hardhat";
import { parseEther } from "viem";

const eventConfig = {
  name: "Blockchain Summit",
  venue: "Stockholm Hall",
  startsAt: BigInt(Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60),
  priceWei: parseEther("0.025"),
  totalTickets: 2n,
};

describe("Ticketing", async () => {
  const { viem } = await network.create();

  async function deployFixture() {
    const publicClient = await viem.getPublicClient();
    const [admin, buyer, reseller, outsider] = await viem.getWalletClients();
    const ticketing = await viem.deployContract("Ticketing", []);

    return { publicClient, admin, buyer, reseller, outsider, ticketing };
  }

  async function createEventFixture() {
    const fixture = await deployFixture();
    const hash = await fixture.ticketing.write.createEvent(
      [
        eventConfig.name,
        eventConfig.venue,
        eventConfig.startsAt,
        eventConfig.priceWei,
        eventConfig.totalTickets,
      ],
      { account: fixture.admin.account },
    );

    await fixture.publicClient.waitForTransactionReceipt({ hash });
    return fixture;
  }

  await it("allows the admin to create an event", async () => {
    const { ticketing, admin, publicClient } = await deployFixture();
    const hash = await ticketing.write.createEvent(
      [eventConfig.name, eventConfig.venue, eventConfig.startsAt, eventConfig.priceWei, eventConfig.totalTickets],
      { account: admin.account },
    );
    await publicClient.waitForTransactionReceipt({ hash });

    const events = await ticketing.read.getEvents();
    assert.equal(events.length, 1);
    assert.equal(events[0]?.name, eventConfig.name);
  });

  await it("prevents non-admin users from creating events", async () => {
    const { ticketing, buyer } = await deployFixture();

    await assert.rejects(
      ticketing.write.createEvent(
        [eventConfig.name, eventConfig.venue, eventConfig.startsAt, eventConfig.priceWei, eventConfig.totalTickets],
        { account: buyer.account },
      ),
      /Unauthorized/,
    );
  });

  await it("sells a ticket through a primary sale transaction", async () => {
    const { ticketing, buyer, publicClient } = await createEventFixture();
    const hash = await ticketing.write.purchaseTicket([0n], {
      account: buyer.account,
      value: eventConfig.priceWei,
    });
    await publicClient.waitForTransactionReceipt({ hash });

    const ownedTickets = await ticketing.read.getOwnedTickets([buyer.account.address]);
    assert.equal(ownedTickets.length, 1);
    assert.equal(ownedTickets[0]?.eventId, 0n);
  });

  await it("rejects primary sales when the event is sold out", async () => {
    const { ticketing, buyer, reseller, publicClient } = await createEventFixture();

    const first = await ticketing.write.purchaseTicket([0n], {
      account: buyer.account,
      value: eventConfig.priceWei,
    });
    await publicClient.waitForTransactionReceipt({ hash: first });

    const second = await ticketing.write.purchaseTicket([0n], {
      account: reseller.account,
      value: eventConfig.priceWei,
    });
    await publicClient.waitForTransactionReceipt({ hash: second });

    await assert.rejects(
      ticketing.write.purchaseTicket([0n], {
        account: buyer.account,
        value: eventConfig.priceWei,
      }),
      /EventSoldOut/,
    );
  });

  await it("updates ownership after a transfer", async () => {
    const { ticketing, buyer, reseller, publicClient } = await createEventFixture();

    const purchaseHash = await ticketing.write.purchaseTicket([0n], {
      account: buyer.account,
      value: eventConfig.priceWei,
    });
    await publicClient.waitForTransactionReceipt({ hash: purchaseHash });

    const transferHash = await ticketing.write.transferTicket([0n, reseller.account.address], {
      account: buyer.account,
    });
    await publicClient.waitForTransactionReceipt({ hash: transferHash });

    const buyerTickets = await ticketing.read.getOwnedTickets([buyer.account.address]);
    const resellerTickets = await ticketing.read.getOwnedTickets([reseller.account.address]);

    assert.equal(buyerTickets.length, 0);
    assert.equal(resellerTickets.length, 1);
    assert.equal(resellerTickets[0]?.ticketId, 0n);
  });

  await it("prevents transfers from non-owners", async () => {
    const { ticketing, buyer, outsider, reseller, publicClient } = await createEventFixture();

    const purchaseHash = await ticketing.write.purchaseTicket([0n], {
      account: buyer.account,
      value: eventConfig.priceWei,
    });
    await publicClient.waitForTransactionReceipt({ hash: purchaseHash });

    await assert.rejects(
      ticketing.write.transferTicket([0n, reseller.account.address], { account: outsider.account }),
      /TicketNotOwner/,
    );
  });

  await it("supports secondary market listing and resale", async () => {
    const { ticketing, buyer, reseller, publicClient } = await createEventFixture();

    const purchaseHash = await ticketing.write.purchaseTicket([0n], {
      account: buyer.account,
      value: eventConfig.priceWei,
    });
    await publicClient.waitForTransactionReceipt({ hash: purchaseHash });

    const listHash = await ticketing.write.listTicket([0n, parseEther("0.03")], {
      account: buyer.account,
    });
    await publicClient.waitForTransactionReceipt({ hash: listHash });

    const resaleHash = await ticketing.write.purchaseListedTicket([0n], {
      account: reseller.account,
      value: parseEther("0.03"),
    });
    await publicClient.waitForTransactionReceipt({ hash: resaleHash });

    const listings = await ticketing.read.getActiveListings();
    const resellerTickets = await ticketing.read.getOwnedTickets([reseller.account.address]);

    assert.equal(listings.length, 0);
    assert.equal(resellerTickets.length, 1);
    assert.equal(resellerTickets[0]?.owner.toLowerCase(), reseller.account.address.toLowerCase());
  });
});
