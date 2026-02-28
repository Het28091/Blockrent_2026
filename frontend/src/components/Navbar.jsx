import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { FiHome, FiGrid, FiPlus, FiUser, FiShield, FiLogOut, FiBell, FiTrendingUp } from "react-icons/fi";
import { useState, useEffect, useRef } from "react";
import api from "../services/api";

export default function Navbar() {
    const { account, user, token, isAuthenticated, isAdmin, connectWallet, signIn, disconnect } = useAuth();
    const { showToast } = useToast();
    const location = useLocation();
    const navigate = useNavigate();
    const [notifications, setNotifications] = useState([]);
    const [showNotifs, setShowNotifs] = useState(false);
    const [connecting, setConnecting] = useState(false);
    const notifRef = useRef(null);

    // Close notifications when clicking outside
    useEffect(() => {
        function handleClickOutside(event) {
            if (notifRef.current && !notifRef.current.contains(event.target)) {
                setShowNotifs(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, []);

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
                        {user?.status === "warned" && (
                            <div style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                                padding: "4px 16px",
                                background: "rgba(255, 51, 102, 0.15)",
                                border: "1px solid var(--danger)",
                                borderRadius: "var(--radius-xl)",
                                color: "var(--danger)",
                                fontSize: "0.85rem",
                                fontWeight: "600",
                                backdropFilter: "blur(10px)",
                                marginRight: "8px",
                                whiteSpace: "nowrap"
                            }}>
                                Warned
                            </div>
                        )}
                        <div style={{ position: "relative" }} ref={notifRef}>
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
                                    className="glass-card"
                                    style={{
                                        position: "absolute",
                                        top: "40px",
                                        right: "-10px",
                                        width: "360px",
                                        maxHeight: "450px",
                                        overflowY: "auto",
                                        padding: "20px",
                                        marginTop: "8px",
                                        zIndex: 200,
                                        boxShadow: "0 15px 35px rgba(0,0,0,0.5)",
                                        border: "1px solid rgba(255,255,255,0.1)",
                                    }}
                                >
                                    <div className="flex items-center justify-between mb-4">
                                        <h3 style={{ margin: 0, fontSize: "1.1rem" }}>Notifications</h3>
                                        <button
                                            className="btn btn-sm btn-secondary"
                                            style={{ fontSize: "0.75rem", padding: "4px 8px" }}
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
                                                    padding: "16px",
                                                    borderRadius: "var(--radius-md)",
                                                    background: n.read ? "rgba(255, 255, 255, 0.03)" : "rgba(108, 92, 231, 0.15)",
                                                    border: n.read ? "1px solid rgba(255, 255, 255, 0.05)" : "1px solid rgba(108, 92, 231, 0.4)",
                                                    marginBottom: "10px",
                                                    transition: "all 0.3s ease",
                                                    backdropFilter: "blur(10px)",
                                                    boxShadow: n.read ? "none" : "0 4px 15px rgba(108, 92, 231, 0.2)",
                                                }}
                                                onMouseEnter={(e) => {
                                                    e.currentTarget.style.transform = "translateY(-2px)";
                                                    e.currentTarget.style.background = n.read ? "rgba(255, 255, 255, 0.08)" : "rgba(108, 92, 231, 0.25)";
                                                }}
                                                onMouseLeave={(e) => {
                                                    e.currentTarget.style.transform = "translateY(0)";
                                                    e.currentTarget.style.background = n.read ? "rgba(255, 255, 255, 0.03)" : "rgba(108, 92, 231, 0.15)";
                                                }}
                                            >
                                                <div style={{ fontWeight: 700, fontSize: "0.9rem", color: n.read ? "var(--text-primary)" : "var(--accent-primary)", marginBottom: "4px" }}>
                                                    {n.title}
                                                </div>
                                                <div style={{ fontSize: "0.85rem", color: n.read ? "var(--text-muted)" : "rgba(255,255,255,0.9)", lineHeight: "1.4" }}>
                                                    {n.message}
                                                </div>
                                                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginTop: "8px", textAlign: "right" }}>
                                                    {new Date(n.createdAt).toLocaleDateString()}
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
