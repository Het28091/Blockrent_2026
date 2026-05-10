import { useState, useEffect } from "react";
import { ethers } from "ethers";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";

function createSiweMessage({ domain, address, statement, uri, version, chainId, nonce }) {
    const issuedAt = new Date().toISOString();
    return `${domain} wants you to sign in with your Ethereum account:
${address}

${statement}

URI: ${uri}
Version: ${version}
Chain ID: ${chainId}
Nonce: ${nonce}
Issued At: ${issuedAt}`;
}

export default function Profile() {
    const { account, user, token, isAuthenticated, setUser } = useAuth();
    const [msg, setMsg] = useState("");
    const [linking, setLinking] = useState(false);

    // Profile Update State
    const [username, setUsername] = useState(user?.username || "");
    const [email, setEmail] = useState(user?.email || "");
    const [avatar, setAvatar] = useState(user?.avatar || "");
    const [updateMsg, setUpdateMsg] = useState("");

    const handleUpdateProfile = async (e) => {
        e.preventDefault();
        setUpdateMsg("⏳ Submitting request...");
        try {
            const result = await api.updateProfile(token, { username, email, avatar });
            if (result.error) {
                setUpdateMsg(" " + result.error);
            } else {
                setUpdateMsg(" Request submitted. Awaiting Admin Approval.");
                // Fetch latest profile to get pending requests
                const profile = await api.getProfile(token);
                if (!profile.error) setUser(profile);
            }
        } catch (err) {
            setUpdateMsg(" Error submitting update request.");
        }
    };


    if (!isAuthenticated || !user) {
        return (
            <div className="empty-state">
                <div className="empty-icon"></div>
                <h3>Connect your wallet to view your profile</h3>
            </div>
        );
    }

    return (
        <div style={{ maxWidth: "600px", margin: "0 auto" }}>
            <div className="page-header">
                <h1>Profile</h1>
                <p>Manage your account security and connections</p>
            </div>

            {/* Wallet Integration System */}
            <div className="glass-card" style={{ marginBottom: "24px" }}>
                <div className="flex justify-between items-center mb-6">
                    <h3 style={{ margin: 0 }}>Connected Wallet</h3>
                </div>

                <div className="form-group" style={{ marginBottom: "0" }}>
                    <div className="text-muted text-sm mb-2">Active Session Wallet</div>
                    <div style={{ fontFamily: "monospace", fontSize: "0.95rem", wordBreak: "break-all", background: "rgba(108,92,231,0.1)", padding: "12px", border: "1px solid var(--accent-primary)", borderRadius: "var(--radius-sm)", display: "flex", justifyContent: "space-between" }}>
                        <span>{account}</span>
                        {user.role === "admin" && (
                            <span className="badge badge-active">Admin</span>
                        )}
                    </div>
                </div>
            </div>

            {/* Locked PII Personal Information Section */}
            <div className="glass-card">
                <div className="flex justify-between items-center mb-4">
                    <h3 style={{ margin: 0 }}>Personal Information</h3>
                    <span className="badge badge-active flex items-center gap-2">✔ Securely Verified</span>
                </div>

                <p className="text-muted text-sm" style={{ marginBottom: "24px" }}>
                    Your verification data is encrypted and strictly read-only to prevent unauthorized account modifications. If you need to update any of this information, please contact platform support.
                </p>

                <div className="form-group">
                    <label>Assigned Username</label>
                    <div className="form-input" style={{ background: "rgba(0,0,0,0.2)", color: "var(--text-muted)", cursor: "not-allowed", opacity: 0.8 }}>
                        {user.username}
                    </div>
                </div>

                <div className="form-group">
                    <label>Registered Email Address</label>
                    <div className="form-input" style={{ background: "rgba(0,0,0,0.2)", color: "var(--text-muted)", cursor: "not-allowed", opacity: 0.8 }}>
                        {user.email || "Not Provided (Legacy)"}
                    </div>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Registered Phone Number</label>
                    <div className="form-input" style={{ background: "rgba(0,0,0,0.2)", color: "var(--text-muted)", cursor: "not-allowed", opacity: 0.8 }}>
                        {user.phone || "Not Provided (Legacy)"}
                    </div>
                </div>
            </div>
            {/* Profile Update Request Section */}
            <div className="glass-card" style={{ marginTop: "24px" }}>
                <div className="flex justify-between items-center mb-4">
                    <h3 style={{ margin: 0 }}>Request Profile Update</h3>
                    <span className="badge" style={{ background: "rgba(108, 92, 231, 0.1)", color: "var(--accent-primary)" }}>Admin Review Required</span>
                </div>

                {user.pendingUpdates && user.pendingUpdates.length > 0 && (
                    <div style={{ padding: "12px", background: "rgba(255,171,0,0.1)", borderLeft: "4px solid #FFAB00", borderRadius: "var(--radius-sm)", marginBottom: "16px", color: "white" }}>
                        <strong>Awaiting Approval:</strong> You have {user.pendingUpdates.length} pending profile update request(s).
                    </div>
                )}

                <form onSubmit={handleUpdateProfile}>
                    <div className="form-group">
                        <label>Username</label>
                        <input type="text" className="form-input" value={username} onChange={e => setUsername(e.target.value)} />
                    </div>
                    <div className="form-group">
                        <label>Email Address</label>
                        <input type="email" className="form-input" value={email} onChange={e => setEmail(e.target.value)} />
                    </div>
                    {updateMsg && (
                        <div style={{ padding: "12px", background: "var(--bg-tertiary)", borderRadius: "var(--radius-sm)", marginTop: "16px", marginBottom: "16px", borderLeft: updateMsg.includes("") ? "4px solid var(--success)" : "4px solid var(--danger)" }}>
                            {updateMsg}
                        </div>
                    )}
                    <button type="submit" className="btn btn-primary w-full">Submit Update Request</button>
                </form>
            </div>

            <div className="mt-6 text-center text-sm text-muted">
                PII Consent Lock is active. Data cannot be self-withdrawn while holding active escrows or live auctions.
            </div>
        </div>
    );
}
