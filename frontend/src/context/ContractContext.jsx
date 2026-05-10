import { createContext, useContext, useState, useEffect } from "react";
import { ethers } from "ethers";
import contractsData from "../../../shared/contracts.json";
import { useAuth } from "./AuthContext";

const ContractContext = createContext();

function ContractProvider({ children }) {
    const { account } = useAuth();
    const [contracts, setContracts] = useState(null);
    const [provider, setProvider] = useState(null);
    const [signer, setSigner] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        async function init() {
            try {
                let ethProvider;
                let ethSigner;

                if (window.ethereum) {
                    ethProvider = new ethers.providers.Web3Provider(window.ethereum, "any");
                    const accounts = await window.ethereum.request({ method: "eth_accounts" });
                    if (accounts.length > 0) {
                        ethSigner = ethProvider.getSigner();
                    }
                } else {
                    ethProvider = new ethers.providers.JsonRpcProvider("http://127.0.0.1:8545");
                }

                setProvider(ethProvider);
                setSigner(ethSigner);

                const contractInstances = {};

                if (contractsData.marketplace?.address && contractsData.marketplace.address !== "") {
                    contractInstances.marketplace = new ethers.Contract(
                        contractsData.marketplace.address,
                        contractsData.marketplace.abi,
                        ethSigner || ethProvider
                    );
                }
                if (contractsData.escrow?.address && contractsData.escrow.address !== "") {
                    contractInstances.escrow = new ethers.Contract(
                        contractsData.escrow.address,
                        contractsData.escrow.abi,
                        ethSigner || ethProvider
                    );
                }
                if (contractsData.auction?.address && contractsData.auction.address !== "") {
                    contractInstances.auction = new ethers.Contract(
                        contractsData.auction.address,
                        contractsData.auction.abi,
                        ethSigner || ethProvider
                    );
                }
                if (contractsData.fractional?.address && contractsData.fractional.address !== "") {
                    contractInstances.fractional = new ethers.Contract(
                        contractsData.fractional.address,
                        contractsData.fractional.abi,
                        ethSigner || ethProvider
                    );
                }

                setContracts(contractInstances);
            } catch (err) {
                console.error("Contract init error:", err);
            }
            setLoading(false);
        }

        init();

        // Listeners for chain changes, account changes handled by AuthContext now
        if (window.ethereum) {
            const handleChainChanged = () => window.location.reload();
            window.ethereum.on("chainChanged", handleChainChanged);
            return () => window.ethereum.removeListener("chainChanged", handleChainChanged);
        }
    }, [account]);

    const value = { contracts, provider, signer, loading };

    return (
        <ContractContext.Provider value={value}>{children}</ContractContext.Provider>
    );
}

function useContracts() {
    const context = useContext(ContractContext);
    if (!context) throw new Error("useContracts must be inside ContractProvider");
    return context;
}

export { ContractProvider, useContracts };
