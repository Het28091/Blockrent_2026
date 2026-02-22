import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { ethers } from "ethers";
import api from "../services/api";

const AuthContext = createContext();

// Manually construct EIP-4361 SIWE message string
// This avoids using the `siwe` library in the browser (which has Buffer/parsing issues)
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

export function AuthProvider({ children }) {
    const [account, setAccount] = useState(null);
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(localStorage.getItem("blockrent_token"));
    const [loading, setLoading] = useState(true);

    // Check if wallet is already connected
    useEffect(() => {
        async function init() {
            if (window.ethereum && token) {
                try {
                    const accounts = await window.ethereum.request({ method: "eth_accounts" });
                    if (accounts.length > 0) {
                        setAccount(accounts[0].toLowerCase());
                        const profile = await api.getProfile(token);
                        if (!profile.error) setUser(profile);
                    }
                } catch (err) {
                    console.error("Init error:", err);
                }
            }
            setLoading(false);
        }
        init();
    }, []);

    // Listen for account changes
    useEffect(() => {
        if (window.ethereum) {
            window.ethereum.on("accountsChanged", (accounts) => {
                if (accounts.length === 0) {
                    disconnect();
                } else {
                    setAccount(accounts[0].toLowerCase());
                    // Re-auth needed when switching accounts
                    setToken(null);
                    setUser(null);
                    localStorage.removeItem("blockrent_token");
                }
            });
        }
    }, []);

    const connectWallet = useCallback(async () => {
        if (!window.ethereum) {
            throw new Error("MetaMask not installed!");
        }

        const accounts = await window.ethereum.request({
            method: "eth_requestAccounts",
        });

        const address = accounts[0].toLowerCase();
        setAccount(address);
        return address;
    }, []);

    const signIn = useCallback(async (address) => {
        try {
            const walletAddress = address || account;
            if (!walletAddress) throw new Error("No wallet connected");

            // 1. Get nonce
            const { nonce } = await api.getNonce(walletAddress);

            // 2. Create SIWE message string (no library needed)
            const provider = new ethers.providers.Web3Provider(window.ethereum);
            const signer = provider.getSigner();
            const chainId = (await provider.getNetwork()).chainId;

            const message = createSiweMessage({
                domain: window.location.host,
                address: ethers.utils.getAddress(walletAddress),
                statement: "Sign in to Blockrent",
                uri: window.location.origin,
                version: "1",
                chainId,
                nonce,
            });

            // 3. Sign
            const signature = await signer.signMessage(message);

            // 4. Verify with backend
            const result = await api.verify({ message, signature });
            if (result.error) throw new Error(result.error);

            setToken(result.token);
            setUser(result.user);
            localStorage.setItem("blockrent_token", result.token);

            return result;
        } catch (error) {
            console.error("Sign in error:", error);
            throw error;
        }
    }, [account]);

    const disconnect = useCallback(() => {
        setAccount(null);
        setUser(null);
        setToken(null);
        localStorage.removeItem("blockrent_token");
    }, []);

    const value = {
        account,
        user,
        token,
        loading,
        isAuthenticated: !!token && !!user,
        isAdmin: user?.role === "admin",
        connectWallet,
        signIn,
        disconnect,
        setUser,
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) throw new Error("useAuth must be inside AuthProvider");
    return context;
}
