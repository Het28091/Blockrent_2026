/**
 * Listing Detail Page
 * 
 * Displays full details for a single marketplace listing including images,
 * price, seller info, and category. Handles the purchase/rental flow
 * with on-chain transaction submission and user-friendly error handling.
 */

import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ethers } from "ethers";
import { useAuth } from "../context/AuthContext";
import { useContracts } from "../context/ContractContext";
import { useToast } from "../context/ToastContext";
import api from "../services/api";

export default function ListingDetail() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { account, token, isAuthenticated } = useAuth();
    const { contracts } = useContracts();
    const { showToast } = useToast();
    const [listing, setListing] = useState(null);
    const [loading, setLoading] = useState(true);
    const [buying, setBuying] = useState(false);
    const [status, setStatus] = useState("");

    useEffect(() => {
        api.getListing(id).then((data) => {
            if (!data.error) setListing(data);
            setLoading(false);
        });
    }, [id]);

    const formatPrice = (weiStr) => {
        try {
            return parseFloat(ethers.utils.formatEther(weiStr || "0")).toFixed(4);
        } catch {
            return "0";
        }
    };

    const handleBuy = async () => {
        if (!isAuthenticated) return showToast("Connect your wallet first!", "error");
        if (!contracts?.marketplace) return showToast("Contracts not loaded", "error");

        try {
            setBuying(true);
            setStatus("Sending transaction...");

            const price = ethers.BigNumber.from(listing.price);
            const secDeposit = listing.listingType === "sale" ? ethers.BigNumber.from(0) : ethers.BigNumber.from(listing.deposit || "0");
            const totalValue = price.add(secDeposit);

            const tx = await contracts.marketplace.buyListing(listing.onChainId, {
                value: totalValue,
            });

            setStatus("Waiting for confirmation...");
            await tx.wait();

            setStatus(listing.listingType === "rental" ? " Rental initiated! Item is in escrow." : " Purchase complete! Funds are in escrow.");
            setTimeout(() => navigate("/dashboard"), 2000);
        } catch (error) {
            console.error(error);
            setStatus(` Error: ${error.reason || error.message}`);
        } finally {
            setBuying(false);
        }
    };

    const handleDeleteListing = async () => {
        if (!window.confirm("Are you sure you want to permanently delete this hidden listing?")) return;

        try {
            setLoading(true);
            const res = await api.deleteListing(token, listing.id);
            if (res.error) throw new Error(res.error);

            showToast("Listing deleted successfully.", "success");
            navigate("/dashboard");
        } catch (error) {
            showToast(error.message || "Failed to delete listing", "error");
            setLoading(false);
        }
    };

    if (loading) {
        return <div className="loading-page"><div className="spinner"></div></div>;
    }

    if (!listing) {
        return (
            <div className="empty-state">
                <div className="empty-icon"></div>
                <h3>Listing not found</h3>
            </div>
        );
    }

    const isOwner = account === listing.seller?.toLowerCase();

    return (
        <div style={{ maxWidth: "900px", margin: "0 auto" }}>
            <div className="grid-2" style={{ gap: "32px", alignItems: "start" }}>
                {/* Image */}
                <div>
                    <img
                        src={
                            listing.images?.[0]?.url ||
                            `https://ui-avatars.com/api/?name=${encodeURIComponent(listing.title)}&size=600&background=1a1a2e&color=6c5ce7&bold=true`
                        }
                        alt={listing.title}
                        style={{
                            width: "100%",
                            borderRadius: "var(--radius-lg)",
                            border: "1px solid var(--border-color)",
                        }}
                        onError={(e) => {
                            e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(listing.title)}&size=600&background=1a1a2e&color=6c5ce7&bold=true`;
                        }}
                    />

                    {/* Additional images */}
                    {listing.images?.length > 1 && (
                        <div className="flex gap-2 mt-4">
                            {listing.images.slice(1).map((img, i) => (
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

                {/* Details */}
                <div>
                    <div className="flex gap-2 items-center mb-4">
                        <span className={`badge badge-${listing.status}`}>{listing.status}</span>
                        <span className={`badge badge-${listing.listingType}`}>{listing.listingType}</span>
                    </div>

                    <h1 style={{ fontSize: "1.8rem", marginBottom: "8px" }}>{listing.title}</h1>
                    <p className="text-muted" style={{ marginBottom: "24px" }}>{listing.description}</p>

                    <div className="glass-card" style={{ marginBottom: "24px" }}>
                        <div className="text-muted text-sm">{listing.listingType === "rental" ? "Rent per Month" : "Price"}</div>
                        <div style={{ fontSize: "2rem", fontWeight: 800 }} className="listing-card-price">
                            {formatPrice(listing.price)} ETH
                        </div>
                    </div>

                    <div className="glass-card" style={{ marginBottom: "24px" }}>
                        <div className="flex justify-between mb-4">
                            <span className="text-muted">Seller</span>
                            <span style={{ fontFamily: "monospace", fontSize: "0.85rem" }}>
                                {listing.seller?.slice(0, 6)}...{listing.seller?.slice(-4)}
                            </span>
                        </div>
                        <div className="flex justify-between mb-4">
                            <span className="text-muted">Category</span>
                            <span>{listing.category}</span>
                        </div>
                        {listing.onChainId && (
                            <div className="flex justify-between">
                                <span className="text-muted">On-Chain ID</span>
                                <span>#{listing.onChainId}</span>
                            </div>
                        )}
                    </div>

                    {listing.status === "active" && !isOwner && (
                        <div className="glass-card">
                            <h3 style={{ marginBottom: "16px" }}>
                                {listing.listingType === "rental" ? "Rent with Escrow" : "Purchase with Escrow"}
                            </h3>

                            {listing.listingType === "rental" ? (
                                <div className="form-group">
                                    <div className="text-sm mt-2 p-3" style={{ background: "rgba(108, 92, 231, 0.1)", borderRadius: "var(--radius-sm)", border: "1px solid rgba(108, 92, 231, 0.2)" }}>
                                        <div className="flex justify-between mb-2">
                                            <span>First Month's Rent:</span>
                                            <strong>{formatPrice(listing.price)} ETH</strong>
                                        </div>
                                        <div className="flex justify-between mb-2">
                                            <span>Security Deposit:</span>
                                            <strong>{formatPrice(listing.deposit)} ETH</strong>
                                        </div>
                                        <div className="flex justify-between pt-2 mt-2" style={{ borderTop: "1px solid rgba(255,255,255,0.1)" }}>
                                            <span><strong>Total Initial Payment:</strong></span>
                                            <strong style={{ color: "var(--accent-primary)" }}>
                                                {((parseFloat(formatPrice(listing.price)) || 0) + (parseFloat(formatPrice(listing.deposit)) || 0)).toFixed(4)} ETH
                                            </strong>
                                        </div>
                                        <p className="text-muted mt-3" style={{ fontSize: "0.8rem", lineHeight: "1.4" }}>
                                            * The security deposit is held in the escrow contract and will be fully refunded to you once the item is safely returned to the owner.
                                        </p>
                                    </div>
                                </div>
                            ) : null}

                            {status && (
                                <div style={{ padding: "12px", background: "var(--bg-tertiary)", borderRadius: "var(--radius-sm)", marginBottom: "16px" }}>
                                    {status}
                                </div>
                            )}

                            <button
                                className="btn btn-primary btn-lg w-full"
                                onClick={handleBuy}
                                disabled={buying}
                            >
                                {buying
                                    ? "Processing..."
                                    : (listing.listingType === "rental"
                                        ? `Pay ${((parseFloat(formatPrice(listing.price)) || 0) + (parseFloat(formatPrice(listing.deposit)) || 0)).toFixed(4)} ETH to Rent`
                                        : `Buy for ${formatPrice(listing.price)} ETH`)
                                }
                            </button>
                        </div>
                    )}

                    {isOwner && listing.status === "active" && (
                        <div className="glass-card text-center">
                            <p className="text-muted">This is your active listing.</p>
                        </div>
                    )}

                    {isOwner && listing.status === "cancelled" && (
                        <div className="glass-card text-center" style={{ border: "1px solid var(--danger)", background: "rgba(255, 51, 102, 0.05)" }}>
                            <h3 style={{ color: "var(--danger)", marginBottom: "16px" }}>Listing Hidden</h3>
                            <p className="text-muted mb-4">This listing was cancelled or hidden by an Administrator. It is no longer visible on the marketplace.</p>
                            <button className="btn btn-danger w-full" onClick={handleDeleteListing}>
                                Permanently Delete Listing
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
