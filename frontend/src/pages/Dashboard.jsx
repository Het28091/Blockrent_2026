/**
 * User Dashboard
 * 
 * Central hub for authenticated users to manage their listings, escrows, and auctions.
 * Provides tabbed navigation with actions for confirming delivery, initiating returns,
 * raising disputes, and viewing item images in modals.
 */

import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ethers } from "ethers";
import { useAuth } from "../context/AuthContext";
import { useContracts } from "../context/ContractContext";
import { useToast } from "../context/ToastContext";
import api from "../services/api";

export default function Dashboard() {
    const { account, token, isAuthenticated, user } = useAuth();
    const { contracts } = useContracts();
    const { showToast } = useToast();
    const [tab, setTab] = useState("listings");
    const [listings, setListings] = useState([]);
    const [escrows, setEscrows] = useState([]);
    const [auctions, setAuctions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [disputeModal, setDisputeModal] = useState(null); // null or { escrowId }
    const [disputeReason, setDisputeReason] = useState("");
    const [returnModal, setReturnModal] = useState(null); // null or escrow object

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
                        // Fetch listing details to know if it's a rental or sale
                        const listingData = await api.getListing(esc.listingId.toNumber()).catch(() => ({}));

                        escs.push({
                            id: esc.id.toNumber(),
                            buyer: esc.buyer,
                            seller: esc.seller,
                            amount: ethers.utils.formatEther(esc.amount),
                            securityDeposit: ethers.utils.formatEther(esc.securityDeposit || 0),
                            status: ["active", "rental_ongoing", "return_pending", "released", "disputed", "resolved"][esc.status],
                            createdAt: new Date(esc.createdAt.toNumber() * 1000),
                            listingType: esc.isRental ? "rental" : "sale",
                            title: listingData.title || `Item`,
                            image: listingData.images?.[0]?.url || `https://ui-avatars.com/api/?name=${encodeURIComponent(listingData.title || "Item")}&size=200&background=1a1a2e&color=6c5ce7&bold=true`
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

    const handleOpenReturnModal = (esc) => {
        if (esc.listingType === "rental") {
            const now = new Date();
            const msElapsed = now.getTime() - esc.createdAt.getTime();
            const daysElapsed = Math.floor(msElapsed / (1000 * 60 * 60 * 24));

            // Rent calculation (Phase 3 accrued rent)
            const monthsPassed = Math.floor(daysElapsed / 30);
            const firstMonthRent = parseFloat(esc.amount || 0);

            // Only owed if strictly > 0 months have passed since Initial Receipt
            const additionalRent = monthsPassed > 0 ? monthsPassed * firstMonthRent : 0;
            const deposit = parseFloat(esc.securityDeposit || 0);

            // Math is purely for display (buyer already paid accrued rent via returnRental)
            // Seller confirms return and receives accrued rent. Buyer gets 100% deposit back.

            // Only open modal if it's the seller confirming the return (to see calculations)
            if (account === esc.seller.toLowerCase() && esc.status === "return_pending") {
                // esc.amount now holds the additionalRent paid by the buyer in Phase 3
                setReturnModal({ ...esc, monthsPassed, additionalRentPaid: parseFloat(esc.amount || 0) });
            } else if (account === esc.buyer.toLowerCase() && esc.status === "rental_ongoing") {
                // Buyer initiating the return. If there's an additional rent, prompt them!
                handleReturnRental(esc.id, additionalRent);
            }
        } else {
            // Sales confirm immediately
            handleConfirmReceipt(esc.id);
        }
    };

    const handleConfirmInitialReceipt = async (escrowId) => {
        try {
            const tx = await contracts.escrow.confirmInitialReceipt(escrowId);
            await tx.wait();
            showToast("Initial receipt confirmed. 1st month rent released to seller!", "success");
            loadData();
        } catch (err) {
            showToast(`Error: ${err.reason || err.message}`, "error");
        }
    };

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

    const handleReturnRental = async (escrowId, additionalRent) => {
        let msg = "Are you sure you want to return this rental item?";
        if (additionalRent > 0) {
            msg += `\n\nYou owe an additional ${additionalRent.toFixed(4)} ETH for accrued rent time. This will be deducted from your wallet now.`;
        }
        if (!window.confirm(msg)) return;

        try {
            const tx = await contracts.escrow.returnRental(escrowId, {
                value: ethers.utils.parseEther(additionalRent.toString())
            });
            await tx.wait();
            showToast("Return initiated. Waiting for seller confirmation.", "success");
            loadData();
        } catch (err) {
            showToast(`Error: ${err.reason || err.message}`, "error");
        }
    };

    const handleConfirmReturn = async () => {
        if (!returnModal) return;
        try {
            const tx = await contracts.escrow.confirmReturn(returnModal.id);
            await tx.wait();
            showToast("Return confirmed! Funds released and escrow closed.", "success");
            setReturnModal(null);
            loadData();
        } catch (err) {
            showToast(`Error: ${err.reason || err.message}`, "error");
        }
    };

    const openDisputeModal = (esc) => {
        setDisputeReason("");
        setDisputeModal(esc);
    };

    const handleDisputeSubmit = async () => {
        if (!disputeReason.trim()) {
            return showToast("Please enter a dispute reason.", "error");
        }
        try {
            const tx = await contracts.escrow.disputeEscrow(disputeModal.id, disputeReason);
            await tx.wait();
            showToast("Dispute filed successfully.", "success");
            setDisputeModal(null);
            loadData();
        } catch (err) {
            showToast(`Error: ${err.reason || err.message}`, "error");
        }
    };

    if (!isAuthenticated) {
        return (
            <div className="empty-state">
                <div className="empty-icon"></div>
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
                                <div className="empty-icon"></div>
                                <h3>No listings yet</h3>
                                <Link to="/create" className="btn btn-primary mt-4">Create your first listing</Link>
                            </div>
                        ) : (
                            <div className="grid-3">
                                {listings.map((l) => (
                                    <Link to={`/listing/${l.id}`} key={l.id} className="listing-card">
                                        <img
                                            className="listing-card-image"
                                            src={
                                                l.images?.[0]?.url ||
                                                `https://ui-avatars.com/api/?name=${encodeURIComponent(l.title)}&size=400&background=1a1a2e&color=6c5ce7&bold=true`
                                            }
                                            alt={l.title}
                                            onError={(e) => {
                                                e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(l.title)}&size=400&background=1a1a2e&color=6c5ce7&bold=true`;
                                            }}
                                        />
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
                                <div className="empty-icon"></div>
                                <h3>No escrows yet</h3>
                            </div>
                        ) : (
                            <div className="flex flex-col gap-4">
                                {escrows.map((esc) => (
                                    <div key={esc.id} className="glass-card">
                                        <div className="flex justify-between items-center">
                                            <div>
                                                <strong>{esc.title} (Escrow #{esc.id})</strong>
                                                <span className={`badge badge-${esc.status}`} style={{ marginLeft: "12px" }}>
                                                    {esc.status}
                                                </span>
                                                {esc.listingType === "rental" && (
                                                    <span className={`badge badge-rental`} style={{ marginLeft: "6px" }}>
                                                        Rental
                                                    </span>
                                                )}
                                            </div>
                                            <div className="listing-card-price">{esc.amount} ETH</div>
                                        </div>
                                        <div className="flex justify-between mt-4 text-sm text-muted">
                                            <span>Buyer: {esc.buyer.slice(0, 8)}...</span>
                                            <span>Seller: {esc.seller.slice(0, 8)}...</span>
                                        </div>
                                        {/* Buyer Actions for ACTIVE status */}
                                        {esc.status === "active" && esc.buyer.toLowerCase() === account && (
                                            <div className="flex gap-2 mt-4">
                                                {esc.listingType === "rental" ? (
                                                    <button className="btn btn-success btn-sm" onClick={() => handleConfirmInitialReceipt(esc.id)}>
                                                        Confirm Initial Receipt
                                                    </button>
                                                ) : (
                                                    <button className="btn btn-success btn-sm" onClick={() => handleOpenReturnModal(esc)}>
                                                        Confirm Receipt (Sale)
                                                    </button>
                                                )}

                                                <button className="btn btn-danger btn-sm" onClick={() => openDisputeModal(esc)}>
                                                    Dispute
                                                </button>
                                            </div>
                                        )}

                                        {/* Rent Ongoing status (Buyer) */}
                                        {esc.status === "rental_ongoing" && esc.buyer.toLowerCase() === account && (
                                            <div className="flex gap-2 mt-4">
                                                <button className="btn btn-success btn-sm" onClick={() => handleOpenReturnModal(esc)}>
                                                    Return Item (Stop Rent)
                                                </button>
                                                <button className="btn btn-danger btn-sm" onClick={() => openDisputeModal(esc)}>
                                                    Dispute
                                                </button>
                                            </div>
                                        )}

                                        {/* Rent Ongoing status (Seller) */}
                                        {esc.status === "rental_ongoing" && esc.seller.toLowerCase() === account && (
                                            <div className="flex gap-2 mt-4">
                                                <div className="text-sm text-muted">Buyer holds item. Waiting for return...</div>
                                                <button className="btn btn-danger btn-sm" onClick={() => openDisputeModal(esc)}>
                                                    Dispute Condition
                                                </button>
                                            </div>
                                        )}

                                        {/* Seller Actions for RETURN_PENDING status */}
                                        {esc.status === "return_pending" && esc.seller.toLowerCase() === account && (
                                            <div className="flex gap-2 mt-4">
                                                <button className="btn btn-success btn-sm" onClick={() => handleOpenReturnModal(esc)}>
                                                    Confirm Return & Settle Escrow
                                                </button>
                                                <button className="btn btn-danger btn-sm" onClick={() => openDisputeModal(esc)}>
                                                    Dispute Return
                                                </button>
                                            </div>
                                        )}

                                        {/* Buyer Actions for RETURN_PENDING status */}
                                        {esc.status === "return_pending" && esc.buyer.toLowerCase() === account && (
                                            <div className="flex gap-2 mt-4">
                                                <div className="text-sm text-muted">Waiting for seller to confirm return...</div>
                                                <button className="btn btn-danger btn-sm" onClick={() => openDisputeModal(esc.id)}>
                                                    Dispute Return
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
                                <div className="empty-icon"></div>
                                <h3>No auctions yet</h3>
                                <Link to="/create-auction" className="btn btn-primary mt-4">Create Auction</Link>
                            </div>
                        ) : (
                            <div className="grid-3">
                                {auctions.map((a) => (
                                    <Link to={`/auction/${a.onChainId}`} key={a.id} className="listing-card">
                                        <img
                                            className="listing-card-image"
                                            src={
                                                a.images?.[0]?.url ||
                                                `https://ui-avatars.com/api/?name=${encodeURIComponent(a.title)}&size=400&background=1a1a2e&color=6c5ce7&bold=true`
                                            }
                                            alt={a.title}
                                            onError={(e) => {
                                                e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(a.title)}&size=400&background=1a1a2e&color=6c5ce7&bold=true`;
                                            }}
                                        />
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

            {/* Glassmorphism Rent Return Modal */}
            {returnModal && (
                <div className="modal-overlay" style={{ zIndex: 10000 }}>
                    <div className="modal-content glass-card" style={{ maxWidth: "500px", width: "90%", padding: "32px", borderRadius: "var(--radius-lg)" }}>
                        <div className="flex gap-4 items-center mb-4">
                            <img src={returnModal.image} alt={returnModal.title} style={{ width: "60px", height: "60px", borderRadius: "var(--radius-sm)", objectFit: "cover", border: "1px solid var(--border-color)" }} />
                            <div>
                                <h2 style={{ margin: 0, color: "var(--accent-primary)", fontSize: "1.4rem" }}>Confirm Item Return</h2>
                                <h3 style={{ margin: 0, fontSize: "1rem", color: "var(--text-primary)" }}>{returnModal.title}</h3>
                            </div>
                        </div>
                        <p className="text-muted" style={{ marginBottom: "24px" }}>
                            You are about to confirm the safe return of this item. This will release the security deposit back to the buyer, and transfer the accrued extra rent to you.
                        </p>

                        <div className="text-sm p-4 mb-4" style={{ background: "rgba(108, 92, 231, 0.1)", borderRadius: "var(--radius-sm)", border: "1px solid rgba(108, 92, 231, 0.2)" }}>
                            <div className="flex justify-between mb-2">
                                <span>Time Hosted by Buyer:</span>
                                <strong>{returnModal.monthsPassed} Month(s)</strong>
                            </div>
                            <div className="flex justify-between mb-2 mt-2 pt-2" style={{ borderTop: "1px solid rgba(255,255,255,0.1)" }}>
                                <span><strong>Your Escrow Payout (Accrued Rent):</strong></span>
                                <strong style={{ color: "var(--success)" }}>+ {returnModal.additionalRentPaid.toFixed(4)} ETH</strong>
                            </div>
                            <div className="flex justify-between mb-2 mt-2 pt-2" style={{ borderTop: "1px solid rgba(255,255,255,0.1)" }}>
                                <span><strong>Buyer's Deposit Refund:</strong></span>
                                <strong style={{ color: "var(--accent-primary)" }}>{parseFloat(returnModal.securityDeposit || "0").toFixed(4)} ETH</strong>
                            </div>
                        </div>

                        <div className="form-group">
                            <p style={{ color: "var(--warning)", fontSize: "0.9rem", marginBottom: "10px" }}>
                                Only click confirm if the item has been returned to your physical possession in acceptable condition. If there is damage, click Cancel and open a Dispute.
                            </p>
                        </div>

                        <div className="flex justify-end gap-2 mt-4">
                            <button className="btn btn-secondary" onClick={() => setReturnModal(null)}>Cancel</button>
                            <button className="btn btn-success" onClick={handleConfirmReturn}>Confirm Return</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Glassmorphism Dispute Modal */}
            {disputeModal && (
                <div className="modal-overlay" style={{ zIndex: 10000 }}>
                    <div className="modal-content glass-card" style={{ maxWidth: "500px", width: "90%", padding: "32px", borderRadius: "var(--radius-lg)" }}>
                        <div className="flex gap-4 items-center mb-4">
                            <img src={disputeModal.image} alt={disputeModal.title} style={{ width: "60px", height: "60px", borderRadius: "var(--radius-sm)", objectFit: "cover", border: "1px solid var(--danger)" }} />
                            <div>
                                <h2 style={{ margin: 0, color: "var(--danger)", fontSize: "1.4rem" }}>Raise a Dispute</h2>
                                <h3 style={{ margin: 0, fontSize: "1rem", color: "var(--text-primary)" }}>{disputeModal.title}</h3>
                            </div>
                        </div>
                        <p className="text-muted" style={{ marginBottom: "24px" }}>
                            Please provide a detailed reason for disputing this transaction. This will be reviewed by an Administrator.
                        </p>
                        <div className="form-group">
                            <label>Dispute Reason</label>
                            <textarea
                                className="form-input"
                                placeholder="e.g. The item arrived broken..."
                                value={disputeReason}
                                onChange={(e) => setDisputeReason(e.target.value)}
                                rows="4"
                            />
                        </div>
                        <div className="flex justify-end gap-2 mt-4">
                            <button className="btn btn-secondary" onClick={() => setDisputeModal(null)}>Cancel</button>
                            <button className="btn btn-danger" onClick={handleDisputeSubmit}>Submit Dispute</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
