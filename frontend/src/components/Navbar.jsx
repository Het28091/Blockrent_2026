import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { FiHome, FiGrid, FiPlus, FiUser, FiShield, FiLogOut, FiBell, FiTrendingUp } from "react-icons/fi";
import { useState, useEffect } from "react";
import api from "../services/api";

export default function Navbar() {
    const { account, user, token, isAuthenticated, isAdmin, connectWallet, signIn, disconnect } = useAuth();
    const { showToast } = useToast();
    const location = useLocation();
    const navigate = useNavigate();
    const [notifications, setNotifications] = useState([]);
    const [showNotifs, setShowNotifs] = useState(false);
    const [connecting, setConnecting] = useState(false);

    useEffect(() => {
        if (token) {
            api.getNotifications(token).then((data) => {
                if (Array.isArray(data)) setNotifications(data);
            });
        }
    }, [token]);

    const unreadCount = notifications.filter((n) => !n.read).length;

    const handleConnect = async () => {
        try {
            setConnecting(true);
            const address = await connectWallet();
            const result = await signIn(address);
            if (result.user.role === "admin") {
                navigate("/admin");
            }
        } catch (err) {
            console.error(err);
            showToast(err.message, "error");
        } finally {
            setConnecting(false);
        }
    };

    const isActive = (path) => location.pathname === path;

    const formatAddress = (addr) =>
        addr ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : "";

    return (
        <nav className="navbar">
            <Link to="/" className="navbar-brand">
                <span className="logo-icon">⬡</span>
                Blockrent
            </Link>

            <div className="navbar-links">
                <Link to="/" className={`nav-link ${isActive("/") ? "active" : ""}`}>
                    <FiHome /> Marketplace
                </Link>
                {isAuthenticated && (
                    <>
                        <Link to="/dashboard" className={`nav-link ${isActive("/dashboard") ? "active" : ""}`}>
                            <FiGrid /> Dashboard
                        </Link>
                        <Link to="/auctions" className={`nav-link ${isActive("/auctions") ? "active" : ""}`}>
                            <FiTrendingUp /> Auctions
                        </Link>
                        {isAdmin && (
                            <Link to="/admin" className={`nav-link ${isActive("/admin") ? "active" : ""}`}>
                                <FiShield /> Admin
                            </Link>
                        )}
                        <Link to="/create" className={`nav-link ${isActive("/create") ? "active" : ""}`}>
                            <FiPlus /> Create
                        </Link>
                    </>
                )}
            </div>

            <div className="navbar-actions">
                {isAuthenticated ? (
                    <>
                        <div style={{ position: "relative" }}>
                            <button
                                className="notification-bell"
                                onClick={() => setShowNotifs(!showNotifs)}
                            >
                                <FiBell />
                                {unreadCount > 0 && (
                                    <span className="notification-badge">{unreadCount}</span>
                                )}
                            </button>

                            {showNotifs && (
                                <div
                                    style={{
                                        position: "absolute",
                                        top: "100%",
                                        right: 0,
                                        width: "320px",
                                        maxHeight: "400px",
                                        overflowY: "auto",
                                        background: "var(--bg-secondary)",
                                        border: "1px solid var(--border-color)",
                                        borderRadius: "var(--radius-lg)",
                                        padding: "12px",
                                        marginTop: "8px",
                                        zIndex: 200,
                                    }}
                                >
                                    <div className="flex items-center justify-between mb-4">
                                        <strong>Notifications</strong>
                                        <button
                                            className="btn btn-sm btn-secondary"
                                            onClick={() => {
                                                api.markAllRead(token);
                                                setNotifications((n) => n.map((x) => ({ ...x, read: true })));
                                            }}
                                        >
                                            Mark all read
                                        </button>
                                    </div>
                                    {notifications.length === 0 ? (
                                        <p className="text-muted text-center">No notifications</p>
                                    ) : (
                                        notifications.slice(0, 10).map((n) => (
                                            <div
                                                key={n.id}
                                                style={{
                                                    padding: "10px",
                                                    borderRadius: "var(--radius-sm)",
                                                    background: n.read ? "transparent" : "rgba(108, 92, 231, 0.08)",
                                                    marginBottom: "4px",
                                                }}
                                            >
                                                <div style={{ fontWeight: 600, fontSize: "0.85rem" }}>
                                                    {n.title}
                                                </div>
                                                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                                                    {n.message}
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            )}
                        </div>

                        <Link to="/profile" className="btn btn-sm btn-secondary">
                            <FiUser /> {user?.username || formatAddress(account)}
                        </Link>
                        <button className="btn btn-sm btn-secondary" onClick={disconnect}>
                            <FiLogOut />
                        </button>
                    </>
                ) : (
                    <button
                        className="btn btn-primary"
                        onClick={handleConnect}
                        disabled={connecting}
                    >
                        {connecting ? "Connecting..." : "Connect Wallet"}
                    </button>
                )}
            </div>
        </nav>
    );
}
