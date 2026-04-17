import {
  createPublicClient,
  createWalletClient,
  custom,
  defineChain,
  getAddress,
  http,
  type Abi,
  type Address,
  type WalletClient,
} from "viem";

import { ticketingAbi, ticketingAddress, ticketingChainId } from "../generated/ticketing";

const rpcUrl = import.meta.env.VITE_RPC_URL ?? "http://127.0.0.1:8545";

const localChain = defineChain({
  id: Number(import.meta.env.VITE_CHAIN_ID ?? ticketingChainId),
  name: "Local Hardhat",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: {
    default: { http: [rpcUrl] },
    public: { http: [rpcUrl] },
  },
});

const publicClient = createPublicClient({
  chain: localChain,
  transport: http(rpcUrl),
});

export type ConnectedWallet = {
  address: Address;
  client: WalletClient;
};

export type TicketingEvent = {
  id: bigint;
  name: string;
  venue: string;
  startsAt: bigint;
  priceWei: bigint;
  totalTickets: bigint;
  ticketsSold: bigint;
  active: boolean;
};

export type TicketView = {
  ticketId: bigint;
  eventId: bigint;
  eventName: string;
  owner: Address;
  listed: boolean;
  listingPriceWei: bigint;
};

type ContractWriteParameters = {
  address: Address;
  abi: Abi;
  functionName: string;
  args?: readonly unknown[];
  value?: bigint;
};

function requireContractAddress() {
  if (!ticketingAddress) {
    throw new Error("Ticketing contract address is missing. Run the Exercise 2 deploy script first.");
  }

  return ticketingAddress;
}

function contractAbi() {
  return ticketingAbi as Abi;
}

function provider() {
  if (!("ethereum" in window) || !window.ethereum) {
    throw new Error("No injected wallet found. Open the app with MetaMask.");
  }

  return window.ethereum;
}

function withAccount(address: Address) {
  return createWalletClient({
    account: address,
    chain: localChain,
    transport: custom(provider()),
  });
}

export async function connectWallet() {
  const baseClient = createWalletClient({ chain: localChain, transport: custom(provider()) });
  const [address] = await baseClient.requestAddresses();

  return {
    address: getAddress(address),
    client: withAccount(getAddress(address)),
  } satisfies ConnectedWallet;
}

export async function getWalletStatus() {
  if (!("ethereum" in window) || !window.ethereum) {
    return null;
  }

  const baseClient = createWalletClient({ chain: localChain, transport: custom(window.ethereum) });
  const [address] = await baseClient.getAddresses();

  if (!address) {
    return null;
  }

  return {
    address: getAddress(address),
    client: withAccount(getAddress(address)),
  } satisfies ConnectedWallet;
}

export async function readAdmin() {
  const admin = await publicClient.readContract({
    address: requireContractAddress(),
    abi: contractAbi(),
    functionName: "admin",
  });

  return getAddress(admin as Address);
}

export async function readEvents() {
  const events = await publicClient.readContract({
    address: requireContractAddress(),
    abi: contractAbi(),
    functionName: "getEvents",
  });

  return events as TicketingEvent[];
}

export async function readOwnedTickets(owner: Address) {
  const tickets = await publicClient.readContract({
    address: requireContractAddress(),
    abi: contractAbi(),
    functionName: "getOwnedTickets",
    args: [owner],
  });

  return tickets as TicketView[];
}

export async function readListings() {
  const listings = await publicClient.readContract({
    address: requireContractAddress(),
    abi: contractAbi(),
    functionName: "getActiveListings",
  });

  return listings as TicketView[];
}

async function writeContract(walletClient: WalletClient, parameters: ContractWriteParameters) {
  const account = walletClient.account;
  if (!account) {
    throw new Error("Wallet account is unavailable.");
  }

  const request = await publicClient.simulateContract(
    {
      account,
      address: parameters.address,
      abi: parameters.abi,
      functionName: parameters.functionName,
      args: parameters.args,
      value: parameters.value,
    } as never,
  );
  const hash = await walletClient.writeContract({ ...request.request, account } as never);
  await publicClient.waitForTransactionReceipt({ hash });
}

export function createEvent(
  walletClient: WalletClient,
  input: {
    name: string;
    venue: string;
    startsAt: bigint;
    priceWei: bigint;
    totalTickets: bigint;
  },
) {
  return writeContract(walletClient, {
    address: requireContractAddress(),
    abi: contractAbi(),
    functionName: "createEvent",
    args: [input.name, input.venue, input.startsAt, input.priceWei, input.totalTickets],
  });
}

export function purchaseTicket(walletClient: WalletClient, eventId: bigint, priceWei: bigint) {
  return writeContract(walletClient, {
    address: requireContractAddress(),
    abi: contractAbi(),
    functionName: "purchaseTicket",
    args: [eventId],
    value: priceWei,
  });
}

export function transferTicket(walletClient: WalletClient, ticketId: bigint, to: Address) {
  return writeContract(walletClient, {
    address: requireContractAddress(),
    abi: contractAbi(),
    functionName: "transferTicket",
    args: [ticketId, getAddress(to)],
  });
}

export function listTicket(walletClient: WalletClient, ticketId: bigint, priceWei: bigint) {
  return writeContract(walletClient, {
    address: requireContractAddress(),
    abi: contractAbi(),
    functionName: "listTicket",
    args: [ticketId, priceWei],
  });
}

export function cancelListing(walletClient: WalletClient, ticketId: bigint) {
  return writeContract(walletClient, {
    address: requireContractAddress(),
    abi: contractAbi(),
    functionName: "cancelListing",
    args: [ticketId],
  });
}

export function buyListedTicket(walletClient: WalletClient, ticketId: bigint, listingPriceWei: bigint) {
  return writeContract(walletClient, {
    address: requireContractAddress(),
    abi: contractAbi(),
    functionName: "purchaseListedTicket",
    args: [ticketId],
    value: listingPriceWei,
  });
}

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>;
      on?: (eventName: string, listener: (...args: unknown[]) => void) => void;
      removeListener?: (eventName: string, listener: (...args: unknown[]) => void) => void;
    };
  }
}
