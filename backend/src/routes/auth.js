const express = require("express");
const router = express.Router();
const crypto = require("crypto");
const { SiweMessage } = require("siwe");
const jwt = require("jsonwebtoken");
const { User } = require("../models");

// Generate alphanumeric nonce (EIP-4361 requires nonce = 8*( ALPHA / DIGIT ))
function generateNonce() {
    return crypto.randomBytes(16).toString("hex"); // 32 chars, alphanumeric
}

// GET /api/auth/nonce/:walletAddress
router.get("/nonce/:walletAddress", async (req, res) => {
    try {
        const { walletAddress } = req.params;
        const address = walletAddress.toLowerCase();
        const nonce = generateNonce();

        let user = await User.findByPk(address);
        if (!user) {
            user = await User.create({ walletAddress: address, nonce });
        } else {
            user.nonce = nonce;
            await user.save();
        }

        res.json({ nonce, isNewUser: !user.username });
    } catch (error) {
        console.error("Nonce error:", error);
        res.status(500).json({ error: "Failed to generate nonce" });
    }
});

// POST /api/auth/verify
router.post("/verify", async (req, res) => {
    try {
        const { message, signature } = req.body;

        console.log("📝 Verifying SIWE message...");

        const siweMessage = new SiweMessage(message);
        const { data: fields } = await siweMessage.verify({ signature });

        console.log("✅ Signature valid for:", fields.address);

        const address = fields.address.toLowerCase();
        const user = await User.findByPk(address);

        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }

        if (user.nonce !== fields.nonce) {
            console.error("❌ Nonce mismatch:", { expected: user.nonce, got: fields.nonce });
            return res.status(401).json({ error: "Invalid nonce" });
        }

        // Check if this wallet is the designated owner/admin
        if (process.env.ADMIN_WALLET && address === process.env.ADMIN_WALLET.toLowerCase()) {
            user.role = "admin";
        }

        // Rotate nonce (prevent replay)
        user.nonce = generateNonce();
        await user.save();

        // Issue JWT
        const token = jwt.sign(
            { walletAddress: address, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: "24h" }
        );

        console.log("🎫 JWT issued for:", address);

        res.json({
            token,
            user: {
                walletAddress: address,
                username: user.username,
                email: user.email,
                avatar: user.avatar,
                role: user.role,
                isNewUser: !user.username,
                piiConsent: user.piiConsent,
            },
        });
    } catch (error) {
        console.error("❌ Verify error:", error.message || error);
        res.status(401).json({ error: "Signature verification failed" });
    }
});

module.exports = router;

