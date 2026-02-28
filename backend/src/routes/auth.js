/**
 * Authentication Routes (/api/auth)
 * 
 * Implements Sign-In with Ethereum (SIWE) authentication flow:
 * 1. GET /nonce/:walletAddress — Generates a unique nonce for the wallet
 * 2. POST /verify — Verifies the signed SIWE message and issues a JWT
 */

const express = require("express");
const router = express.Router();
const crypto = require("crypto");
const { SiweMessage } = require("siwe");
const jwt = require("jsonwebtoken");
const { User } = require("../models");

/**
 * Generate a cryptographically secure alphanumeric nonce.
 * EIP-4361 requires nonce = 8*(ALPHA / DIGIT).
 */
function generateNonce() {
    return crypto.randomBytes(16).toString("hex");
}

// ─── GET /nonce/:walletAddress ────────────────────────────
// Returns a fresh nonce for the given wallet. Creates the user record if new.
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

// ─── POST /verify ─────────────────────────────────────────
// Verifies the SIWE signature, rotates the nonce, and issues a JWT.
router.post("/verify", async (req, res) => {
    try {
        const { message, signature } = req.body;

        const siweMessage = new SiweMessage(message);
        const { data: fields } = await siweMessage.verify({ signature });

        const address = fields.address.toLowerCase();
        const user = await User.findByPk(address);

        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }

        // Validate nonce to prevent replay attacks
        if (user.nonce !== fields.nonce) {
            return res.status(401).json({ error: "Invalid nonce" });
        }

        // Auto-assign admin role if wallet matches the env variable
        if (process.env.ADMIN_WALLET && address === process.env.ADMIN_WALLET.toLowerCase()) {
            user.role = "admin";
        }

        // Rotate nonce after successful verification
        user.nonce = generateNonce();
        await user.save();

        // Issue JWT with 24-hour expiry
        const token = jwt.sign(
            { walletAddress: address, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: "24h" }
        );

        res.json({
            token,
            user: {
                walletAddress: address,
                username: user.username,
                email: user.email,
                avatar: user.avatar,
                role: user.role,
                status: user.status,
                isNewUser: !user.username,
                piiConsent: user.piiConsent,
            },
        });
    } catch (error) {
        console.error("Verify error:", error.message || error);
        res.status(401).json({ error: "Signature verification failed" });
    }
});

module.exports = router;
