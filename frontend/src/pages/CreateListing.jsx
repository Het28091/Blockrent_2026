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
        deposit: "", // Used only for rentals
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
                <div className="empty-icon"></div>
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
                if (uploadResult.error) throw new Error(uploadResult.error);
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
                deposit: form.listingType === "rental" ? form.deposit : "0",
            };
            const metaResult = await api.uploadMetadata(token, metadata);
            if (metaResult.error) throw new Error(metaResult.error);

            // Step 3: Create on-chain listing
            setStatus("Creating listing on blockchain...");
            const priceWei = ethers.utils.parseEther(form.price);
            const depositWei = form.listingType === "rental" ? ethers.utils.parseEther(form.deposit || "0") : ethers.BigNumber.from(0);
            const listingType = form.listingType === "sale" ? 0 : 1;

            const tx = await contracts.marketplace.createListing(
                form.title,
                form.description,
                priceWei,
                depositWei,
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
                deposit: form.listingType === "rental" ? ethers.utils.parseEther(form.deposit || "0").toString() : null,
                onChainId,
                txHash: receipt.transactionHash,
            });

            setStatus(" Listing created!");
            setTimeout(() => navigate("/dashboard"), 1500);
        } catch (error) {
            console.error(error);
            if (error?.code === "ACTION_REJECTED" || error?.message?.includes("user rejected transaction")) {
                setStatus("Transaction was rejected by the user.");
            } else {
                setStatus(`Error: ${error.reason || error.message || "Failed to create listing."}`);
            }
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
                            <label>
                                {form.listingType === "rental" ? "Rental Price per Month (ETH)" : "Price (ETH)"}
                                <span style={{ color: 'var(--danger)' }}> *</span>
                            </label>
                            <input
                                className="form-input"
                                type="number"
                                step="0.001"
                                min="0.001"
                                placeholder="0.1"
                                value={form.price}
                                onChange={(e) => setForm({ ...form, price: e.target.value })}
                                onWheel={(e) => e.target.blur()}
                                required
                            />
                        </div>
                        {form.listingType === "rental" && (
                            <div className="form-group">
                                <label>
                                    Security Deposit (ETH)
                                    <span style={{ color: 'var(--danger)' }}> *</span>
                                </label>
                                <input
                                    className="form-input"
                                    type="number"
                                    step="0.001"
                                    min="0"
                                    placeholder="0.5"
                                    value={form.deposit}
                                    onChange={(e) => setForm({ ...form, deposit: e.target.value })}
                                    onWheel={(e) => e.target.blur()}
                                    required
                                />
                                <p className="text-sm text-muted mt-2">Required upfront. Held in escrow and returned to the renter once they return your item.</p>
                            </div>
                        )}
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
                                disabled={
                                    !form.price || parseFloat(form.price) <= 0 ||
                                    (form.listingType === "rental" && (!form.deposit || parseFloat(form.deposit) < 0))
                                }
                            >
                                Next: Confirm →
                            </button>
                        </div>
                    </>
                )}

                {step === 3 && (
                    <>
                        <h2 style={{ marginBottom: "20px" }}>Confirm Listing</h2>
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
                                <div className="grid-2">
                                    <div><span className="text-muted text-sm">Category</span><div>{form.category}</div></div>
                                    <div><span className="text-muted text-sm">Type</span><div style={{ textTransform: "capitalize" }}>{form.listingType}</div></div>
                                </div>
                                <div className="grid-2 mt-2 pt-2" style={{ borderTop: "1px solid rgba(255,255,255,0.1)" }}>
                                    <div>
                                        <span className="text-muted text-sm">{form.listingType === "rental" ? "Rental Price/Mo" : "Price"}</span>
                                        <div style={{ fontWeight: "bold", fontSize: "1.2rem", color: "var(--accent-primary)" }}>{form.price} ETH</div>
                                    </div>
                                    {form.listingType === "rental" && (
                                        <div>
                                            <span className="text-muted text-sm">Deposit</span>
                                            <div style={{ fontWeight: "bold", fontSize: "1.2rem", color: "var(--accent-secondary)" }}>{form.deposit || "0"} ETH</div>
                                        </div>
                                    )}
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
                                {loading ? "Processing..." : " Create Listing"}
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
