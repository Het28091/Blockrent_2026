# Blockrent

Blockrent is a robust, decentralized Web3 application that allows users to rent, buy, and auction physical or digital assets globally without middlemen. It uses smart contracts to guarantee secure transactions, automated escrows, and dispute resolution.

## 🚀 Quick Start Guide

### Prerequisites
Before running the project locally, ensure you have the following installed:
1. **Node.js** (v18 or higher)
2. **MySQL Server** (Running locally on default port 3306)
3. **MetaMask** Browser Extension (Connected to Localhost 8545 network)
4. **Pinata Account** (Grab your API Key and Secret for IPFS storage)

### Environment Setup
You need to set up `.env` files in both the `backend` and `frontend` directories.

**Backend (`backend/.env`)**:
```env
PORT=5000
DB_HOST=127.0.0.1
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=blockrent
JWT_SECRET=super_secret_jwt_key
PINATA_API_KEY=your_pinata_key
PINATA_SECRET_KEY=your_pinata_secret
```

**Frontend (`frontend/.env`)**:
```env
VITE_API_URL=http://localhost:5000/api
```

---

### Step-by-Step Installation

#### 1. Install Dependencies
Open your terminal at the root of the project and install all dependencies:
```bash
# Install Smart Contract dependencies
cd smart-contracts && npm install

# Install Backend dependencies
cd ../backend && npm install

# Install Frontend dependencies
cd ../frontend && npm install
```

#### 2. Start Local Blockchain
Open a new terminal session, navigate to the `smart-contracts` folder, and spin up the Hardhat local node:
```bash
cd smart-contracts
npx hardhat node
```
*Keep this terminal running.*

#### 3. Deploy Smart Contracts
Open a **new** terminal session, and deploy the contracts to your local Hardhat node:
```bash
cd smart-contracts
npx hardhat run scripts/deploy.js --network localhost
```
*Note: This script automatically syncs the generated ABIs and Contract Addresses to the `shared/` folder, linking the frontend and backend.*

#### 4. Start the Backend API
Open a **new** terminal session, start the backend server. Sequelize will automatically sync the database schemas.
```bash
cd backend
npm run dev
```

#### 5. Start the Frontend Application
Open a **new** terminal session to boot up the Vite frontend:
```bash
cd frontend
npm run dev
```

#### 6. Access the App
Open your browser and navigate to `http://localhost:5173`. Connect your MetaMask wallet (make sure it's set to Localhost 8545 and import one of the private keys provided by the Hardhat node terminal) to start testing!
