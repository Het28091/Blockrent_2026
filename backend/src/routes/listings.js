const express = require("express");
const router = express.Router();
const multer = require("multer");
const axios = require("axios");
const fs = require("fs");
const FormData = require("form-data");
const { authMiddleware } = require("../middleware/auth");
const { Listing } = require("../models");

const upload = multer({ dest: "uploads/" });

// GET /api/listings
router.get("/", async (req, res) => {
    try {
        const { status, category, seller, search } = req.query;
        const where = {};

        if (status) where.status = status;
        if (category) where.category = category;
        if (seller) where.seller = seller.toLowerCase();

        let listings = await Listing.findAll({
            where,
            order: [["createdAt", "DESC"]],
        });

        if (search) {
            const s = search.toLowerCase();
            listings = listings.filter(
                (l) =>
                    l.title.toLowerCase().includes(s) ||
                    (l.description && l.description.toLowerCase().includes(s))
            );
        }

        res.json(listings);
    } catch (error) {
        console.error("Get listings error:", error);
        res.status(500).json({ error: "Failed to fetch listings" });
    }
});

// GET /api/listings/:id
router.get("/:id", async (req, res) => {
    try {
        const listing = await Listing.findByPk(req.params.id);
        if (!listing) return res.status(404).json({ error: "Listing not found" });
        res.json(listing);
    } catch (error) {
        res.status(500).json({ error: "Failed to fetch listing" });
    }
});

// POST /api/listings
router.post("/", authMiddleware, async (req, res) => {
    try {
        const { title, description, price, category, images, ipfsHash, listingType, deposit, onChainId, txHash } = req.body;

        const listing = await Listing.create({
            seller: req.user.walletAddress,
            title,
            description,
            price,
            category: category || "general",
            images: images || [],
            ipfsHash,
            listingType: listingType || "sale",
            deposit: deposit || null,
            onChainId: onChainId || null,
            txHash: txHash || null,
        });

        res.status(201).json(listing);
    } catch (error) {
        console.error("Create listing error:", error);
        res.status(500).json({ error: "Failed to create listing" });
    }
});

// DELETE /api/listings/:id
router.delete("/:id", authMiddleware, async (req, res) => {
    try {
        const listing = await Listing.findByPk(req.params.id);
        if (!listing) return res.status(404).json({ error: "Listing not found" });

        // Ensure user owns the listing
        if (listing.seller.toLowerCase() !== req.user.walletAddress.toLowerCase()) {
            return res.status(403).json({ error: "Unauthorized" });
        }

        // Only allow deletion if listing is cancelled/hidden
        if (listing.status !== "cancelled") {
            return res.status(400).json({ error: "You can only delete cancelled/hidden listings" });
        }

        await listing.destroy();
        res.json({ message: "Listing deleted successfully" });
    } catch (error) {
        console.error("Delete listing error:", error);
        res.status(500).json({ error: "Failed to delete listing" });
    }
});

// POST /api/listings/upload — Upload images to Pinata IPFS
router.post("/upload", authMiddleware, upload.array("images", 5), async (req, res) => {
    try {
        const uploadedHashes = [];

        for (const file of req.files) {
            const formData = new FormData();
            formData.append("file", fs.createReadStream(file.path), file.originalname);

            const pinataRes = await axios.post(
                "https://api.pinata.cloud/pinning/pinFileToIPFS",
                formData,
                {
                    maxContentLength: Infinity,
                    headers: {
                        ...formData.getHeaders(),
                        pinata_api_key: process.env.PINATA_API_KEY,
                        pinata_secret_api_key: process.env.PINATA_SECRET_API_KEY,
                    },
                }
            );

            uploadedHashes.push({
                hash: pinataRes.data.IpfsHash,
                url: `${process.env.PINATA_GATEWAY}/${pinataRes.data.IpfsHash}`,
                name: file.originalname,
            });

            // Clean up temp file
            fs.unlinkSync(file.path);
        }

        res.json({ images: uploadedHashes });
    } catch (error) {
        console.error("Upload error:", error);
        res.status(500).json({ error: "Failed to upload to IPFS" });
    }
});

// POST /api/listings/upload-metadata — Upload JSON metadata to Pinata
router.post("/upload-metadata", authMiddleware, async (req, res) => {
    try {
        const metadata = req.body;

        const pinataRes = await axios.post(
            "https://api.pinata.cloud/pinning/pinJSONToIPFS",
            metadata,
            {
                headers: {
                    "Content-Type": "application/json",
                    pinata_api_key: process.env.PINATA_API_KEY,
                    pinata_secret_api_key: process.env.PINATA_SECRET_API_KEY,
                },
            }
        );

        res.json({
            hash: pinataRes.data.IpfsHash,
            url: `${process.env.PINATA_GATEWAY}/${pinataRes.data.IpfsHash}`,
        });
    } catch (error) {
        console.error("Metadata upload error:", error);
        res.status(500).json({ error: "Failed to upload metadata to IPFS" });
    }
});

module.exports = router;
