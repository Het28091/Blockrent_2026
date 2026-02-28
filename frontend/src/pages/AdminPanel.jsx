/**
 * Admin Panel
 * 
 * Protected admin-only dashboard for platform management.
 * Includes tabs for: Overview stats, User management (warn/unwarn),
 * Dispute resolution, Listing approvals, Support tickets,
 * Transaction logs, and Profile update requests.
 */

import { useState, useEffect } from "react";
import { ethers } from "ethers";
import { useAuth } from "../context/AuthContext";
import { useContracts } from "../context/ContractContext";
import { useToast } from "../context/ToastContext";
import { parseBlockchainError } from "../utils/errorParser";
import api from "../services/api";

export default function AdminPanel() {
    const { token, isAdmin } = useAuth();
    const { showToast } = useToast();
    const { contracts } = useContracts();
    const [tab, setTab] = useState("overview");
    const [stats, setStats] = useState(null);
    const [disputes, setDisputes] = useState([]);
    const [listings, setListings] = useState([]);
    const [users, setUsers] = useState([]);
    const [tickets, setTickets] = useState([]);
    const [logs, setLogs] = useState([]);
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);

    // Custom In-App Modal & Toast State
    const [confirmModal, setConfirmModal] = useState(null);
    const [promptModal, setPromptModal] = useState(null);

    useEffect(() => {
        if (!isAdmin) return;
        loadData();
    }, [isAdmin]);

    async function loadData() {
        setLoading(true);
        try {
            const [statData, disputeData, listingData, userData, ticketData, logData, requestData] = await Promise.all([
                api.getStats(token),
                api.getDisputes(token),
                api.getAdminListings(token),
                api.getUsers(token),
                api.getTickets(token),
                api.getLogs(token),
                api.getProfileRequests(token),
            ]);
            setStats(statData);
            setDisputes(Array.isArray(disputeData) ? disputeData : []);
            setListings(Array.isArray(listingData) ? listingData : []);
            setUsers(Array.isArray(userData) ? userData : []);
            setTickets(Array.isArray(ticketData) ? ticketData : []);
            setLogs(Array.isArray(logData) ? logData : []);
            setRequests(Array.isArray(requestData) ? requestData : []);
        } catch (err) {
            console.error(err);
        }
        setLoading(false);
    }

    const handleResolve = async (escrowId, buyerPercent) => {
        try {
            if (contracts?.escrow) {
                const tx = await contracts.escrow.resolveDispute(escrowId, buyerPercent);
                await tx.wait();
            }
            await api.resolveDispute(token, escrowId, {
                buyerPercent,
                resolution: `Resolved: ${buyerPercent}% to buyer`,
            });
            showToast("Dispute resolved successfully!", "success");
            loadData();
        } catch (error) {
            showToast(parseBlockchainError(error, "Failed to resolve dispute."), "error");
        }
    };

    const handleModerateListing = async (listingId, action) => {
        try {
            await api.moderateListing(token, listingId, action);
            showToast(`Listing ${action}d successfully.`, "success");
            loadData();
        } catch (error) {
            showToast("Failed to moderate listing.", "error");
        }
    };

    const handleUserStatus = async (walletAddress, status) => {
        setConfirmModal({
            title: "Confirm Status Change",
            message: `Are you sure you want to change user status to ${status}?`,
            onConfirm: async () => {
                setConfirmModal(null);
                try {
                    await api.updateUserStatus(token, walletAddress, status);
                    showToast(`User status updated to ${status}.`, "success");
                    loadData();
                } catch (error) {
                    showToast("Failed to update user status.", "error");
                }
            }
        });
    };

    const handleResolveRequest = async (id, action) => {
        setPromptModal({
            title: action === "approve" ? "Approve Profile Update" : "Reject Profile Update",
            message: "Optional response string/notes to user:",
            placeholder: "Internal Note / Rejection Reason...",
            onConfirm: async (adminNotes) => {
                setPromptModal(null);
                try {
                    await api.resolveProfileRequest(token, id, { action, adminNotes });
                    showToast(`Profile update ${action}d successfully.`, "success");
                    loadData();
                } catch (err) {
                    showToast(`Failed to ${action} profile request.`, "error");
                }
            }
        });
    };

    const handleUserDelete = async (walletAddress) => {
        setConfirmModal({
            title: "DELETE USER INITIATED",
            message: "CRITICAL WARNING: Are you sure you want to PERMANENTLY delete this user? This action cannot be undone.",
            isDanger: true,
            onConfirm: async () => {
                setConfirmModal(null);
                try {
                    const res = await api.deleteUser(token, walletAddress);
                    if (res.error) {
                        showToast(`Error: ${res.error}`, "error");
                    } else {
                        showToast("User deleted successfully.", "success");
                        loadData();
                    }
                } catch (error) {
                    showToast("Failed to delete user.", "error");
                }
            }
        });
    };

    const handleCreateTicket = async (escrowId) => {
        setPromptModal({
            title: "External Tracking",
            message: "Enter external support ticket link (e.g. Jira):",
            placeholder: "https://...",
            onConfirm: async (url) => {
                setPromptModal(null);
                if (!url) return;
                try {
                    await api.createTicket(token, { escrowId, externalUrl: url, adminNotes: "Investigating dispute" });
                    showToast("External ticket linked successfully.", "success");
                    loadData();
                } catch (error) {
                    showToast("Failed to create ticket link.", "error");
                }
            }
        });
    };

    const handleUpdateTicket = async (ticketId, status) => {
        try {
            await api.updateTicket(token, ticketId, { status });
            showToast(`Ticket marked as ${status}.`, "success");
            loadData();
        } catch (error) {
            showToast("Failed to update ticket.", "error");
        }
    };

    const handleClearLogs = async () => {
        setConfirmModal({
            title: "CLEAR ALL LOGS",
            message: "CRITICAL WARNING: Are you sure you want to permanently delete ALL transaction logs? This action cannot be undone.",
            isDanger: true,
            onConfirm: async () => {
                setConfirmModal(null);
                try {
                    await api.clearLogs(token);
                    showToast("All transaction logs have been cleared.", "success");
                    loadData();
                } catch (error) {
                    showToast("Failed to clear transaction logs.", "error");
                }
            }
        });
    };

    if (!isAdmin) {
        return (
            <div className="empty-state">
                <div className="empty-icon"></div>
                <h3>Admin access required</h3>
            </div>
        );
    }

    return (
        <div>
            {/* Custom Confirmation Modal */}
            {confirmModal && (
                <div className="modal-overlay">
                    <div className="modal-content glass-card" style={{ maxWidth: "400px", width: "100%", padding: "24px" }}>
                        <h3 style={{ margin: "0 0 16px", color: confirmModal.isDanger ? "var(--danger)" : "var(--text-primary)" }}>{confirmModal.title}</h3>
                        <p style={{ color: "var(--text-muted)", marginBottom: "24px" }}>{confirmModal.message}</p>
                        <div className="flex gap-2 justify-between">
                            <button className="btn btn-secondary w-full" onClick={() => setConfirmModal(null)}>Cancel</button>
                            <button className={`btn ${confirmModal.isDanger ? 'btn-danger' : 'btn-primary'} w-full`} onClick={confirmModal.onConfirm}>Confirm</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Custom Prompt Modal */}
            {promptModal && (
                <div className="modal-overlay">
                    <div className="modal-content glass-card" style={{ maxWidth: "400px", width: "100%", padding: "24px" }}>
                        <h3 style={{ margin: "0 0 16px" }}>{promptModal.title}</h3>
                        <p style={{ color: "var(--text-muted)", marginBottom: "16px" }}>{promptModal.message}</p>
                        <input
                            type="text"
                            className="form-input mb-4"
                            placeholder={promptModal.placeholder}
                            id="customPromptInput"
                            autoFocus
                        />
                        <div className="flex gap-2 justify-between">
                            <button className="btn btn-secondary w-full" onClick={() => setPromptModal(null)}>Cancel</button>
                            <button className="btn btn-primary w-full" onClick={() => promptModal.onConfirm(document.getElementById('customPromptInput').value)}>Submit</button>
                        </div>
                    </div>
                </div>
            )}

            <div className="page-header">
                <h1>Admin Panel</h1>
                <p>Platform management and dispute resolution</p>
            </div>

            {/* Stats */}
            {stats && (
                <div className="grid-4 mb-4">
                    <div className="stat-card">
                        <div className="stat-value">{stats.totalListings}</div>
                        <div className="stat-label">Total Listings</div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-value">{stats.activeListings}</div>
                        <div className="stat-label">Active Listings</div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-value">{stats.totalEscrows}</div>
                        <div className="stat-label">Total Escrows</div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-value" style={{ color: stats.disputedEscrows > 0 ? "var(--danger)" : undefined }}>
                            {stats.disputedEscrows}
                        </div>
                        <div className="stat-label">Active Disputes</div>
                    </div>
                </div>
            )}

            {/* Tabs */}
            <div className="tabs mb-4" style={{ display: 'flex', gap: '8px', overflowX: 'auto' }}>
                <button className={`tab ${tab === "overview" ? "active" : ""}`} onClick={() => setTab("overview")}>Overview</button>
                <button className={`tab ${tab === "listings" ? "active" : ""}`} onClick={() => setTab("listings")}>Listings ({listings.length})</button>
                <button className={`tab ${tab === "users" ? "active" : ""}`} onClick={() => setTab("users")}>Users ({users.length})</button>
                <button className={`tab ${tab === "disputes" ? "active" : ""}`} onClick={() => setTab("disputes")}>Escrow Disputes ({disputes.length})</button>
                <button className={`tab ${tab === "approvals" ? "active" : ""}`} onClick={() => setTab("approvals")}>Approvals ({requests.length})</button>
                <button className={`tab ${tab === "tickets" ? "active" : ""}`} onClick={() => setTab("tickets")}>Support Tickets ({tickets.length})</button>
                <button className={`tab ${tab === "logs" ? "active" : ""}`} onClick={() => setTab("logs")}>Tx Logs ({logs.length})</button>
            </div>

            <button className="btn btn-secondary btn-sm mb-4" onClick={loadData}>Refresh Data</button>

            {loading ? (
                <div className="loading-page"><div className="spinner"></div></div>
            ) : (
                <>
                    {/* TAB: OVERVIEW */}
                    {tab === "overview" && (
                        <div className="glass-card text-center">
                            <h3 className="text-muted">Platform is running smoothly</h3>
                            <p className="text-muted mt-4">
                                {disputes.length === 0 ? "No active disputes " : `${disputes.length} dispute(s) need attention`}
                            </p>
                        </div>
                    )}

                    {/* TAB: LISTINGS */}
                    {tab === "listings" && (
                        <div className="glass-card" style={{ padding: '0' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                                <thead>
                                    <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                                        <th style={{ padding: '12px' }}>ID</th>
                                        <th style={{ padding: '12px' }}>Title</th>
                                        <th style={{ padding: '12px' }}>Seller</th>
                                        <th style={{ padding: '12px' }}>Status</th>
                                        <th style={{ padding: '12px' }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {listings.map(l => (
                                        <tr key={l.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                            <td style={{ padding: '12px' }}>{l.id}</td>
                                            <td style={{ padding: '12px' }}>{l.title.slice(0, 20)}</td>
                                            <td style={{ padding: '12px' }}>{l.seller.slice(0, 8)}...</td>
                                            <td style={{ padding: '12px' }}>
                                                <span className={`badge ${l.status === 'active' ? 'badge-active' : ''}`}>{l.status}</span>
                                            </td>
                                            <td style={{ padding: '12px' }}>
                                                {l.status === 'active' ? (
                                                    <button className="btn btn-sm btn-secondary" style={{ color: 'var(--danger)' }} onClick={() => handleModerateListing(l.id, 'hide')}>Hide</button>
                                                ) : l.status === 'cancelled' ? (
                                                    <button className="btn btn-sm btn-secondary" style={{ color: 'var(--success)' }} onClick={() => handleModerateListing(l.id, 'restore')}>Restore</button>
                                                ) : <span className="text-muted">N/A</span>}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {/* TAB: USERS */}
                    {tab === "users" && (
                        <div className="glass-card" style={{ padding: '0' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                                <thead>
                                    <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                                        <th style={{ padding: '12px' }}>Wallet Address</th>
                                        <th style={{ padding: '12px' }}>Username</th>
                                        <th style={{ padding: '12px' }}>Role</th>
                                        <th style={{ padding: '12px' }}>Status</th>
                                        <th style={{ padding: '12px' }}>Controls</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {users.map(u => (
                                        <tr key={u.walletAddress} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                            <td style={{ padding: '12px' }}>{u.walletAddress.slice(0, 8)}...{u.walletAddress.slice(-4)}</td>
                                            <td style={{ padding: '12px' }}>{u.username || <span className="text-muted">Unknown</span>}</td>
                                            <td style={{ padding: '12px' }}>{u.role}</td>
                                            <td style={{ padding: '12px' }}>
                                                <span style={{
                                                    padding: '2px 8px', borderRadius: '4px', fontSize: '0.8rem',
                                                    background: u.status === 'active' ? 'rgba(0,200,83,0.1)' : u.status === 'warned' ? 'rgba(255,171,0,0.1)' : 'rgba(213,0,0,0.1)',
                                                    color: u.status === 'active' ? 'var(--success)' : u.status === 'warned' ? '#FFAB00' : 'var(--danger)'
                                                }}>{u.status.toUpperCase()}</span>
                                            </td>
                                            <td style={{ padding: '12px', display: 'flex', gap: '8px' }}>
                                                {u.status === 'warned' ? (
                                                    <button className="btn btn-sm btn-secondary" onClick={() => handleUserStatus(u.walletAddress, 'active')}>Unwarn</button>
                                                ) : (
                                                    <button className="btn btn-sm btn-secondary" disabled={u.role === 'admin'} onClick={() => handleUserStatus(u.walletAddress, 'warned')}>Warn</button>
                                                )}
                                                {u.status === 'blocked' ? (
                                                    <button className="btn btn-sm btn-secondary" onClick={() => handleUserStatus(u.walletAddress, 'active')}>Unblock</button>
                                                ) : (
                                                    <button className="btn btn-sm btn-secondary" style={{ color: 'var(--danger)' }} disabled={u.role === 'admin'} onClick={() => handleUserStatus(u.walletAddress, 'blocked')}>Block</button>
                                                )}
                                                <button className="btn btn-sm btn-secondary" style={{ color: 'var(--danger)', marginLeft: 'auto' }} disabled={u.role === 'admin'} onClick={() => handleUserDelete(u.walletAddress)}>Delete</button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {/* TAB: DISPUTES */}
                    {tab === "disputes" && (
                        disputes.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-icon"></div>
                                <h3>No disputes to resolve</h3>
                            </div>
                        ) : (
                            <div className="flex flex-col gap-4">
                                {disputes.map((d) => (
                                    <div key={d.id} className="glass-card">
                                        <div className="flex justify-between items-center mb-4">
                                            <strong>Escrow Dispute</strong>
                                            <span className="badge badge-disputed">DISPUTED</span>
                                        </div>
                                        <div className="grid-2 text-sm mb-4">
                                            <div><span className="text-muted">Buyer: </span>{d.buyer?.slice(0, 10)}...</div>
                                            <div><span className="text-muted">Seller: </span>{d.seller?.slice(0, 10)}...</div>
                                            <div><span className="text-muted">Amount: </span>{d.amount ? ethers.utils.formatEther(d.amount) : "?"} ETH</div>
                                            <div><span className="text-muted">Reason: </span>{d.disputeReason || "No reason given"}</div>
                                        </div>
                                        <div className="flex gap-2 mt-4" style={{ flexWrap: 'wrap' }}>
                                            <button className="btn btn-success btn-sm" onClick={() => handleResolve(d.onChainId, 100)}>Full Refund (Buyer)</button>
                                            <button className="btn btn-primary btn-sm" onClick={() => handleResolve(d.onChainId, 50)}>Split 50/50</button>
                                            <button className="btn btn-secondary btn-sm" onClick={() => handleResolve(d.onChainId, 0)}>Release to Seller</button>
                                            <div style={{ flexBasis: '100%', height: '8px' }}></div>
                                            <button className="btn btn-secondary btn-sm" onClick={() => handleCreateTicket(d.onChainId)}>Create Support Ticket (External)</button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )
                    )}

                    {/* TAB: APPROVALS */}
                    {tab === "approvals" && (
                        requests.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-icon"></div>
                                <h3>No pending profile updates</h3>
                            </div>
                        ) : (
                            <div className="flex flex-col gap-4">
                                {requests.map(r => (
                                    <div key={r.id} className="glass-card" style={{ borderLeft: '4px solid var(--accent-primary)' }}>
                                        <div className="flex justify-between items-center mb-4">
                                            <strong>Profile Update Request</strong>
                                            <span className="badge text-xs" style={{ background: "rgba(108, 92, 231, 0.1)", color: "var(--accent-primary)" }}>PENDING</span>
                                        </div>
                                        <div className="grid-2 text-sm mb-4">
                                            <div style={{ wordBreak: 'break-all' }}><span className="text-muted">User Wallet: </span><br />{r.walletAddress}</div>
                                            <div><span className="text-muted">Requested Username: </span><br />{r.requestedUsername || <span className="text-muted italic">No change</span>}</div>
                                            <div><span className="text-muted">Requested Email: </span><br />{r.requestedEmail || <span className="text-muted italic">No change</span>}</div>
                                            <div><span className="text-muted">Requested Avatar: </span><br />{r.requestedAvatar || <span className="text-muted italic">No change</span>}</div>
                                        </div>
                                        <div className="flex gap-2">
                                            <button className="btn btn-sm btn-success" onClick={() => handleResolveRequest(r.id, "approve")}>Approve</button>
                                            <button className="btn btn-sm btn-danger" onClick={() => handleResolveRequest(r.id, "reject")}>Reject</button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )
                    )}

                    {/* TAB: TICKETS */}
                    {tab === "tickets" && (
                        tickets.length === 0 ? (
                            <div className="empty-state">
                                <div className="empty-icon"></div>
                                <h3>No external tracking tickets</h3>
                            </div>
                        ) : (
                            <div className="flex flex-col gap-4">
                                {tickets.map(t => (
                                    <div key={t.id} className="glass-card" style={{ borderLeft: t.status === 'resolved' ? '4px solid var(--success)' : '4px solid var(--accent-primary)' }}>
                                        <div className="flex justify-between items-center mb-2">
                                            <strong>Support Tracking Ticket</strong>
                                            <span style={{ fontSize: '0.8rem', opacity: 0.8 }}>Status: {t.status.toUpperCase()}</span>
                                        </div>
                                        <div className="text-sm text-muted mb-4">
                                            <p><strong>Admin Notes:</strong> {t.adminNotes}</p>
                                            <p><strong>URL:</strong> <a href={t.externalUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-primary)' }}>{t.externalUrl}</a></p>
                                        </div>
                                        <div className="flex gap-2">
                                            {t.status !== 'investigating' && (
                                                <button className="btn btn-sm btn-secondary" onClick={() => handleUpdateTicket(t.id, 'investigating')}>Mark Investigating</button>
                                            )}
                                            {t.status !== 'resolved' && (
                                                <button className="btn btn-sm btn-success" onClick={() => handleUpdateTicket(t.id, 'resolved')}>Mark Resolved</button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )
                    )}

                    {/* TAB: LOGS */}
                    {tab === "logs" && (
                        <div className="glass-card" style={{ padding: '0', overflowX: 'auto' }}>
                            <div className="flex flex-col gap-4">
                                {logs.length === 0 ? (
                                    <div className="empty-state">
                                        <div className="empty-icon"></div>
                                        <h3>No transaction logs found</h3>
                                    </div>
                                ) : (
                                    logs.map(log => (
                                        <div key={log.id} className="glass-card" style={{ borderLeft: "4px solid var(--accent-primary)" }}>
                                            <div className="flex justify-between items-center mb-2">
                                                <span style={{
                                                    padding: '4px 8px', borderRadius: '4px', fontSize: '0.8rem', fontWeight: 'bold',
                                                    backgroundColor: 'rgba(108, 92, 231, 0.1)', color: 'var(--accent-primary)'
                                                }}>
                                                    {log.action.replace('_', ' ').toUpperCase()}
                                                </span>
                                                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                                                    {new Date(log.createdAt).toLocaleString()}
                                                </span>
                                            </div>
                                            <div className="mb-2">
                                                <span style={{ color: "var(--text-primary)" }}>{log.details}</span>
                                            </div>
                                            <div className="text-sm text-muted" style={{ fontFamily: 'monospace', opacity: 0.8 }}>
                                                Actor: {log.walletAddress ? log.walletAddress : 'SYSTEM'}
                                            </div>
                                        </div>
                                    ))
                                )}
                                {logs.length > 0 && (
                                    <div style={{ padding: '20px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end' }}>
                                        <button
                                            className="btn btn-danger"
                                            onClick={handleClearLogs}
                                            style={{ fontSize: '0.9rem' }}
                                        >
                                            Clear All Logs
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
