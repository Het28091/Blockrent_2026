import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ethers } from "ethers";
import { FiTrendingUp, FiClock } from "react-icons/fi";
import api from "../services/api";

export default function Auctions() {
    const [auctions, setAuctions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [now, setNow] = useState(Date.now());

    // Update 'now' every second for real-time countdowns
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        loadAuctions();
    }, []);

    async function loadAuctions() {
        setLoading(true);
        try {
            // Fetch only active auctions
            const data = await api.getAuctions("status=active");
            setAuctions(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error(err);
        }
        setLoading(false);
    }

    const formatPrice = (weiStr) => {
        try {
            return parseFloat(ethers.utils.formatEther(weiStr || "0")).toFixed(4);
        } catch {
            return "0";
        }
    };

    // Auto-hide logic: Filter out auctions where endTime <= current time
    // Even if it hasn't been technically 'ended' on-chain yet, we hide it from the active grid.
    const liveAuctions = auctions.filter((a) => {
        const endTimeMs = new Date(a.endTime).getTime();
        return endTimeMs > now;
    });

    const getRemainingTime = (endTimeIso) => {
        const diff = new Date(endTimeIso).getTime() - now;
        if (diff <= 0) return "Ended";

        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
        const mins = Math.floor((diff / 1000 / 60) % 60);

        if (days > 0) return `${days}d ${hours}h left`;
        if (hours > 0) return `${hours}h ${mins}m left`;
        return `${mins}m left`;
    };

    return (
        <div>
            <div className="page-header flex items-center justify-between">
                <div>
                    <h1>Live Auctions</h1>
                    <p>Bid on high-value digital and physical assets</p>
                </div>
                <Link to="/create-auction" className="btn btn-primary">
                    <FiTrendingUp /> Create Auction
                </Link>
            </div>

            {loading ? (
                <div className="loading-page"><div className="spinner"></div></div>
            ) : liveAuctions.length === 0 ? (
                <div className="empty-state">
                    <div className="empty-icon">⚖️</div>
                    <h3>No Active Auctions</h3>
                    <p>All auctions have ended or none have been created yet.</p>
                    <Link to="/create-auction" className="btn btn-primary mt-4">Start an Auction</Link>
                </div>
            ) : (
                <div className="grid-3">
                    {liveAuctions.map((auction) => {
                        const currentBid = auction.highestBid && auction.highestBid !== "0"
                            ? auction.highestBid
                            : auction.minPrice;

                        return (
                            <Link
                                to={`/auction/${auction.onChainId}`}
                                key={auction.id}
                                className="listing-card"
                            >
                                <img
                                    className="listing-card-image"
                                    src={
                                        auction.images?.[0]?.url ||
                                        `https://ui-avatars.com/api/?name=${encodeURIComponent(auction.title)}&size=400&background=1a1a2e&color=6c5ce7&bold=true`
                                    }
                                    alt={auction.title}
                                    onError={(e) => {
                                        e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(auction.title)}&size=400&background=1a1a2e&color=6c5ce7&bold=true`;
                                    }}
                                />
                                <div className="listing-card-body">
                                    <div className="listing-card-title">{auction.title}</div>

                                    <div className="flex items-center justify-between mt-4">
                                        <div>
                                            <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>Current Bid</div>
                                            <div className="listing-card-price" style={{ fontSize: "1.2rem", color: "var(--accent-secondary)" }}>
                                                {formatPrice(currentBid)} ETH
                                            </div>
                                        </div>
                                        <div style={{ textAlign: "right" }}>
                                            <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>Time Left</div>
                                            <div style={{ fontSize: "0.95rem", fontWeight: "600", display: "flex", alignItems: "center", gap: "4px", color: "var(--warning)" }}>
                                                <FiClock /> {getRemainingTime(auction.endTime)}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="mt-4 pt-4" style={{ borderTop: "1px solid var(--border-color)", fontSize: "0.85rem", color: "var(--text-muted)" }}>
                                        {auction.highestBidder && auction.highestBidder !== ethers.constants.AddressZero
                                            ? `${auction.bidsCount || 1} bid(s) placed`
                                            : "No bids yet"}
                                    </div>
                                </div>
                            </Link>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
