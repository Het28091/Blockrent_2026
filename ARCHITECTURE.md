# Detailed Implementation & Architecture

Blockrent is built on a hybrid Web3 architecture. The core transactional logic and financial guarantees live on-chain via Solidity Smart Contracts, while the heavy lifting of metadata compilation, searching, relational data tracking, and UI generation happens entirely off-chain via a Node.js API and a React frontend.

---

## 🏗️ System Architecture Overview

### 1. Smart Contracts (The Guarantee Layer)
Deployments are written in Solidity (Hardhat) and deployed to an EVM-compatible chain.
- **BlockrentMarketplace.sol**: Handles direct purchases and listing creation.
- **BlockrentEscrow.sol**: A decentralized trust vault. Holds ETH conditionally. It tracks the state of rentals and sales until both parties are satisfied.
- **BlockrentAuction.sol**: A timed bidding system enforcing minimum intervals, instant refunds to outbid users, and automated state locks when the time expires.

### 2. Off-Chain Backend (The Speed & Data Layer)
An Express.js REST API interacting with a MySQL database via Sequelize ORM.
- **Why?** Querying the blockchain for complex searches, indexing, or rich media is expensive and slow. The backend acts as an indexer. When an event happens on-chain (like a purchase), the frontend queries the transaction and sends the data to the backend.
- **Auth**: SIWE (Sign-In With Ethereum) combined with JWTs. Instead of email/password, users cryptographically sign a nonce using MetaMask to prove wallet ownership.

### 3. Frontend (The User Interface Layer)
Built with React and Vite. Interfaces directly with MetaMask using `ethers.js` to prompt the user to sign transactions, and interfaces with the Backend API using `fetch` to retrieve off-chain metadata. Features a highly modern, animated Glassmorphism design pattern.

---

## 🔄 Transaction Lifecycles

### 1. The Escrow Cycle (Buying / Renting)
1. **Listing Creation**: User submits form. Frontend uploads images to Pinata IPFS, gets the image hashes, compiles metadata JSON, uploads the JSON to IPFS, and returns a single `ipfsHash`.
2. **On-Chain Reg**: User signs a tx to `BlockrentMarketplace`. It stores `price` and `ipfsHash`.
3. **Off-Chain Sync**: Frontend sends listing details + `txHash` to backend. Backend stores it in MySQL.
4. **Purchase Intent**: Buyer clicks "Buy". They send ETH to `BlockrentEscrow.sol`. Funds are now **LOCKED** in the smart contract.
5. **Physical Transfer**: The seller ships or hands over the item.
6. **Happy Path Completion**: Buyer receives the item, clicks "Confirm Receipt" on the frontend. The smart contract releases the locked ETH directly to the Seller.
7. **Dispute Handling**: If the item never arrives or is broken, the buyer clicks "Dispute". The funds remain frozen. An **Admin** must intervene.

### 2. The Auction Cycle
1. **Creation**: Seller defines a minimum price, duration, and IPFS metadata.
2. **Bidding**: A buyer bids `0.5 ETH`. The ETH is locked in the contract.
3. **Outbidding**: Buyer B bids `0.6 ETH`. The contract automatically zeroes Buyer A's active bid and moves `0.5 ETH` to a `pendingReturns` array. Buyer A can hit "Withdraw" to instantly get their money back.
4. **Settlement**: The timer expires. Anyone can call `endAuction()`. The highest bid is transferred to the seller. 

### 3. The Admin Role & Intervention
Administrators are super-users defined in the database. They have access to the `/admin` dashboard.
- **Dispute Resolution**: If an Escrow is disputed, an admin reviews evidence (off-chain, via external tickets like Jira). They call `resolveDispute(escrowId, buyerPercent)` on the smart contract. E.g., if set to 100, the buyer gets a full refund. 
- **Content Moderation**: Admins can immediately hide illegal or fraudulent listings from the UI (off-chain deletion) or alter user profiles.
- **Platform Auditing**: Admins can view the system log table, tracking every internal API movement.

---

## 🗄️ Database & Storage Strategies

### Pinata (IPFS)
Pinata is an IPFS pinning service guaranteeing that files are never lost on the decentralized web.
- **Images**: Uploaded as raw files. Pinata generates a CID (Hash). 
- **Metadata**: A JSON file `{"name": "...", "description": "...", "images": ["ipfs://CID"]}` is uploaded. The resulting CID is the only string stored on the Ethereum blockchain to save gas.

### MySQL Schema (Sequelize ORM)
The relational database mirrors the blockchain for fast querying, but also stores data that *should not* be public on chain (like PII).

1. **User Table**:
   - `walletAddress` (Primary Key, e.g. 0x123...)
   - `role` (Admin or User)
   - `nonce` (For SIWE auth verification)
   - `piiEncrypted` & `piiConsent` (Stored securely off-chain for compliance)

2. **Listing Table**:
   - `onChainId` (Maps directly to the ID in the smart contract)
   - `title`, `description`, `category` (For fast text searching)
   - `price`, `images` (JSON array)
   - `status` (active, sold, cancelled)

3. **Escrow Table**:
   - `onChainId` (Maps to Escrow contract ID)
   - `buyer`, `seller`, `amount`, `status`
   - Keeps track of the transaction off-chain so users can see their dashboard without making 100s of RPC calls to the blockchain.

4. **Auction Table**:
   - `onChainId`
   - `highestBid`, `highestBidder`, `endTime`
   - Synced via event listeners to keep the frontend rapidly up to date.

5. **Notification Table**:
   - In-app alerts specific to a `walletAddress`. Automatically triggers when statuses change.

6. **Ticket / TransactionLog Table**:
   - Used for Admin auditing. Tracks external support URLs for disputes and logs all major internal API requests.
