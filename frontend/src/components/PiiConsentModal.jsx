import { useState } from "react";
import { FiShield, FiCheck } from "react-icons/fi";
import { useToast } from "../context/ToastContext";
import api from "../services/api";

export default function PiiConsentModal({ token, onComplete }) {
    const { showToast } = useToast();
    const [form, setForm] = useState({ username: "", email: "", phone: "" });
    const [saving, setSaving] = useState(false);

    const handleSave = async () => {
        if (!form.username.trim() || !form.email.trim() || !form.phone.trim()) {
            showToast("Please fill in all required fields to continue.", "error");
            return;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(form.email.trim())) {
            showToast("Please enter a valid email address.", "error");
            return;
        }

        const phoneRegex = /^\+?[0-9\-\s()]{10,20}$/;
        if (!phoneRegex.test(form.phone.trim())) {
            showToast("Please enter a valid phone number (e.g. +1 234 567 8900).", "error");
            return;
        }

        setSaving(true);
        try {
            // Compulsory Consent
            await api.submitConsent(token, { consent: true });

            // Save Profile Data
            const data = {
                username: form.username.trim(),
                email: form.email.trim(),
                phone: form.phone.trim()
            };
            await api.updateProfile(token, data);

            onComplete(data);
        } catch (err) {
            showToast("Error saving profile or consent", "error");
        }
        setSaving(false);
    };

    return (
        <div className="modal-overlay">
            <div className="modal-content glass-card" style={{ maxWidth: "480px", width: "100%", padding: "32px", background: "var(--bg-secondary)" }}>
                {/* Header */}
                <div className="flex items-center gap-3 mb-6">
                    <div style={{ background: "rgba(108, 92, 231, 0.2)", padding: "12px", borderRadius: "50%" }}>
                        <FiShield style={{ color: "var(--accent-primary)", fontSize: "1.8rem" }} />
                    </div>
                    <div>
                        <h2 style={{ margin: 0, fontSize: "1.5rem" }}>Complete Profile</h2>
                        <p style={{ margin: "4px 0 0", color: "var(--text-muted)", fontSize: "0.9rem" }}>
                            Mandatory security setup
                        </p>
                    </div>
                </div>

                <p style={{ color: "var(--text-secondary)", marginBottom: "24px", lineHeight: 1.6 }}>
                    To provide a secure and robust experience on Blockrent, we require complete verification details.
                    This data is encrypted and never shared.
                </p>

                <div className="form-group">
                    <label>Username <span style={{ color: "var(--danger)" }}>*</span></label>
                    <input
                        className="form-input"
                        placeholder="Choose a display name"
                        value={form.username}
                        onChange={(e) => setForm({ ...form, username: e.target.value })}
                        autoFocus
                    />
                </div>

                <div className="form-group">
                    <label>Email Address <span style={{ color: "var(--danger)" }}>*</span></label>
                    <input
                        className="form-input"
                        type="email"
                        placeholder="your@email.com"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                    />
                </div>

                <div className="form-group" style={{ marginBottom: "32px" }}>
                    <label>Phone Number <span style={{ color: "var(--danger)" }}>*</span></label>
                    <input
                        className="form-input"
                        type="tel"
                        placeholder="+1 234 567 8900"
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    />
                </div>

                <button
                    className="btn btn-primary btn-lg w-full"
                    onClick={handleSave}
                    disabled={saving || !form.username.trim() || !form.email.trim() || !form.phone.trim()}
                    style={{ fontSize: "1.1rem", padding: "16px" }}
                >
                    {saving ? "Encrypting & Saving..." : <><FiCheck /> Enter Blockrent</>}
                </button>
            </div>
        </div>
    );
}
