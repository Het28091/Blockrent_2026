/**
 * Marketplace Page
 * 
 * Displays all active listings with search and category filtering.
 * Each listing card shows the item image, title, price, type badge, and category.
 */

import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ethers } from "ethers";
import { FiSearch, FiFilter } from "react-icons/fi";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import LandingPage from "./LandingPage";

export default function Marketplace() {
    const { isAuthenticated } = useAuth();
    const [listings, setListings] = useState([]);
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("");
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        loadListings();
    }, [category]);

    async function loadListings() {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            params.set("status", "active");
            if (category) params.set("category", category);
            const data = await api.getListings(params.toString());
            setListings(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error(err);
        }
        setLoading(false);
    }

    const filtered = listings.filter(
        (l) =>
            l.title?.toLowerCase().includes(search.toLowerCase()) ||
            l.description?.toLowerCase().includes(search.toLowerCase())
    );

    const formatPrice = (weiStr) => {
        try {
            return parseFloat(ethers.utils.formatEther(weiStr || "0")).toFixed(4);
        } catch {
            return "0";
        }
    };

    if (!isAuthenticated) {
        return <LandingPage />;
    }

    return (
        <div>
            <div className="page-header">
                <h1>Marketplace</h1>
                <p>Discover and purchase items securely with blockchain escrow</p>
            </div>

            {/* Search & Filter Bar */}
            <div className="glass-card" style={{ marginBottom: "24px" }}>
                <div className="flex gap-4 items-center" style={{ flexWrap: "wrap" }}>
                    <div style={{ flex: 1, minWidth: "200px", position: "relative" }}>
                        <FiSearch style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                        <input
                            className="form-input"
                            placeholder="Search listings..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            style={{ paddingLeft: "40px" }}
                        />
                    </div>
                    <select
                        className="form-input"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        style={{ width: "180px" }}
                    >
                        <option value="">All Categories</option>
                        <option value="electronics">Electronics</option>
                        <option value="vehicles">Vehicles</option>
                        <option value="property">Property</option>
                        <option value="art">Art</option>
                        <option value="fashion">Fashion</option>
                        <option value="general">General</option>
                    </select>
                </div>
            </div>

            {/* Listings Grid */}
            {loading ? (
                <div className="loading-page"><div className="spinner"></div></div>
            ) : filtered.length === 0 ? (
                <div className="empty-state">
                    <div className="empty-icon"></div>
                    <h3>No listings found</h3>
                    <p>Be the first to create a listing!</p>
                    <Link to="/create" className="btn btn-primary mt-4">Create Listing</Link>
                </div>
            ) : (
                <div className="grid-3">
                    {filtered.map((listing) => (
                        <Link
                            to={`/listing/${listing.id}`}
                            key={listing.id}
                            className="listing-card"
                        >
                            <img
                                className="listing-card-image"
                                src={
                                    listing.images?.[0]?.url ||
                                    `https://ui-avatars.com/api/?name=${encodeURIComponent(listing.title)}&size=400&background=1a1a2e&color=6c5ce7&bold=true`
                                }
                                alt={listing.title}
                                onError={(e) => {
                                    e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(listing.title)}&size=400&background=1a1a2e&color=6c5ce7&bold=true`;
                                }}
                            />
                            <div className="listing-card-body">
                                <div className="listing-card-title">{listing.title}</div>
                                <div className="listing-card-price">{formatPrice(listing.price)} ETH</div>
                                <div className="listing-card-meta">
                                    <span className={`badge badge-${listing.listingType}`}>
                                        {listing.listingType}
                                    </span>
                                    <span>{listing.category}</span>
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
}
