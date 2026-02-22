const jwt = require("jsonwebtoken");
const { User } = require("../models");

async function authMiddleware(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "No token provided" });
    }

    const token = authHeader.split(" ")[1];

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Ensure user is not blocked
        const dbUser = await User.findByPk(decoded.walletAddress);
        if (dbUser && dbUser.status === "blocked") {
            return res.status(403).json({ error: "Account blocked" });
        }

        req.user = decoded; // { walletAddress, role }
        next();
    } catch (error) {
        return res.status(401).json({ error: "Invalid token" });
    }
}

function adminMiddleware(req, res, next) {
    if (req.user.role !== "admin") {
        return res.status(403).json({ error: "Admin access required" });
    }
    next();
}

module.exports = { authMiddleware, adminMiddleware };
