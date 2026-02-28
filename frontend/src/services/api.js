const API_URL = "http://localhost:5000/api";

const api = {
    // ─── Auth ──────────────
    getNonce: (wallet) => fetch(`${API_URL}/auth/nonce/${wallet}`).then(r => r.json()),
    verify: (data) => fetch(`${API_URL}/auth/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
    }).then(r => r.json()),

    // ─── Users ─────────────
    getProfile: (token) => fetch(`${API_URL}/users/profile`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store"
    }).then(r => r.json()),

    updateProfile: (token, data) => fetch(`${API_URL}/users/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(data),
    }).then(r => r.json()),

    submitConsent: (token, data) => fetch(`${API_URL}/users/consent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(data),
    }).then(r => r.json()),

    linkWallet: (token, data) => fetch(`${API_URL}/users/link-wallet`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(data),
    }).then(r => r.json()),

    // ─── Listings ──────────
    getListings: (params = "") => fetch(`${API_URL}/listings?${params}`, { cache: "no-store" }).then(r => r.json()),
    getListing: (id) => fetch(`${API_URL}/listings/${id}`, { cache: "no-store" }).then(r => r.json()),
    createListing: (token, data) => fetch(`${API_URL}/listings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(data),
    }).then(r => r.json()),
    deleteListing: (token, id) => fetch(`${API_URL}/listings/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
    }).then(r => r.json()),

    uploadImages: (token, formData) => fetch(`${API_URL}/listings/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
    }).then(r => r.json()),

    uploadMetadata: (token, data) => fetch(`${API_URL}/listings/upload-metadata`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(data),
    }).then(r => r.json()),

    // ─── Auctions ──────────
    getAuctions: (params = "") => fetch(`${API_URL}/auctions?${params}`, { cache: "no-store" }).then(r => r.json()),
    getAuction: (id) => fetch(`${API_URL}/auctions/${id}`, { cache: "no-store" }).then(r => r.json()),
    createAuction: (token, data) => fetch(`${API_URL}/auctions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(data),
    }).then(r => r.json()),

    // ─── Admin ─────────────
    getAdminListings: (token) => fetch(`${API_URL}/admin/listings`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()),
    getProfileRequests: (token) => fetch(`${API_URL}/admin/profile-requests`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()),
    resolveProfileRequest: (token, id, data) => fetch(`${API_URL}/admin/profile-requests/${id}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(data),
    }).then(r => r.json()),

    getUsers: (token) => fetch(`${API_URL}/admin/users`, {
        headers: { Authorization: `Bearer ${token}` },
    }).then(r => r.json()),

    updateUserStatus: (token, walletAddress, status) => fetch(`${API_URL}/admin/users/${walletAddress}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status }),
    }).then(r => r.json()),

    deleteUser: (token, walletAddress) => fetch(`${API_URL}/admin/users/${walletAddress}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
    }).then(r => r.json()),

    updateConsent: (token, data) => fetch(`${API_URL}/users/consent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(data),
    }).then(r => r.json()),

    getTickets: (token) => fetch(`${API_URL}/admin/tickets`, {
        headers: { Authorization: `Bearer ${token}` },
    }).then(r => r.json()),

    createTicket: (token, data) => fetch(`${API_URL}/admin/tickets`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(data),
    }).then(r => r.json()),

    updateTicket: (token, id, data) => fetch(`${API_URL}/admin/tickets/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(data),
    }).then(r => r.json()),

    getStats: (token) => fetch(`${API_URL}/admin/stats`, {
        headers: { Authorization: `Bearer ${token}` },
    }).then(r => r.json()),

    getDisputes: (token) => fetch(`${API_URL}/admin/disputes`, {
        headers: { Authorization: `Bearer ${token}` },
    }).then(r => r.json()),

    moderateListing: (token, id, action) => fetch(`${API_URL}/admin/listings/${id}/moderate`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action }),
    }).then(r => r.json()),

    resolveDispute: (token, id, data) => fetch(`${API_URL}/admin/disputes/${id}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(data),
    }).then(r => r.json()),

    getLogs: (token) => fetch(`${API_URL}/admin/logs`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
    }).then(r => r.json()),

    clearLogs: (token) => fetch(`${API_URL}/admin/logs`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
    }).then(r => r.json()),

    // ─── Notifications ─────
    getNotifications: (token) => fetch(`${API_URL}/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store"
    }).then(r => r.json()),

    markNotificationRead: (token, id) => fetch(`${API_URL}/notifications/${id}/read`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
    }).then(r => r.json()),

    markAllRead: (token) => fetch(`${API_URL}/notifications/read-all`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
    }).then(r => r.json()),
};

export default api;
