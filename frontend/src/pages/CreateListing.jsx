import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ethers } from "ethers";
import { useAuth } from "../context/AuthContext";
import { useContracts } from "../context/ContractContext";
import { useToast } from "../context/ToastContext";
import api from "../services/api";

export default function CreateListing() {
    const { token, isAuthenticated } = useAuth();
    const { contracts } = useContracts();
    const { showToast } = useToast();
    const navigate = useNavigate();

    const [form, setForm] = useState({
        title: "",
        description: "",
        price: "",
        category: "", // Forced empty initially to require selection
        listingType: "sale",
    });
    const [images, setImages] = useState([]);
    const [step, setStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState("");

    if (!isAuthenticated) {
        return (
            <div className="empty-state">
                <div className="empty-icon">🔒</div>
                <h3>Connect your wallet to create a listing</h3>
            </div>
        );
    }

    const handleImageChange = (e) => {
        setImages(Array.from(e.target.files));
    };

    const handleSubmit = async () => {
        if (!form.title || !form.description || !form.price || !form.category) {
            showToast("Please fill in all required fields.", "error");
            return;
        }

        try {
            setLoading(true);

            // Step 1: Upload images to Pinata
            setStatus("Uploading images to IPFS...");
            let imageData = [];
            if (images.length > 0) {
                const formData = new FormData();
                images.forEach((img) => formData.append("images", img));
                const uploadResult = await api.uploadImages(token, formData);
                imageData = uploadResult.images || [];
            }

            // Step 2: Upload metadata to IPFS
            setStatus("Uploading metadata to IPFS...");
            const metadata = {
                name: form.title,
                description: form.description,
                images: imageData,
                category: form.category,
                listingType: form.listingType,
            };
            const metaResult = await api.uploadMetadata(token, metadata);

            // Step 3: Create on-chain listing
            setStatus("Creating listing on blockchain...");
            const priceWei = ethers.utils.parseEther(form.price);
            const listingType = form.listingType === "sale" ? 0 : 1;

            const tx = await contracts.marketplace.createListing(
                form.title,
                form.description,
                priceWei,
                metaResult.hash,
                listingType
            );
            setStatus("Waiting for confirmation...");
            const receipt = await tx.wait();

            // Get listing ID from event
            const event = receipt.events?.find((e) => e.event === "ListingCreated");
            const onChainId = event?.args?.id?.toNumber();

            // Step 4: Save to backend
            setStatus("Saving listing...");
            await api.createListing(token, {
                title: form.title,
                description: form.description,
                price: priceWei.toString(),
                category: form.category,
                images: imageData,
                ipfsHash: metaResult.hash,
                listingType: form.listingType,
                onChainId,
                txHash: receipt.transactionHash,
            });

            setStatus("✅ Listing created!");
            setTimeout(() => navigate("/dashboard"), 1500);
        } catch (error) {
            console.error(error);
            setStatus(`❌ Error: ${error.message}`);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{ maxWidth: "700px", margin: "0 auto" }}>
            <div className="page-header">
                <h1>Create Listing</h1>
                <p>List your item for sale or rental on the blockchain</p>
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
                                placeholder="e.g. Vintage Camera"
                                value={form.title}
                                onChange={(e) => setForm({ ...form, title: e.target.value })}
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label>Description <span style={{ color: 'var(--danger)' }}>*</span></label>
                            <textarea
                                className="form-input"
                                placeholder="Describe your item in detail..."
                                value={form.description}
                                onChange={(e) => setForm({ ...form, description: e.target.value })}
                                required
                            />
                        </div>
                        <div className="grid-2">
                            <div className="form-group">
                                <label>Category <span style={{ color: 'var(--danger)' }}>*</span></label>
                                <select
                                    className="form-input"
                                    value={form.category}
                                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                                    required
                                >
                                    <option value="" disabled>Select a category</option>
                                    <option value="general">General</option>
                                    <option value="electronics">Electronics</option>
                                    <option value="vehicles">Vehicles</option>
                                    <option value="property">Property</option>
                                    <option value="art">Art</option>
                                    <option value="fashion">Fashion</option>
                                </select>
                            </div>
                            <div className="form-group">
                                <label>Listing Type <span style={{ color: 'var(--danger)' }}>*</span></label>
                                <select
                                    className="form-input"
                                    value={form.listingType}
                                    onChange={(e) => setForm({ ...form, listingType: e.target.value })}
                                >
                                    <option value="sale">Sale</option>
                                    <option value="rental">Rental</option>
                                </select>
                            </div>
                        </div>
                        <button
                            className="btn btn-primary w-full"
                            onClick={() => setStep(2)}
                            disabled={!form.title.trim() || !form.description.trim() || !form.category}
                        >
                            Next: Pricing →
                        </button>
                    </>
                )}

                {step === 2 && (
                    <>
                        <h2 style={{ marginBottom: "20px" }}>Pricing & Images</h2>
                        <div className="form-group">
                            <label>Price (ETH) <span style={{ color: 'var(--danger)' }}>*</span></label>
                            <input
                                className="form-input"
                                type="number"
                                step="0.001"
                                min="0.001"
                                placeholder="0.1"
                                value={form.price}
                                onChange={(e) => setForm({ ...form, price: e.target.value })}
                                required
                            />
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
                                disabled={!form.price || parseFloat(form.price) <= 0}
                            >
                                Next: Confirm →
                            </button>
                        </div>
                    </>
                )}

                {step === 3 && (
                    <>
                        <h2 style={{ marginBottom: "20px" }}>Confirm Listing</h2>
                        <div className="glass-card" style={{ background: "var(--bg-tertiary)" }}>
                            <p><strong>Title:</strong> {form.title}</p>
                            <p><strong>Description:</strong> {form.description}</p>
                            <p><strong>Price:</strong> {form.price} ETH</p>
                            <p><strong>Category:</strong> {form.category}</p>
                            <p><strong>Type:</strong> {form.listingType}</p>
                            <p><strong>Images:</strong> {images.length} file(s)</p>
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
                                {loading ? "Processing..." : "🚀 Create Listing"}
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
