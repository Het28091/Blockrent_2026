const express = require("express");
const router = express.Router();
const { authMiddleware } = require("../middleware/auth");
const { User, ProfileUpdate } = require("../models");
const { SiweMessage } = require("siwe");

// GET /api/users/profile
router.get("/profile", authMiddleware, async (req, res) => {
    try {
        const user = await User.findByPk(req.user.walletAddress);
        if (!user) return res.status(404).json({ error: "User not found" });

        const pendingUpdates = await ProfileUpdate.findAll({
            where: { walletAddress: user.walletAddress, status: "pending" }
        });

        res.json({
            walletAddress: user.walletAddress,
            username: user.username,
            email: user.email,
            avatar: user.avatar,
            role: user.role,
            status: user.status,
            piiConsent: user.piiConsent,
            linkedWallets: user.linkedWallets,
            createdAt: user.createdAt,
            pendingUpdates: pendingUpdates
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

        // Create a new pending Profile Update request
        const updateRequest = await ProfileUpdate.create({
            walletAddress: user.walletAddress,
            requestedUsername: username || null,
            requestedEmail: email || null,
            requestedAvatar: avatar || null,
            status: "pending"
        });

        res.json({ message: "Profile update request submitted for admin approval", pendingUpdateId: updateRequest.id });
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

        const { message, signature } = req.body;
        if (!message || !signature) {
            return res.status(400).json({ error: "SIWE message and signature required" });
        }

        // Verify the SIWE message to prove ownership of the secondary wallet
        const siweMessage = new SiweMessage(message);
        const { data: fields } = await siweMessage.verify({ signature });
        const secondaryWallet = fields.address.toLowerCase();

        // Also check if the secondary wallet exists and has the correct nonce
        const secUser = await User.findByPk(secondaryWallet);
        if (!secUser || secUser.nonce !== fields.nonce) {
            return res.status(401).json({ error: "Invalid nonce for secondary wallet" });
        }

        if (secondaryWallet === user.walletAddress) {
            return res.status(400).json({ error: "Cannot link your primary wallet" });
        }

        // Check if any other user is already using this wallet
        const allUsers = await User.findAll();
        for (const u of allUsers) {
            if (u.walletAddress === user.walletAddress) continue; // Skip the current user

            const uWallets = u.linkedWallets || [];

            // Check if it's already someone else's secondary wallet
            if (uWallets.includes(secondaryWallet)) {
                return res.status(400).json({ error: "This wallet is already linked to another user's account." });
            }

            // Check if it's someone else's active primary wallet
            // (Note: getNonce creates a blank user row for the secondary wallet to store the nonce. 
            // We distinguish a "real" primary account by checking if it has profile data or linked wallets)
            if (u.walletAddress === secondaryWallet) {
                if (u.username || u.email || uWallets.length > 0) {
                    return res.status(400).json({ error: "This wallet is already actively registered as a primary account." });
                }
            }
        }

        const wallets = user.linkedWallets || [];
        if (!wallets.includes(secondaryWallet)) {
            wallets.push(secondaryWallet);
            user.linkedWallets = wallets;
            await user.save();
        }

        res.json({ message: "Wallet linked", linkedWallets: user.linkedWallets });
    } catch (error) {
        console.error("Link wallet error:", error);
        res.status(500).json({ error: "Failed to link wallet. Signature check failed." });
    }
});

module.exports = router;
