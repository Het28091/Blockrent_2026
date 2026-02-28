import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ethers } from "ethers";
import { useAuth } from "../context/AuthContext";
import { useContracts } from "../context/ContractContext";
import { useToast } from "../context/ToastContext";
import api from "../services/api";

export default function CreateAuction() {
    const { token, isAuthenticated } = useAuth();
    const { contracts } = useContracts();
    const { showToast } = useToast();
    const navigate = useNavigate();

    const [form, setForm] = useState({
        title: "",
        description: "",
        minPrice: "",
        duration: "7",
    });
    const [images, setImages] = useState([]);
    const [step, setStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState("");

    const handleImageChange = (e) => {
        setImages(Array.from(e.target.files));
    };

    if (!isAuthenticated) {
        return (
            <div className="empty-state">
                <div className="empty-icon"></div>
                <h3>Connect your wallet to create an auction</h3>
            </div>
        );
    }

    const handleSubmit = async () => {
        if (!form.title || !form.description || !form.minPrice) {
            showToast("Please fill in all required fields.", "error");
            return;
        }

        if (images.length === 0) {
            showToast("You must upload at least one image for an auction.", "error");
            return;
        }

        try {
            setLoading(true);

            setStatus("Uploading images to IPFS...");
            let imageData = [];
            if (images.length > 0) {
                const formData = new FormData();
                images.forEach((img) => formData.append("images", img));
                const uploadResult = await api.uploadImages(token, formData);
                imageData = uploadResult.images || [];
            }

            setStatus("Uploading metadata to IPFS...");
            const metaResult = await api.uploadMetadata(token, {
                name: form.title,
                description: form.description,
                images: imageData,
            });

            setStatus("Creating auction on blockchain...");
            const minPriceWei = ethers.utils.parseEther(form.minPrice);
            const durationSec = parseInt(form.duration) * 86400; // days to seconds

            const tx = await contracts.auction.createAuction(
                form.title,
                minPriceWei,
                durationSec,
                metaResult.hash
            );

            setStatus("Waiting for confirmation...");
            const receipt = await tx.wait();

            const event = receipt.events?.find((e) => e.event === "AuctionCreated");
            const onChainId = event?.args?.id?.toNumber();
            const endTime = event?.args?.endTime?.toNumber();

            setStatus("Saving auction to database...");
            await api.createAuction(token, {
                title: form.title,
                description: form.description,
                minPrice: minPriceWei.toString(),
                images: imageData,
                ipfsHash: metaResult.hash,
                endTime,
                onChainId,
                txHash: receipt.transactionHash,
            });

            setStatus(" Auction created!");
            setTimeout(() => navigate("/dashboard"), 1500);
        } catch (error) {
            console.error(error);
            if (error?.code === "ACTION_REJECTED" || error?.message?.includes("user rejected transaction")) {
                setStatus("Transaction was rejected by the user.");
            } else {
                setStatus(`Error: ${error.reason || error.message || "Failed to create auction."}`);
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{ maxWidth: "600px", margin: "0 auto" }}>
            <div className="page-header">
                <h1>Create Auction</h1>
                <p>Set up a timed auction for your item</p>
            </div>

            {/* Step Indicator */}
            <div className="flex gap-4 mb-4">
                {[1, 2, 3].map((s) => (
                    <div
                        key={s}
                        style={{
                            flex: 1,
                            height: "4px",
                            borderRadius: "2px",
                            background: s <= step ? "var(--accent-primary)" : "var(--bg-tertiary)",
                            transition: "all 0.3s",
                        }}
                    />
                ))}
            </div>

            <div className="glass-card">
                {step === 1 && (
                    <>
                        <h2 style={{ marginBottom: "20px" }}>Item Details</h2>
                        <div className="form-group">
                            <label>Title <span style={{ color: 'var(--danger)' }}>*</span></label>
                            <input
                                className="form-input"
                                placeholder="e.g. Rare Collectible"
                                value={form.title}
                                onChange={(e) => setForm({ ...form, title: e.target.value })}
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label>Description <span style={{ color: 'var(--danger)' }}>*</span></label>
                            <textarea
                                className="form-input"
                                placeholder="Describe your auction item..."
                                value={form.description}
                                onChange={(e) => setForm({ ...form, description: e.target.value })}
                                required
                            />
                        </div>
                        <button
                            className="btn btn-primary w-full"
                            onClick={() => setStep(2)}
                            disabled={!form.title.trim() || !form.description.trim()}
                        >
                            Next: Pricing & Images →
                        </button>
                    </>
                )}

                {step === 2 && (
                    <>
                        <h2 style={{ marginBottom: "20px" }}>Pricing & Images</h2>
                        <div className="grid-2">
                            <div className="form-group">
                                <label>Minimum Price (ETH) <span style={{ color: 'var(--danger)' }}>*</span></label>
                                <input
                                    className="form-input"
                                    type="number"
                                    step="0.01"
                                    placeholder="0.5"
                                    value={form.minPrice}
                                    onChange={(e) => setForm({ ...form, minPrice: e.target.value })}
                                    onWheel={(e) => e.target.blur()}
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label>Duration (days) <span style={{ color: 'var(--danger)' }}>*</span></label>
                                <select
                                    className="form-input"
                                    value={form.duration}
                                    onChange={(e) => setForm({ ...form, duration: e.target.value })}
                                >
                                    <option value="1">1 day</option>
                                    <option value="3">3 days</option>
                                    <option value="7">7 days</option>
                                    <option value="14">14 days</option>
                                </select>
                            </div>
                        </div>

                        <div className="form-group">
                            <label>Images (max 5)</label>
                            <input
                                className="form-input"
                                type="file"
                                accept="image/*"
                                multiple
                                onChange={handleImageChange}
                            />
                            {images.length > 0 && (
                                <p className="text-sm text-muted mt-4">
                                    {images.length} image(s) selected
                                </p>
                            )}
                        </div>

                        <div className="flex gap-4">
                            <button className="btn btn-secondary" onClick={() => setStep(1)}>
                                ← Back
                            </button>
                            <button
                                className="btn btn-primary"
                                style={{ flex: 1 }}
                                onClick={() => setStep(3)}
                                disabled={!form.minPrice || parseFloat(form.minPrice) <= 0}
                            >
                                Next: Confirm →
                            </button>
                        </div>
                    </>
                )}

                {step === 3 && (
                    <>
                        <h2 style={{ marginBottom: "20px" }}>Confirm Auction</h2>
                        <div className="glass-card grid-2" style={{ background: "var(--bg-tertiary)", alignItems: "start" }}>
                            {images.length > 0 && (
                                <div>
                                    <img
                                        src={URL.createObjectURL(images[0])}
                                        alt="Preview"
                                        style={{ width: "100%", borderRadius: "var(--radius-sm)", objectFit: "cover", border: "1px solid var(--border-color)" }}
                                    />
                                    {images.length > 1 && (
                                        <p className="text-sm text-muted mt-2">+ {images.length - 1} more image(s)</p>
                                    )}
                                </div>
                            )}

                            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                                <div><span className="text-muted text-sm">Title</span><div style={{ fontWeight: "700", fontSize: "1.8rem", color: "var(--text-primary)", lineHeight: "1.2" }}>{form.title}</div></div>
                                <div><span className="text-muted text-sm">Description</span><div style={{ wordBreak: "break-word" }}>{form.description}</div></div>
                                <div className="grid-2 mt-2 pt-2" style={{ borderTop: "1px solid rgba(255,255,255,0.1)" }}>
                                    <div>
                                        <span className="text-muted text-sm">Min Price</span>
                                        <div style={{ fontWeight: "bold", fontSize: "1.2rem", color: "var(--accent-primary)" }}>{form.minPrice} ETH</div>
                                    </div>
                                    <div>
                                        <span className="text-muted text-sm">Duration</span>
                                        <div style={{ fontWeight: "bold", fontSize: "1.2rem", color: "var(--text-secondary)" }}>{form.duration} days</div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {status && (
                            <div className="mt-4" style={{ padding: "12px", background: "var(--bg-tertiary)", borderRadius: "var(--radius-sm)" }}>
                                {loading && <div className="spinner" style={{ width: "20px", height: "20px", marginRight: "10px", display: "inline-block", verticalAlign: "middle" }}></div>}
                                {status}
                            </div>
                        )}

                        <div className="flex gap-4 mt-4">
                            <button className="btn btn-secondary" onClick={() => setStep(2)} disabled={loading}>
                                ← Back
                            </button>
                            <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleSubmit} disabled={loading}>
                                {loading ? "Processing..." : " Create Auction"}
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
