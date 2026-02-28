const { Sequelize, DataTypes } = require("sequelize");

const sequelize = new Sequelize(
    process.env.DB_NAME || "blockrent",
    process.env.DB_USER || "root",
    process.env.DB_PASSWORD || "",
    {
        host: process.env.DB_HOST || "localhost",
        dialect: "mysql",
        logging: false,
        pool: {
            max: 10,
            min: 0,
            acquire: 30000,
            idle: 10000,
        },
    }
);

// ─── User Model ───────────────────────────────
const User = sequelize.define("User", {
    walletAddress: {
        type: DataTypes.STRING,
        primaryKey: true,
        allowNull: false,
    },
    username: {
        type: DataTypes.STRING,
        defaultValue: null,
    },
    email: {
        type: DataTypes.STRING,
        defaultValue: null,
    },
    avatar: {
        type: DataTypes.STRING,
        defaultValue: null,
    },
    role: {
        type: DataTypes.ENUM("user", "admin"),
        defaultValue: "user",
    },
    status: {
        type: DataTypes.ENUM("active", "warned", "blocked"),
        defaultValue: "active",
    },
    nonce: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    piiEncrypted: {
        type: DataTypes.TEXT,
        defaultValue: null,
    },
    piiConsent: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
    },
    linkedWallets: {
        type: DataTypes.JSON,
        defaultValue: [],
    },
});

// ─── Support Ticket Model ─────────────────────
const Ticket = sequelize.define("Ticket", {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
    },
    escrowId: {
        type: DataTypes.INTEGER,
        allowNull: false,
    },
    status: {
        type: DataTypes.ENUM("open", "investigating", "resolved"),
        defaultValue: "open",
    },
    externalUrl: {
        type: DataTypes.STRING, // Link to Jira, Zendesk, etc.
        defaultValue: null,
    },
    adminNotes: {
        type: DataTypes.TEXT,
        defaultValue: null,
    }
});

// ─── Listing Model ────────────────────────────
const Listing = sequelize.define("Listing", {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
    },
    onChainId: {
        type: DataTypes.INTEGER,
        unique: true,
        allowNull: true,
    },
    seller: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    title: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    description: {
        type: DataTypes.TEXT,
    },
    price: {
        type: DataTypes.STRING, // Wei as string
        allowNull: false,
    },
    deposit: {
        type: DataTypes.STRING, // Wei as string (e.g., 0.5 ETH)
        allowNull: true,
    },
    category: {
        type: DataTypes.STRING,
        defaultValue: "general",
    },
    images: {
        type: DataTypes.JSON,
        defaultValue: [],
    },
    ipfsHash: {
        type: DataTypes.STRING,
    },
    listingType: {
        type: DataTypes.ENUM("sale", "rental"),
        defaultValue: "sale",
    },
    status: {
        type: DataTypes.ENUM("active", "sold", "cancelled"),
        defaultValue: "active",
    },
    txHash: {
        type: DataTypes.STRING,
    },
});

// ─── Escrow Model ─────────────────────────────
const Escrow = sequelize.define("Escrow", {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
    },
    onChainId: {
        type: DataTypes.INTEGER,
        unique: true,
    },
    listingId: {
        type: DataTypes.INTEGER,
    },
    buyer: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    seller: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    amount: {
        type: DataTypes.STRING,
    },
    securityDeposit: {
        type: DataTypes.STRING,
        defaultValue: "0",
    },
    status: {
        type: DataTypes.ENUM("active", "rental_ongoing", "return_pending", "released", "disputed", "resolved"),
        defaultValue: "active",
    },
    disputeReason: {
        type: DataTypes.TEXT,
    },
    txHash: {
        type: DataTypes.STRING,
    },
});

// ─── Auction Model ────────────────────────────
const Auction = sequelize.define("Auction", {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
    },
    onChainId: {
        type: DataTypes.INTEGER,
        unique: true,
    },
    seller: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    title: {
        type: DataTypes.STRING,
    },
    description: {
        type: DataTypes.TEXT,
    },
    images: {
        type: DataTypes.JSON,
        defaultValue: [],
    },
    ipfsHash: {
        type: DataTypes.STRING,
    },
    minPrice: {
        type: DataTypes.STRING,
    },
    highestBid: {
        type: DataTypes.STRING,
        defaultValue: "0",
    },
    highestBidder: {
        type: DataTypes.STRING,
    },
    endTime: {
        type: DataTypes.DATE,
    },
    status: {
        type: DataTypes.ENUM("active", "ended", "cancelled"),
        defaultValue: "active",
    },
    txHash: {
        type: DataTypes.STRING,
    },
});

// ─── Notification Model ───────────────────────
const Notification = sequelize.define("Notification", {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
    },
    walletAddress: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    type: {
        type: DataTypes.ENUM(
            "listing_created",
            "listing_sold",
            "escrow_created",
            "escrow_released",
            "escrow_disputed",
            "bid_placed",
            "auction_ended",
            "auction_outbid",
            "system"
        ),
        defaultValue: "system",
    },
    title: {
        type: DataTypes.STRING,
    },
    message: {
        type: DataTypes.TEXT,
    },
    metadata: {
        type: DataTypes.JSON,
        defaultValue: {},
    },
    read: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
    },
});

// ─── Transaction Log Model ────────────────────
const TransactionLog = sequelize.define("TransactionLog", {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
    },
    action: {
        type: DataTypes.STRING,
        allowNull: false, // "listing_created", "listing_sold", "escrow_released", "bid_placed", "auction_ended"
    },
    walletAddress: {
        type: DataTypes.STRING, // The primary actor
    },
    details: {
        type: DataTypes.TEXT, // Human readable summary ("User 0xABC bought Listing #4")
    },
    metadata: {
        type: DataTypes.JSON, // { listingId: 4, price: "0.5" }
        defaultValue: {},
    },
    txHash: {
        type: DataTypes.STRING, // On-chain transaction hash if applicable
    }
});

// ─── Profile Update Model ─────────────────────
const ProfileUpdate = sequelize.define("ProfileUpdate", {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
    },
    walletAddress: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    requestedUsername: {
        type: DataTypes.STRING,
    },
    requestedEmail: {
        type: DataTypes.STRING,
    },
    requestedAvatar: {
        type: DataTypes.STRING,
    },
    status: {
        type: DataTypes.ENUM("pending", "approved", "rejected"),
        defaultValue: "pending",
    },
    adminNotes: {
        type: DataTypes.TEXT,
    }
});

// ─── Associations ─────────────────────────────
User.hasMany(Listing, { foreignKey: "seller", sourceKey: "walletAddress" });
Listing.belongsTo(User, { foreignKey: "seller", targetKey: "walletAddress" });

User.hasMany(Notification, { foreignKey: "walletAddress", sourceKey: "walletAddress" });
Notification.belongsTo(User, { foreignKey: "walletAddress", targetKey: "walletAddress" });

Escrow.hasOne(Ticket, { foreignKey: "escrowId", sourceKey: "onChainId" });
Ticket.belongsTo(Escrow, { foreignKey: "escrowId", targetKey: "onChainId" });

User.hasMany(ProfileUpdate, { foreignKey: "walletAddress", sourceKey: "walletAddress" });
ProfileUpdate.belongsTo(User, { foreignKey: "walletAddress", targetKey: "walletAddress" });

module.exports = {
    sequelize,
    User,
    Listing,
    Escrow,
    Auction,
    Notification,
    Ticket,
    TransactionLog,
    ProfileUpdate,
};
