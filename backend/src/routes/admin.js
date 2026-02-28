const express = require("express");
const router = express.Router();
const { authMiddleware, adminMiddleware } = require("../middleware/auth");
const { Listing, Escrow, Notification, User, Ticket, TransactionLog, ProfileUpdate } = require("../models");

// PUT /api/admin/listings/:id/moderate
router.put(
    "/listings/:id/moderate",
    authMiddleware,
    adminMiddleware,
    async (req, res) => {
        try {
            const listing = await Listing.findByPk(req.params.id);
            if (!listing) return res.status(404).json({ error: "Listing not found" });

            const { action } = req.body; // "hide" or "restore"

            if (action === "hide") {
                listing.status = "cancelled";
            } else if (action === "restore") {
                listing.status = "active";
            }

            await listing.save();

            // Notify the seller
            await Notification.create({
                walletAddress: listing.seller,
                type: "system",
                title: "Listing Moderated",
                message: `Your listing "${listing.title}" has been ${action === "hide" ? "hidden" : "restored"} by an admin.`,
                metadata: { listingId: listing.id, action },
            });

            const io = req.app.get("io");
            io.to(listing.seller).emit("notification", {
                type: "system",
                message: `Listing "${listing.title}" ${action}d`,
            });

            res.json({ message: `Listing ${action}d`, listing });
        } catch (error) {
            res.status(500).json({ error: "Failed to moderate listing" });
        }
    }
);

// POST /api/admin/disputes/:id/resolve
router.post(
    "/disputes/:id/resolve",
    authMiddleware,
    adminMiddleware,
    async (req, res) => {
        try {
            const escrow = await Escrow.findOne({
                where: { onChainId: req.params.id },
            });
            if (!escrow) return res.status(404).json({ error: "Escrow not found" });

            const { buyerPercent, resolution } = req.body;
            escrow.status = "resolved";
            await escrow.save();

            // Notify both parties
            for (const addr of [escrow.buyer, escrow.seller]) {
                await Notification.create({
                    walletAddress: addr,
                    type: "system",
                    title: "Dispute Resolved",
                    message: resolution || `Dispute for escrow #${escrow.onChainId} has been resolved.`,
                    metadata: { escrowId: escrow.onChainId, buyerPercent },
                });

                const io = req.app.get("io");
                io.to(addr).emit("notification", {
                    type: "system",
                    message: `Dispute resolved for escrow #${escrow.onChainId}`,
                });
            }

            res.json({ message: "Dispute resolved", escrow });
        } catch (error) {
            res.status(500).json({ error: "Failed to resolve dispute" });
        }
    }
);

// GET /api/admin/stats
router.get("/stats", authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const totalListings = await Listing.count();
        const activeListings = await Listing.count({ where: { status: "active" } });
        const disputedEscrows = await Escrow.count({ where: { status: "disputed" } });
        const totalEscrows = await Escrow.count();

        res.json({
            totalListings,
            activeListings,
            disputedEscrows,
            totalEscrows,
        });
    } catch (error) {
        res.status(500).json({ error: "Failed to get stats" });
    }
});

// GET /api/admin/disputes
router.get("/disputes", authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const disputes = await Escrow.findAll({
            where: { status: "disputed" },
            order: [["createdAt", "DESC"]],
        });
        res.json(disputes);
    } catch (error) {
        res.status(500).json({ error: "Failed to get disputes" });
    }
});

// GET /api/admin/listings (Fetch ALL listings, including cancelled)
router.get("/listings", authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const listings = await Listing.findAll({ order: [["createdAt", "DESC"]] });
        res.json(listings);
    } catch (error) {
        res.status(500).json({ error: "Failed to get listings" });
    }
});

// GET /api/admin/users
router.get("/users", authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const users = await User.findAll({ attributes: { exclude: ['piiEncrypted'] }, order: [["createdAt", "DESC"]] });
        res.json(users);
    } catch (error) {
        res.status(500).json({ error: "Failed to get users" });
    }
});

// PUT /api/admin/users/:walletAddress/status
router.put("/users/:walletAddress/status", authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const user = await User.findByPk(req.params.walletAddress);
        if (!user) return res.status(404).json({ error: "User not found" });

        const { status } = req.body; // "active", "warned", "blocked"
        if (!["active", "warned", "blocked"].includes(status)) {
            return res.status(400).json({ error: "Invalid status" });
        }

        user.status = status;
        await user.save();

        if (status === "warned") {
            await Notification.create({
                walletAddress: user.walletAddress,
                type: "system",
                title: "Official Warning",
                message: "You have received an official warning from an admin regarding your account activity.",
            });
            const io = req.app.get("io");
            io.to(user.walletAddress).emit("notification", { type: "system", message: "Official Warning Received" });
        }

        res.json({ message: `User status updated to ${status}`, user });
    } catch (error) {
        res.status(500).json({ error: "Failed to update user status" });
    }
});

// DELETE /api/admin/users/:walletAddress
router.delete("/users/:walletAddress", authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const user = await User.findByPk(req.params.walletAddress);
        if (!user) return res.status(404).json({ error: "User not found" });

        // Ensure we don't allow an admin to delete themselves to prevent locking out
        if (req.user.walletAddress.toLowerCase() === req.params.walletAddress.toLowerCase()) {
            return res.status(400).json({ error: "Cannot delete your own admin account" });
        }

        await user.destroy();
        res.json({ message: "User deleted successfully" });
    } catch (error) {
        console.error("Failed to delete user:", error);
        res.status(500).json({ error: "Failed to delete user" });
    }
});

// GET /api/admin/tickets
router.get("/tickets", authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const tickets = await Ticket.findAll({
            include: [{ model: Escrow }],
            order: [["createdAt", "DESC"]],
        });
        res.json(tickets);
    } catch (error) {
        res.status(500).json({ error: "Failed to get tickets" });
    }
});

// POST /api/admin/tickets
router.post("/tickets", authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const { escrowId, externalUrl, adminNotes } = req.body;
        const ticket = await Ticket.create({ escrowId, externalUrl, adminNotes });
        res.json(ticket);
    } catch (error) {
        res.status(500).json({ error: "Failed to create ticket" });
    }
});

// PUT /api/admin/tickets/:id
router.put("/tickets/:id", authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const ticket = await Ticket.findByPk(req.params.id);
        if (!ticket) return res.status(404).json({ error: "Ticket not found" });

        const { status, externalUrl, adminNotes } = req.body;
        if (status) ticket.status = status;
        if (externalUrl !== undefined) ticket.externalUrl = externalUrl;
        if (adminNotes !== undefined) ticket.adminNotes = adminNotes;

        await ticket.save();
        res.json(ticket);
    } catch (error) {
        res.status(500).json({ error: "Failed to update ticket" });
    }
});

// GET /api/admin/logs
router.get("/logs", authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const logs = await TransactionLog.findAll({
            order: [["createdAt", "DESC"]],
        });
        res.json(logs);
    } catch (error) {
        console.error("Failed to get logs:", error);
        res.status(500).json({ error: "Failed to fetch transaction logs" });
    }
});

// DELETE /api/admin/logs
router.delete("/logs", authMiddleware, adminMiddleware, async (req, res) => {
    try {
        await TransactionLog.destroy({ where: {}, truncate: true });
        res.json({ message: "All transaction logs cleared successfully" });
    } catch (error) {
        console.error("Failed to clear logs:", error);
        res.status(500).json({ error: "Failed to clear transaction logs" });
    }
});
// GET /api/admin/profile-requests
router.get("/profile-requests", authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const requests = await ProfileUpdate.findAll({
            where: { status: "pending" },
            include: [{ model: User, attributes: ['username', 'email'] }],
            order: [["createdAt", "DESC"]]
        });
        res.json(requests);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to get profile requests" });
    }
});

// POST /api/admin/profile-requests/:id/resolve
router.post("/profile-requests/:id/resolve", authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const request = await ProfileUpdate.findByPk(req.params.id);
        if (!request) return res.status(404).json({ error: "Request not found" });

        const { action, adminNotes } = req.body; // "approve" or "reject"

        request.status = action === "approve" ? "approved" : "rejected";
        if (adminNotes) request.adminNotes = adminNotes;
        await request.save();

        if (action === "approve") {
            const user = await User.findByPk(request.walletAddress);
            if (user) {
                if (request.requestedUsername) user.username = request.requestedUsername;
                if (request.requestedEmail) user.email = request.requestedEmail;
                if (request.requestedAvatar) user.avatar = request.requestedAvatar;
                await user.save();
            }
        }

        // Notify user
        await Notification.create({
            walletAddress: request.walletAddress,
            type: "system",
            title: "Profile Update " + (action === "approve" ? "Approved" : "Rejected"),
            message: `Your profile update request has been ${action === "approve" ? "approved" : "rejected"}.`,
        });

        const io = req.app.get("io");
        io.to(request.walletAddress).emit("notification", { type: "system", message: "Profile update resolved" });

        res.json({ message: `Request ${action}d`, request });
    } catch (error) {
        res.status(500).json({ error: "Failed to resolve request" });
    }
});

module.exports = router;
