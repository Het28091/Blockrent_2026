# Blockrent

Blockrent is a decentralized Web3 platform for renting, buying, and auctioning physical or digital assets without middlemen. It uses Ethereum smart contracts for secure transactions, automated escrows, and on-chain dispute resolution.

## Tech Stack

| Layer            | Technology                                         |
|------------------|----------------------------------------------------|
| Smart Contracts  | Solidity 0.8.20, Hardhat, OpenZeppelin             |
| Backend API      | Node.js, Express, Sequelize, MySQL, Socket.io      |
| Frontend         | React 19, Vite, ethers.js, React Router            |
| Authentication   | Sign-In with Ethereum (SIWE), JWT                  |
| Storage          | IPFS via Pinata                                    |

---

## Prerequisites

Before running the project locally, ensure you have:

1. **Node.js** v18 or higher — [Download](https://nodejs.org/)
2. **MySQL Server** running locally on port `3306` — [Download](https://dev.mysql.com/downloads/)
3. **MetaMask** browser extension — [Install](https://metamask.io/)
4. **Pinata account** for IPFS image uploads — [Sign up](https://www.pinata.cloud/)

---

## Environment Setup

### Backend

Copy the example env file and fill in your values:

```bash
cd backend
cp .env.example .env
```

Then open `backend/.env` and update:

| Variable               | Description                                                    |
|------------------------|----------------------------------------------------------------|
| `DB_PASSWORD`          | Your MySQL root password                                       |
| `DB_NAME`              | Database name (default: `BR_DB`, auto-created on first run)    |
| `JWT_SECRET`           | Any random string for signing auth tokens                      |
| `PINATA_API_KEY`       | Your Pinata API key (from dashboard)                           |
| `PINATA_SECRET_API_KEY`| Your Pinata secret API key (from dashboard)                    |
| `PINATA_GATEWAY`       | `https://gateway.pinata.cloud/ipfs` (default)                  |
| `RPC_URL`              | `http://127.0.0.1:8545` (local Hardhat node)                  |
| `ADMIN_WALLET`         | Wallet address to grant admin privileges on login              |

> **Tip:** For local development, use the first Hardhat account (`0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`) as `ADMIN_WALLET`.

### Frontend

The frontend does not require a `.env` file. The API URL (`http://localhost:5000/api`) is configured in `frontend/src/services/api.js`.

---

## Step-by-Step Installation

### 1. Install Dependencies

```bash
# Smart Contracts
cd smart-contracts && npm install

# Backend
cd ../backend && npm install

# Frontend
cd ../frontend && npm install
```

### 2. Start the Local Blockchain

Open a **new terminal** and start the Hardhat local node:

```bash
cd smart-contracts
npx hardhat node
```

> Keep this terminal running. It provides 20 pre-funded test accounts with private keys.

### 3. Deploy Smart Contracts

Open a **new terminal** and deploy to the local node:

```bash
cd smart-contracts
npx hardhat run scripts/deploy.js --network localhost
```

> This auto-generates `shared/contracts.json` containing ABIs and addresses used by both the backend and frontend.

### 4. Start the Backend API

Open a **new terminal**:

```bash
cd backend
npm run dev
```

> The server auto-creates the MySQL database and syncs all table schemas on startup.

### 5. Start the Frontend

Open a **new terminal**:

```bash
cd frontend
npm run dev
```

### 6. Access the App

1. Open `http://localhost:5173` in your browser
2. Open MetaMask and add a custom network:
   - **Network Name:** Hardhat Localhost
   - **RPC URL:** `http://127.0.0.1:8545`
   - **Chain ID:** `31337`
   - **Currency Symbol:** ETH
3. Import a Hardhat test account using one of the private keys printed in the Hardhat node terminal
4. Click **Connect Wallet** on the Blockrent landing page to get started

---

## Project Structure

```
blockrent/
├── smart-contracts/     # Solidity contracts, Hardhat config, deploy scripts
│   ├── contracts/       # BlockrentMarketplace, Escrow, Auction, Fractional
│   └── scripts/         # deploy.js (outputs to shared/)
├── backend/             # Express API server
│   ├── src/
│   │   ├── models/      # Sequelize models (User, Listing, Escrow, Auction, etc.)
│   │   ├── routes/      # API endpoints (auth, listings, auctions, admin, etc.)
│   │   └── services/    # Blockchain event sync service
│   └── .env.example     # Environment variable template
├── frontend/            # React + Vite SPA
│   └── src/
│       ├── components/  # Reusable UI components (Navbar, Modals, Toast, etc.)
│       ├── context/     # Auth, Contract, Toast, Notification providers
│       ├── pages/       # Route pages (Dashboard, Marketplace, Admin, etc.)
│       └── utils/       # Utility functions (error parser, etc.)
├── shared/              # Auto-generated contract ABIs and addresses
└── README.md
```

---

## Key Features

- **Marketplace** — List items for sale or rent with IPFS image hosting
- **Escrow System** — Smart contract-backed escrow with multi-phase rental flow
- **Auction Engine** — Timed auctions with live bidding and auto-settlement
- **Admin Panel** — Full admin dashboard with user warnings, dispute resolution, and logs
- **Real-time Notifications** — Socket.io powered live notifications
- **SIWE Authentication** — Passwordless login with Ethereum wallet signatures

---

## License

This project is for educational purposes.
