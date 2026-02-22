import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ethers } from "ethers";
import { useAuth } from "../context/AuthContext";
import { useContracts } from "../context/ContractContext";
import { useToast } from "../context/ToastContext";
import api from "../services/api";

export default function Dashboard() {
    const { account, token, isAuthenticated } = useAuth();
    const { contracts } = useContracts();
    const { showToast } = useToast();
    const [tab, setTab] = useState("listings");
    const [listings, setListings] = useState([]);
    const [escrows, setEscrows] = useState([]);
    const [auctions, setAuctions] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!isAuthenticated) return;
        loadData();
    }, [isAuthenticated, account]);

    async function loadData() {
        setLoading(true);
        try {
            const [listData, auctionData] = await Promise.all([
                api.getListings(`seller=${account}`),
                api.getAuctions(`seller=${account}`),
            ]);
            setListings(Array.isArray(listData) ? listData : []);
            setAuctions(Array.isArray(auctionData) ? auctionData : []);

            // Load escrows from contract
            if (contracts?.escrow) {
                const count = await contracts.escrow.getEscrowCount();
                const escs = [];
                for (let i = 1; i <= count.toNumber(); i++) {
                    const esc = await contracts.escrow.getEscrow(i);
                    if (
                        esc.buyer.toLowerCase() === account ||
                        esc.seller.toLowerCase() === account
                    ) {
                        escs.push({
                            id: esc.id.toNumber(),
                            buyer: esc.buyer,
                            seller: esc.seller,
                            amount: ethers.utils.formatEther(esc.amount),
                            status: ["active", "released", "disputed", "resolved"][esc.status],
                            createdAt: new Date(esc.createdAt.toNumber() * 1000),
                        });
                    }
                }
                setEscrows(escs);
            }
        } catch (err) {
            console.error("Dashboard load error:", err);
        }
        setLoading(false);
    }

    const handleConfirmReceipt = async (escrowId) => {
        try {
            const tx = await contracts.escrow.confirmReceipt(escrowId);
            await tx.wait();
            showToast("Receipt confirmed! Funds released to seller.", "success");
            loadData();
        } catch (err) {
            showToast(`Error: ${err.reason || err.message}`, "error");
        }
    };

    const handleDispute = async (escrowId) => {
        const reason = prompt("Enter dispute reason:");
        if (!reason) return;
        try {
            const tx = await contracts.escrow.disputeEscrow(escrowId, reason);
            await tx.wait();
            showToast("Dispute filed.", "success");
            loadData();
        } catch (err) {
            showToast(`Error: ${err.reason || err.message}`, "error");
        }
    };

    if (!isAuthenticated) {
        return (
            <div className="empty-state">
                <div className="empty-icon">🔐</div>
                <h3>Connect your wallet to view your dashboard</h3>
            </div>
        );
    }

    return (
        <div>
            <div className="page-header">
                <h1>Dashboard</h1>
                <p>Manage your listings, escrows, and auctions</p>
            </div>

            {/* Stats */}
            <div className="grid-4 mb-4">
                <div className="stat-card">
                    <div className="stat-value">{listings.length}</div>
                    <div className="stat-label">Listings</div>
                </div>
                <div className="stat-card">
                    <div className="stat-value">{escrows.length}</div>
                    <div className="stat-label">Escrows</div>
                </div>
                <div className="stat-card">
                    <div className="stat-value">{auctions.length}</div>
                    <div className="stat-label">Auctions</div>
                </div>
                <div className="stat-card">
                    <div className="stat-value">
                        {escrows.filter((e) => e.status === "active").length}
                    </div>
                    <div className="stat-label">Active Escrows</div>
                </div>
            </div>

            {/* Tabs */}
            <div className="tabs">
                <button className={`tab ${tab === "listings" ? "active" : ""}`} onClick={() => setTab("listings")}>
                    My Listings
                </button>
                <button className={`tab ${tab === "escrows" ? "active" : ""}`} onClick={() => setTab("escrows")}>
                    Escrows
                </button>
                <button className={`tab ${tab === "auctions" ? "active" : ""}`} onClick={() => setTab("auctions")}>
                    Auctions
                </button>
            </div>

            {loading ? (
                <div className="loading-page"><div className="spinner"></div></div>
            ) : (
                <>
                    {/* Listings Tab */}
                    {tab === "listings" && (
                        listings.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-icon">📝</div>
                                <h3>No listings yet</h3>
                                <Link to="/create" className="btn btn-primary mt-4">Create your first listing</Link>
                            </div>
                        ) : (
                            <div className="grid-3">
                                {listings.map((l) => (
                                    <Link to={`/listing/${l.id}`} key={l.id} className="listing-card">
                                        <div className="listing-card-body">
                                            <div className="listing-card-title">{l.title}</div>
                                            <div className="listing-card-price">
                                                {parseFloat(ethers.utils.formatEther(l.price || "0")).toFixed(4)} ETH
                                            </div>
                                            <div className="listing-card-meta">
                                                <span className={`badge badge-${l.status}`}>{l.status}</span>
                                            </div>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        )
                    )}

                    {/* Escrows Tab */}
                    {tab === "escrows" && (
                        escrows.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-icon">🔒</div>
                                <h3>No escrows yet</h3>
                            </div>
                        ) : (
                            <div className="flex flex-col gap-4">
                                {escrows.map((esc) => (
                                    <div key={esc.id} className="glass-card">
                                        <div className="flex justify-between items-center">
                                            <div>
                                                <strong>Escrow #{esc.id}</strong>
                                                <span className={`badge badge-${esc.status}`} style={{ marginLeft: "12px" }}>
                                                    {esc.status}
                                                </span>
                                            </div>
                                            <div className="listing-card-price">{esc.amount} ETH</div>
                                        </div>
                                        <div className="flex justify-between mt-4 text-sm text-muted">
                                            <span>Buyer: {esc.buyer.slice(0, 8)}...</span>
                                            <span>Seller: {esc.seller.slice(0, 8)}...</span>
                                        </div>
                                        {esc.status === "active" && esc.buyer.toLowerCase() === account && (
                                            <div className="flex gap-2 mt-4">
                                                <button className="btn btn-success btn-sm" onClick={() => handleConfirmReceipt(esc.id)}>
                                                    ✅ Confirm Receipt
                                                </button>
                                                <button className="btn btn-danger btn-sm" onClick={() => handleDispute(esc.id)}>
                                                    ⚠️ Dispute
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )
                    )}

                    {/* Auctions Tab */}
                    {tab === "auctions" && (
                        auctions.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-icon">🔨</div>
                                <h3>No auctions yet</h3>
                                <Link to="/create-auction" className="btn btn-primary mt-4">Create Auction</Link>
                            </div>
                        ) : (
                            <div className="grid-3">
                                {auctions.map((a) => (
                                    <Link to={`/auction/${a.id}`} key={a.id} className="listing-card">
                                        <div className="listing-card-body">
                                            <div className="listing-card-title">{a.title}</div>
                                            <div className="flex justify-between items-center mt-4">
                                                <span className={`badge badge-${a.status}`}>{a.status}</span>
                                                <span className="text-sm text-muted">
                                                    Min: {parseFloat(ethers.utils.formatEther(a.minPrice || "0")).toFixed(4)} ETH
                                                </span>
                                            </div>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        )
                    )}
                </>
            )}
        </div>
    );
}
