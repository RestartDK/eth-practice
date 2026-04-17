# Exercise 1: Vending Machine dApp

## Structure

- `contracts/VendingMachine.sol`: custom vending machine contract
- `tests/VendingMachine.test.ts`: Hardhat + viem contract tests
- `scripts/deploy.ts`: deploys the contract and writes the frontend config
- `app/`: Vite + React + TypeScript client using viem

## How To Run

1. Install contract dependencies:
   - `cd implementation/exercise-1 && bun install`
2. Install frontend dependencies:
   - `cd implementation/exercise-1/app && bun install`
3. Start a local chain:
   - `cd implementation/exercise-1 && bun run node`
4. Deploy the contract to the local node:
   - `cd implementation/exercise-1 && bun run deploy:localhost`
5. Start the frontend:
   - `cd implementation/exercise-1/app && bun run dev`

## How I Tested It

Contract tests run with:

- `cd implementation/exercise-1 && bun run test`

Frontend verification run with:

- `cd implementation/exercise-1 && bun run deploy`
- `cd implementation/exercise-1/app && bun run build`

## Contract Test Cases

The smart contract test cases for this exercise cover the required submission scenarios plus one extra admin success case:

1. Successful purchase of a product
2. Failed purchase because the payment is too low
3. Failed purchase because requested quantity exceeds stock
4. Failed admin action when a non-admin tries to restock
5. State update after purchase: stock decreases and ownership increases
6. Successful admin restock

## Main Design Choices

I kept the design intentionally small so the contract directly models a vending machine instead of a generic token system. The goal was to store only the state that must be trusted and shared by every user, and to leave presentation and session concerns in the frontend.

### On-chain

- On-chain data includes the product catalog, prices, stock, ownership quantities, and admin-controlled updates because these are the shared business rules that must be enforced by the contract.
- Product ids, names, prices, stock, and active status
- Ownership tracking per wallet and product id
- Purchase, restock, price-update, and withdrawal events
- Admin-only actions for restocking, repricing, and withdrawals

### Off-chain

- Off-chain logic includes wallet session handling, page routing, form state, and transaction/status presentation because these improve the user experience but do not need blockchain trust or permanent storage.
- Wallet connection state
- Routing between shop and admin views
- Quantity inputs, transaction messages, and UI formatting
- Product browsing and ownership presentation

## Why The Contract Is Custom

I used a custom vending machine contract instead of token standards because the assignment focuses on modelling the application itself. A token standard would add abstractions that are not necessary for this flow, while this contract stores only the product information and ownership counts needed for the vending-machine behaviour.

## Security And Validation Notes

- Product ids are validated before use
- Quantity and price inputs are validated
- Purchases fail for inactive or out-of-stock items
- Admin-only operations use explicit access control
- Extra payment is refunded instead of silently kept
- Ownership history is preserved even if a product is paused
