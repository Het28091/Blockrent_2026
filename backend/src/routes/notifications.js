const express = require("express");
const router = express.Router();
const { authMiddleware } = require("../middleware/auth");
const { Notification } = require("../models");

// GET /api/notifications
router.get("/", authMiddleware, async (req, res) => {
    try {
        const notifications = await Notification.findAll({
            where: { walletAddress: req.user.walletAddress },
            order: [["createdAt", "DESC"]],
            limit: 50,
        });
        res.json(notifications);
    } catch (error) {
        res.status(500).json({ error: "Failed to fetch notifications" });
    }
});

// PUT /api/notifications/:id/read
router.put("/:id/read", authMiddleware, async (req, res) => {
    try {
        const notification = await Notification.findByPk(req.params.id);
        if (!notification) return res.status(404).json({ error: "Not found" });
        if (notification.walletAddress !== req.user.walletAddress) {
            return res.status(403).json({ error: "Unauthorized" });
        }

        notification.read = true;
        await notification.save();
        res.json({ message: "Marked as read" });
    } catch (error) {
        res.status(500).json({ error: "Failed to update notification" });
    }
});

// PUT /api/notifications/read-all
router.put("/read-all", authMiddleware, async (req, res) => {
    try {
        await Notification.update(
            { read: true },
            { where: { walletAddress: req.user.walletAddress, read: false } }
        );
        res.json({ message: "All notifications marked as read" });
    } catch (error) {
        res.status(500).json({ error: "Failed to update notifications" });
    }
});

module.exports = router;
