const express = require("express");
const router = express.Router();
const { authMiddleware } = require("../middleware/auth");
const { User } = require("../models");

// GET /api/users/profile
router.get("/profile", authMiddleware, async (req, res) => {
    try {
        const user = await User.findByPk(req.user.walletAddress);
        if (!user) return res.status(404).json({ error: "User not found" });

        res.json({
            walletAddress: user.walletAddress,
            username: user.username,
            email: user.email,
            avatar: user.avatar,
            role: user.role,
            piiConsent: user.piiConsent,
            linkedWallets: user.linkedWallets,
            createdAt: user.createdAt,
        });
    } catch (error) {
        res.status(500).json({ error: "Failed to get profile" });
    }
});

// PUT /api/users/profile
router.put("/profile", authMiddleware, async (req, res) => {
    try {
        const user = await User.findByPk(req.user.walletAddress);
        if (!user) return res.status(404).json({ error: "User not found" });

        const { username, email, avatar } = req.body;
        if (username) user.username = username;
        if (email) user.email = email;
        if (avatar) user.avatar = avatar;

        await user.save();
        res.json({ message: "Profile updated", user });
    } catch (error) {
        res.status(500).json({ error: "Failed to update profile" });
    }
});

// POST /api/users/consent
router.post("/consent", authMiddleware, async (req, res) => {
    try {
        const user = await User.findByPk(req.user.walletAddress);
        if (!user) return res.status(404).json({ error: "User not found" });

        const { consent, encryptedPii } = req.body;
        user.piiConsent = consent;
        if (encryptedPii) user.piiEncrypted = encryptedPii;

        await user.save();
        res.json({ message: "Consent updated" });
    } catch (error) {
        res.status(500).json({ error: "Failed to update consent" });
    }
});

// POST /api/users/link-wallet
router.post("/link-wallet", authMiddleware, async (req, res) => {
    try {
        const user = await User.findByPk(req.user.walletAddress);
        if (!user) return res.status(404).json({ error: "User not found" });

        const { secondaryWallet } = req.body;
        if (!secondaryWallet) {
            return res.status(400).json({ error: "Secondary wallet required" });
        }

        const wallets = user.linkedWallets || [];
        if (!wallets.includes(secondaryWallet.toLowerCase())) {
            wallets.push(secondaryWallet.toLowerCase());
            user.linkedWallets = wallets;
            await user.save();
        }

        res.json({ message: "Wallet linked", linkedWallets: user.linkedWallets });
    } catch (error) {
        res.status(500).json({ error: "Failed to link wallet" });
    }
});

module.exports = router;
