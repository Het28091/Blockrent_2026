import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { FiShield, FiTrendingUp, FiShoppingBag, FiInfo } from "react-icons/fi";

export default function LandingPage() {
    const { connectWallet, signIn, isAuthenticated } = useAuth();
    const { showToast } = useToast();
    const [connecting, setConnecting] = useState(false);

    const handleConnect = async () => {
        try {
            setConnecting(true);
            const address = await connectWallet();
            await signIn(address);
        } catch (err) {
            console.error("Login failed:", err);
            showToast("Failed to connect: " + err.message, "error");
        } finally {
            setConnecting(false);
        }
    };

    if (isAuthenticated) {
        return null; // The parent component (Marketplace) will handle rendering if authenticated.
    }

    return (
        <div style={{ maxWidth: "1200px", margin: "0 auto", paddingBottom: "60px" }}>
            {/* Hero Section */}
            <div className="text-center" style={{ padding: "80px 20px", display: "flex", flexDirection: "column", alignItems: "center" }}>
                <div style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    background: "rgba(108, 92, 231, 0.1)",
                    color: "var(--accent-secondary)",
                    padding: "6px 16px",
                    borderRadius: "100px",
                    fontSize: "0.9rem",
                    fontWeight: "600",
                    marginBottom: "24px"
                }}>
                    <span style={{ display: "inline-block", width: "8px", height: "8px", borderRadius: "50%", background: "var(--success)" }}></span>
                    Web3 Native Rental Protocol
                </div>
                <h1 style={{ fontSize: "clamp(3rem, 6vw, 4.5rem)", fontWeight: "800", lineHeight: "1.2", marginBottom: "20px" }}>
                    Rent, Buy, and Auction <br />
                    <span style={{
                        background: "var(--accent-gradient)",
                        WebkitBackgroundClip: "text",
                        WebkitTextFillColor: "transparent"
                    }}>Without Middlemen.</span>
                </h1>
                <p style={{ color: "var(--text-secondary)", fontSize: "1.2rem", maxWidth: "600px", marginBottom: "40px", lineHeight: "1.6" }}>
                    Blockrent is a decentralized marketplace utilizing smart contracts to guarantee secure transactions, automated escrow, and dispute resolution.
                </p>
                <button
                    className="btn btn-primary btn-lg"
                    onClick={handleConnect}
                    disabled={connecting}
                    style={{ fontSize: "1.1rem", padding: "16px 36px", borderRadius: "100px" }}
                >
                    {connecting ? "Connecting..." : "Connect Wallet to Enter"}
                </button>
            </div>

            {/* Features Section */}
            <div className="grid-3" style={{ marginBottom: "80px" }}>
                <div className="glass-card" style={{ textAlign: "center" }}>
                    <div style={{ width: "60px", height: "60px", borderRadius: "50%", background: "rgba(84, 160, 255, 0.1)", color: "var(--info)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.8rem", margin: "0 auto 20px" }}>
                        <FiShoppingBag />
                    </div>
                    <h3>Global Marketplace</h3>
                    <p style={{ color: "var(--text-secondary)", marginTop: "12px", fontSize: "0.95rem" }}>
                        List your physical or digital items for sale or rent globally, settled instantly in cryptocurrency.
                    </p>
                </div>
                <div className="glass-card" style={{ textAlign: "center" }}>
                    <div style={{ width: "60px", height: "60px", borderRadius: "50%", background: "rgba(108, 92, 231, 0.1)", color: "var(--accent-secondary)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.8rem", margin: "0 auto 20px" }}>
                        <FiTrendingUp />
                    </div>
                    <h3>Live Auctions</h3>
                    <p style={{ color: "var(--text-secondary)", marginTop: "12px", fontSize: "0.95rem" }}>
                        Put high-value items up for auction with an automated 7-day bidding timeline and instant outbid refunds.
                    </p>
                </div>
                <div className="glass-card" style={{ textAlign: "center" }}>
                    <div style={{ width: "60px", height: "60px", borderRadius: "50%", background: "rgba(0, 217, 166, 0.1)", color: "var(--success)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.8rem", margin: "0 auto 20px" }}>
                        <FiShield />
                    </div>
                    <h3>Trustless Escrow</h3>
                    <p style={{ color: "var(--text-secondary)", marginTop: "12px", fontSize: "0.95rem" }}>
                        Payment is securely held in an Audited Smart Contract until the buyer confirms safe receipt of the item.
                    </p>
                </div>
            </div>

            {/* Escrow Education Section */}
            <div className="glass-card" style={{ padding: "40px", borderTop: "4px solid var(--accent-primary)" }}>
                <div className="flex items-center gap-4 mb-6">
                    <FiInfo style={{ fontSize: "2rem", color: "var(--accent-primary)" }} />
                    <h2 style={{ fontSize: "2rem" }}>How Blockrent Escrow Works</h2>
                </div>
                <p style={{ color: "var(--text-secondary)", fontSize: "1.1rem", marginBottom: "32px", maxWidth: "800px" }}>
                    Blockrent replaces traditional trust with immutable smart contracts. Every transaction goes through our automated <strong>BlockrentEscrow</strong> contract to guarantee safety for both parties.
                </p>

                <div className="grid-3">
                    <div style={{ background: "rgba(0,0,0,0.2)", padding: "24px", borderRadius: "var(--radius-md)" }}>
                        <h3 className="mb-4" style={{ color: "var(--info)", borderBottom: "1px solid rgba(84, 160, 255, 0.2)", paddingBottom: "12px" }}>1. Buy</h3>
                        <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", lineHeight: "1.6" }}>
                            When you buy an item, your ETH is <strong>locked in the Escrow contract</strong>. The seller ships the item, but they DO NOT get paid yet. Once you physically receive the item, you click "Confirm Receipt", which releases the funds to the seller.
                        </p>
                    </div>

                    <div style={{ background: "rgba(0,0,0,0.2)", padding: "24px", borderRadius: "var(--radius-md)" }}>
                        <h3 className="mb-4" style={{ color: "var(--accent-secondary)", borderBottom: "1px solid rgba(162, 155, 254, 0.2)", paddingBottom: "12px" }}>2. Rent</h3>
                        <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", lineHeight: "1.6" }}>
                            When renting, you pay the rental fee <strong>PLUS a refundable security deposit</strong> into the Escrow contract. You get the item for the agreed duration. When you return the item intact, the seller receives their rental fee and <strong>your deposit is automatically refunded</strong> to your wallet.
                        </p>
                    </div>

                    <div style={{ background: "rgba(0,0,0,0.2)", padding: "24px", borderRadius: "var(--radius-md)" }}>
                        <h3 className="mb-4" style={{ color: "var(--warning)", borderBottom: "1px solid rgba(255, 193, 7, 0.2)", paddingBottom: "12px" }}>3. Sell</h3>
                        <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", lineHeight: "1.6" }}>
                            As a seller, you never have to worry about chargebacks or empty promises. You can see the funds locked in the blockchain <strong>before</strong> you hand over the item. If the buyer tries to scam you, our Admin resolution system can intervene and manually split or transfer the funds based on evidence.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
