const express = require("express");
const router = express.Router();
const { authMiddleware } = require("../middleware/auth");
const { Auction } = require("../models");

// GET /api/auctions
router.get("/", async (req, res) => {
    try {
        const { status, seller } = req.query;
        const where = {};
        if (status) where.status = status;
        if (seller) where.seller = seller.toLowerCase();

        const auctions = await Auction.findAll({
            where,
            order: [["createdAt", "DESC"]],
        });

        res.json(auctions);
    } catch (error) {
        res.status(500).json({ error: "Failed to fetch auctions" });
    }
});

// GET /api/auctions/:id
router.get("/:id", async (req, res) => {
    try {
        const auction = await Auction.findOne({ where: { onChainId: req.params.id } });
        if (!auction) return res.status(404).json({ error: "Auction not found" });
        res.json(auction);
    } catch (error) {
        res.status(500).json({ error: "Failed to fetch auction" });
    }
});

// POST /api/auctions
router.post("/", authMiddleware, async (req, res) => {
    try {
        const { title, description, minPrice, images, ipfsHash, endTime, onChainId, txHash } = req.body;

        const auction = await Auction.create({
            seller: req.user.walletAddress,
            title,
            description,
            images: images || [],
            minPrice,
            ipfsHash,
            endTime: endTime ? new Date(endTime * 1000) : null,
            onChainId: onChainId || null,
            txHash: txHash || null,
        });

        res.status(201).json(auction);
    } catch (error) {
        console.error("Create auction error:", error);
        res.status(500).json({ error: "Failed to create auction" });
    }
});

module.exports = router;
