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
    const [deposit, setDeposit] = useState("0");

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
            const secDeposit = ethers.utils.parseEther(deposit || "0");
            const totalValue = price.add(secDeposit);

            const tx = await contracts.marketplace.buyListing(listing.onChainId, {
                value: totalValue,
            });

            setStatus("Waiting for confirmation...");
            await tx.wait();

            setStatus("✅ Purchase complete! Funds are in escrow.");
            setTimeout(() => navigate("/dashboard"), 2000);
        } catch (error) {
            console.error(error);
            setStatus(`❌ Error: ${error.reason || error.message}`);
        } finally {
            setBuying(false);
        }
    };

    if (loading) {
        return <div className="loading-page"><div className="spinner"></div></div>;
    }

    if (!listing) {
        return (
            <div className="empty-state">
                <div className="empty-icon">❌</div>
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
                        <div className="text-muted text-sm">Price</div>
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
                            <h3 style={{ marginBottom: "16px" }}>Purchase with Escrow</h3>
                            <div className="form-group">
                                <label>Security Deposit (ETH) — optional</label>
                                <input
                                    className="form-input"
                                    type="number"
                                    step="0.01"
                                    placeholder="0"
                                    value={deposit}
                                    onChange={(e) => setDeposit(e.target.value)}
                                />
                                <p className="text-sm text-muted mt-4">
                                    Deposit is refunded after you confirm receipt.
                                </p>
                            </div>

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
                                {buying ? "Processing..." : `Buy for ${formatPrice(listing.price)} ETH`}
                            </button>
                        </div>
                    )}

                    {isOwner && listing.status === "active" && (
                        <div className="glass-card text-center">
                            <p className="text-muted">This is your listing</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
