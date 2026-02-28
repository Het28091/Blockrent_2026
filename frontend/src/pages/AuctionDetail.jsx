/**
 * Auction Detail Page
 * 
 * Displays a single auction with live countdown timer, bid history,
 * hero image with fallback, and actions for placing bids, ending auctions,
 * and withdrawing outbid funds. Includes user-friendly error handling.
 */

import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { ethers } from "ethers";
import { useAuth } from "../context/AuthContext";
import { useContracts } from "../context/ContractContext";
import { useToast } from "../context/ToastContext";
import api from "../services/api";

export default function AuctionDetail() {
    const { id } = useParams();
    const { account, isAuthenticated } = useAuth();
    const { contracts } = useContracts();
    const { showToast } = useToast();
    const [auction, setAuction] = useState(null);
    const [bidAmount, setBidAmount] = useState("");
    const [loading, setLoading] = useState(true);
    const [bidding, setBidding] = useState(false);
    const [pendingReturn, setPendingReturn] = useState("0");
    const [status, setStatus] = useState("");
    const [timeLeft, setTimeLeft] = useState("");

    useEffect(() => {
        loadAuction();
    }, [id, contracts]);

    useEffect(() => {
        if (!auction?.endTime) return;
        const interval = setInterval(() => {
            const end = new Date(auction.endTime).getTime();
            const now = Date.now();
            const diff = end - now;

            if (diff <= 0) {
                setTimeLeft("Ended");
                clearInterval(interval);
                return;
            }

            const days = Math.floor(diff / 86400000);
            const hours = Math.floor((diff % 86400000) / 3600000);
            const mins = Math.floor((diff % 3600000) / 60000);
            const secs = Math.floor((diff % 60000) / 1000);
            setTimeLeft(`${days}d ${hours}h ${mins}m ${secs}s`);
        }, 1000);

        return () => clearInterval(interval);
    }, [auction]);

    async function loadAuction() {
        if (!contracts?.auction) return;
        try {
            let pending = ethers.BigNumber.from(0);
            if (account) {
                pending = await contracts.auction.pendingReturns(id, account);
            }
            setPendingReturn(ethers.utils.formatEther(pending));

            const [onChainAuction, dbAuctionInfo] = await Promise.all([
                contracts.auction.getAuction(id),
                api.getAuction(id).catch(() => ({}))
            ]);

            setAuction({
                id: onChainAuction.id.toNumber(),
                seller: onChainAuction.seller,
                title: onChainAuction.title,
                minPrice: ethers.utils.formatEther(onChainAuction.minPrice),
                highestBid: ethers.utils.formatEther(onChainAuction.highestBid),
                highestBidder: onChainAuction.highestBidder,
                endTime: new Date(onChainAuction.endTime.toNumber() * 1000).toISOString(),
                status: ["active", "ended", "cancelled"][onChainAuction.status],
                images: dbAuctionInfo?.images || [],
                description: dbAuctionInfo?.description || "",
            });
        } catch (err) {
            console.error(err);
        }
        setLoading(false);
    }

    const handleBid = async () => {
        try {
            setBidding(true);
            setStatus("Placing bid...");

            const tx = await contracts.auction.placeBid(id, {
                value: ethers.utils.parseEther(bidAmount),
            });
            await tx.wait();

            showToast("Bid placed successfully!", "success");
            setBidAmount("");
            setStatus("");
            loadAuction();
        } catch (error) {
            console.error(error);
            if (error?.code === "ACTION_REJECTED" || error?.message?.includes("user rejected transaction")) {
                showToast("Transaction was rejected by the user.", "error");
            } else {
                showToast(error.reason || error.message || "Failed to place bid.", "error");
            }
            setStatus("");
        } finally {
            setBidding(false);
        }
    };

    const handleEndAuction = async () => {
        try {
            setStatus("Ending auction...");
            const tx = await contracts.auction.endAuction(id);
            await tx.wait();
            showToast("Auction ended successfully!", "success");
            setStatus("");
            loadAuction();
        } catch (error) {
            console.error(error);
            if (error?.code === "ACTION_REJECTED" || error?.message?.includes("user rejected transaction")) {
                showToast("Transaction was rejected by the user.", "error");
            } else {
                showToast(error.reason || error.message || "Failed to end auction.", "error");
            }
            setStatus("");
        }
    };

    const handleWithdraw = async () => {
        if (parseFloat(pendingReturn) <= 0) {
            return showToast("Nothing to withdraw", "error");
        }
        try {
            setStatus("Withdrawing funds...");
            const tx = await contracts.auction.withdraw(id);
            await tx.wait();
            showToast("Funds withdrawn successfully!", "success");
            setStatus("");
            loadAuction();
        } catch (error) {
            console.error(error);
            if (error?.code === "ACTION_REJECTED" || error?.message?.includes("user rejected transaction")) {
                showToast("Transaction was rejected by the user.", "error");
            } else {
                showToast(error.reason || error.message || "Failed to withdraw funds.", "error");
            }
            setStatus("");
        }
    };

    if (loading) {
        return <div className="loading-page"><div className="spinner"></div></div>;
    }

    if (!auction) {
        return <div className="empty-state"><h3>Auction not found</h3></div>;
    }

    const isOwner = account === auction.seller?.toLowerCase();
    const isEnded = timeLeft === "Ended" || auction.status !== "active";

    return (
        <div style={{ maxWidth: "700px", margin: "0 auto" }}>
            <div className="page-header">
                <h1>{auction.title}</h1>
                <div className="flex gap-2 items-center mt-4">
                    <span className={`badge badge-${auction.status}`}>{auction.status}</span>
                    <span className="text-muted">Auction Details</span>
                </div>
            </div>

            {/* Hero Image Section */}
            <div style={{ marginBottom: "24px" }}>
                <img
                    src={
                        auction.images?.[0]?.url ||
                        `https://ui-avatars.com/api/?name=${encodeURIComponent(auction.title)}&size=800&background=1a1a2e&color=6c5ce7&bold=true`
                    }
                    alt={auction.title}
                    style={{
                        width: "100%",
                        height: "auto",
                        maxHeight: "400px",
                        objectFit: "cover",
                        borderRadius: "var(--radius-lg)",
                        border: "1px solid var(--border-color)",
                    }}
                    onError={(e) => {
                        e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(auction.title)}&size=800&background=1a1a2e&color=6c5ce7&bold=true`;
                    }}
                />

                {auction.images?.length > 1 && (
                    <div className="flex gap-2 mt-4">
                        {auction.images.slice(1).map((img, i) => (
                            <img
                                key={i}
                                src={img.url}
                                alt=""
                                style={{
                                    width: "80px",
                                    height: "80px",
                                    objectFit: "cover",
                                    borderRadius: "var(--radius-sm)",
                                    border: "1px solid var(--border-color)",
                                }}
                            />
                        ))}
                    </div>
                )}
            </div>


            {/* Description */}
            {auction.description && (
                <div className="glass-card" style={{ marginBottom: "24px" }}>
                    <p className="text-muted m-0">{auction.description}</p>
                </div>
            )}

            {/* Timer */}
            <div className="glass-card text-center" style={{ marginBottom: "24px" }}>
                <div className="text-muted text-sm">{isEnded ? "Auction Status" : "Time Remaining"}</div>
                <div style={{ fontSize: "2.5rem", fontWeight: 800, fontFamily: "monospace", color: isEnded ? "var(--danger)" : "var(--success)" }}>
                    {isEnded ? "ENDED" : (timeLeft || "Loading...")}
                </div>
                {isEnded && auction.highestBidder !== ethers.constants.AddressZero && (
                    <div style={{ marginTop: "16px", color: "var(--success)", fontWeight: "bold", fontSize: "1.2rem" }}>
                        Won by {auction.highestBidder?.slice(0, 8)}... for {auction.highestBid} ETH
                    </div>
                )}
                {isEnded && auction.highestBidder === ethers.constants.AddressZero && (
                    <div style={{ marginTop: "16px", color: "var(--danger)", fontWeight: "bold" }}>
                        Ended with no bids
                    </div>
                )}
            </div>

            {/* Bid Info */}
            <div className="grid-2" style={{ marginBottom: "24px" }}>
                <div className="glass-card text-center">
                    <div className="text-muted text-sm">Minimum Price</div>
                    <div className="listing-card-price" style={{ fontSize: "1.5rem" }}>
                        {auction.minPrice} ETH
                    </div>
                </div>
                <div className="glass-card text-center">
                    <div className="text-muted text-sm">Highest Bid</div>
                    <div className="listing-card-price" style={{ fontSize: "1.5rem" }}>
                        {auction.highestBid === "0.0" ? "No bids" : `${auction.highestBid} ETH`}
                    </div>
                    {auction.highestBidder !== ethers.constants.AddressZero && (
                        <div className="text-sm text-muted mt-4">
                            by {auction.highestBidder?.slice(0, 8)}...
                        </div>
                    )}
                </div>
            </div>

            {/* Actions */}
            <div className="glass-card">
                {status && (
                    <div style={{ padding: "12px", background: "var(--bg-tertiary)", borderRadius: "var(--radius-sm)", marginBottom: "16px" }}>
                        {status}
                    </div>
                )}

                {!isEnded && !isOwner && isAuthenticated && (
                    <div>
                        <div className="form-group">
                            <label>Your Bid (ETH)</label>
                            <input
                                className="form-input"
                                type="number"
                                step="0.01"
                                placeholder={`Min: ${auction.highestBid === "0.0" ? auction.minPrice : (parseFloat(auction.highestBid) + 0.01).toFixed(4)}`}
                                value={bidAmount}
                                onChange={(e) => setBidAmount(e.target.value)}
                                onWheel={(e) => e.target.blur()}
                            />
                        </div>
                        <button className="btn btn-primary btn-lg w-full" onClick={handleBid} disabled={bidding || !bidAmount}>
                            {bidding ? "Bidding..." : "🏷️ Place Bid"}
                        </button>
                    </div>
                )}

                {isEnded && auction.status === "active" && (
                    <button className="btn btn-success btn-lg w-full" onClick={handleEndAuction}>
                        End Auction & Settle
                    </button>
                )}

                {isAuthenticated && parseFloat(pendingReturn) > 0 && (
                    <button className="btn btn-secondary w-full mt-4" onClick={handleWithdraw}>
                        Withdraw Outbid Funds ({pendingReturn} ETH)
                    </button>
                )}
            </div>

            {/* Seller Info */}
            <div className="glass-card mt-4">
                <div className="flex justify-between">
                    <span className="text-muted">Seller</span>
                    <span style={{ fontFamily: "monospace", fontSize: "0.85rem" }}>
                        {auction.seller?.slice(0, 10)}...{auction.seller?.slice(-6)}
                    </span>
                </div>
            </div>
        </div>
    );
}
