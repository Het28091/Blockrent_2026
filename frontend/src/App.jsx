import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ContractProvider } from "./context/ContractContext";
import Navbar from "./components/Navbar";
import Marketplace from "./pages/Marketplace";
import Auctions from "./pages/Auctions";
import CreateListing from "./pages/CreateListing";
import ListingDetail from "./pages/ListingDetail";
import Dashboard from "./pages/Dashboard";
import CreateAuction from "./pages/CreateAuction";
import AuctionDetail from "./pages/AuctionDetail";
import AdminPanel from "./pages/AdminPanel";
import Profile from "./pages/Profile";
import PiiConsentModal from "./components/PiiConsentModal";
import "./index.css";

function AppContent() {
  const { user, token, setUser } = useAuth();

  return (
    <div className="app-container">
      <Navbar />
      {user && !user.piiConsent && (
        <PiiConsentModal
          token={token}
          onComplete={(data) => setUser({ ...user, ...data, piiConsent: true })}
        />
      )}
      <main className="main-content">
        <Routes>
          <Route path="/" element={<Marketplace />} />
          <Route path="/auctions" element={<Auctions />} />
          <Route path="/create" element={<CreateListing />} />
          <Route path="/listing/:id" element={<ListingDetail />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/create-auction" element={<CreateAuction />} />
          <Route path="/auction/:id" element={<AuctionDetail />} />
          <Route path="/admin" element={<AdminPanel />} />
          <Route path="/profile" element={<Profile />} />
        </Routes>
      </main>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ContractProvider>
          <AppContent />
        </ContractProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
