/**
 * Blockrent Backend Server
 * 
 * Main entry point for the Express.js backend.
 * Sets up middleware, API routes, Socket.io for real-time notifications,
 * and initializes the database and blockchain event sync.
 */

const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const mysql = require("mysql2/promise");
require("dotenv").config();

// ─── Model & Route Imports ────────────────────────────────
const { sequelize } = require("./models");
const authRoutes = require("./routes/auth");
const userRoutes = require("./routes/users");
const listingRoutes = require("./routes/listings");
const auctionRoutes = require("./routes/auctions");
const adminRoutes = require("./routes/admin");
const notificationRoutes = require("./routes/notifications");
const { startSync } = require("./services/blockchainSync");

// ─── Express & Socket.io Setup ────────────────────────────
const app = express();
const server = http.createServer(app);

const io = new Server(server, {
    cors: { origin: "*", methods: ["GET", "POST"] },
});

// Make io available to routes for real-time event emission
app.set("io", io);

// ─── Middleware ────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// ─── API Routes ───────────────────────────────────────────
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/listings", listingRoutes);
app.use("/api/auctions", auctionRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/notifications", notificationRoutes);

// Health check endpoint
app.get("/api/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// ─── Socket.io Connection Handling ────────────────────────
io.on("connection", (socket) => {
    // When a user connects, they join a room keyed by their wallet address
    socket.on("join", (walletAddress) => {
        socket.join(walletAddress.toLowerCase());
    });
});

// ─── Database Bootstrap ───────────────────────────────────
const PORT = process.env.PORT || 5000;

/**
 * Ensures the MySQL database exists before Sequelize tries to connect.
 */
async function ensureDatabase() {
    const connection = await mysql.createConnection({
        host: process.env.DB_HOST || "localhost",
        user: process.env.DB_USER || "root",
        password: process.env.DB_PASSWORD || "",
    });
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${process.env.DB_NAME || "BR_DB"}\`;`);
    await connection.end();
}

/**
 * Main startup sequence:
 * 1. Ensure DB exists
 * 2. Authenticate Sequelize connection
 * 3. Sync table schema
 * 4. Start blockchain event listeners
 * 5. Start HTTP server
 */
async function start() {
    try {
        await ensureDatabase();
        await sequelize.authenticate();
        console.log("Database connected");

        await sequelize.sync({ alter: true });
        console.log("Database tables synced");

        // Start blockchain event listener
        startSync(io);

        server.listen(PORT, () => {
            console.log(`Server running on http://localhost:${PORT}`);
        });
    } catch (error) {
        console.error("Failed to start server:", error);
        process.exit(1);
    }
}

start();
