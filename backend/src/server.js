const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const mysql = require("mysql2/promise");
require("dotenv").config();

const { sequelize } = require("./models");
const authRoutes = require("./routes/auth");
const userRoutes = require("./routes/users");
const listingRoutes = require("./routes/listings");
const auctionRoutes = require("./routes/auctions");
const adminRoutes = require("./routes/admin");
const notificationRoutes = require("./routes/notifications");
const { startSync } = require("./services/blockchainSync");

const app = express();
const server = http.createServer(app);

// Socket.io
const io = new Server(server, {
    cors: { origin: "*", methods: ["GET", "POST"] },
});

// Make io available to routes
app.set("io", io);

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/listings", listingRoutes);
app.use("/api/auctions", auctionRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/notifications", notificationRoutes);

// Health check
app.get("/api/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Socket.io connection
io.on("connection", (socket) => {
    console.log(`🔌 Client connected: ${socket.id}`);

    socket.on("join", (walletAddress) => {
        socket.join(walletAddress.toLowerCase());
        console.log(`   → ${walletAddress} joined their room`);
    });

    socket.on("disconnect", () => {
        console.log(`🔌 Client disconnected: ${socket.id}`);
    });
});

// Start
const PORT = process.env.PORT || 5000;

async function ensureDatabase() {
    const connection = await mysql.createConnection({
        host: process.env.DB_HOST || "localhost",
        user: process.env.DB_USER || "root",
        password: process.env.DB_PASSWORD || "",
    });
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${process.env.DB_NAME || "BR_DB"}\`;`);
    await connection.end();
    console.log(`✅ Database "${process.env.DB_NAME}" ensured`);
}

async function start() {
    try {
        await ensureDatabase();

        await sequelize.authenticate();
        console.log("✅ MySQL connected");

        await sequelize.sync({ alter: true });
        console.log("✅ Database tables synced");

        // Start blockchain event listener
        startSync(io);

        server.listen(PORT, () => {
            console.log(`🚀 Server running on http://localhost:${PORT}`);
        });
    } catch (error) {
        console.error("❌ Failed to start server:", error);
        process.exit(1);
    }
}

start();
