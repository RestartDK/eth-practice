# Exercise 2: Ticketing In Web2 And Web3

## Structure

- `contracts/Ticketing.sol`: custom ticketing smart contract
- `tests/Ticketing.test.ts`: Hardhat + viem contract tests
- `scripts/deploy.ts`: deploys the contract and writes the frontend config
- `backend/`: Hono API with Bun SQLite persistence for the Web2 version
- `app/`: Vite + React + TypeScript frontend with React Router for Web2 and Web3 modes

## How To Run

1. Install contract dependencies:
   - `cd implementation/exercise-2 && bun install`
2. Install backend dependencies:
   - `cd implementation/exercise-2/backend && bun install`
3. Install frontend dependencies:
   - `cd implementation/exercise-2/app && bun install`
4. Start the Web2 backend:
   - `cd implementation/exercise-2/backend && bun run dev`
5. Start a local chain for the Web3 version:
   - `cd implementation/exercise-2 && bun run node`
6. Deploy the Web3 contract to the local node:
   - `cd implementation/exercise-2 && bun run deploy:localhost`
7. Start the frontend:
   - `cd implementation/exercise-2/app && bun run dev`

## How I Tested It

Smart contract tests run with:

- `cd implementation/exercise-2 && bun run test`

Backend integration tests run with:

- `cd implementation/exercise-2/backend && bun test`

Frontend verification run with:

- `cd implementation/exercise-2 && bun run deploy`
- `cd implementation/exercise-2/app && bun run build`

## Contract Test Cases

The Web3 contract tests cover:

1. Successful admin event creation
2. Rejected event creation by a non-admin user
3. Successful primary ticket purchase
4. Sold-out purchase rejection
5. Ownership change after ticket transfer
6. Transfer rejection when called by a non-owner
7. Secondary listing and resale flow

## Backend Integration Test Cases

The Web2 backend tests cover:

1. Seeded users and events are returned correctly
2. Non-admin event creation is rejected
3. End-to-end purchase, listing, and resale through the API
4. Admin event creation plus ticket transfer between users

## Main Design Choices

### Web2 Version

- Persistent storage is handled in SQLite through Bun's `bun:sqlite` API
- The backend owns all business logic: user roles, event creation, ticket ownership, and resale state
- The frontend talks to the backend with normal HTTP requests and can switch users without wallet auth

### Web3 Version

- Event definitions, ticket ownership, transfers, listings, and resale state are all on-chain
- The contract is custom instead of ERC-721 to keep the model small and explainable for the assignment
- Wallet signatures replace centralized backend trust for purchases and transfers

### Shared Frontend

- A single React Router app shows both Web2 and Web3 modes
- The UI stays similar across both modes so the trust-model differences are easier to compare

## On-chain vs Off-chain

### On-chain

- Event data required for ticket sales
- Ticket ownership
- Ticket transfers
- Ticket resale listings and resale settlements
- Admin-only event creation

### Off-chain

- Wallet/session UI
- Backend API state for the Web2 version
- User selection in Web2 mode
- Routing, forms, and display formatting

## Security And Validation Notes

- Admin-only event creation exists in both versions
- Invalid ids, ownership violations, and sold-out states are rejected
- Web3 resale clears listing state before ownership/payment finalization
- Web2 transfer and listing operations are wrapped in SQLite transactions
- Both versions keep the state model intentionally small to reduce invalid transitions
