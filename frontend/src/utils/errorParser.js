/**
 * Blockchain Error Parser
 * 
 * Converts raw Solidity/EVM revert messages into clean, user-friendly text.
 * Handles common patterns like "VM Exception... reverted with reason string '...'"
 */

/**
 * Extracts a user-friendly error message from a blockchain transaction error.
 * @param {Error} error - The error object from ethers.js
 * @param {string} fallback - Fallback message if parsing fails
 * @returns {string} A clean, user-friendly error message
 */
export function parseBlockchainError(error, fallback = "Transaction failed. Please try again.") {
    // User rejected the transaction in their wallet
    if (error?.code === "ACTION_REJECTED" || error?.message?.includes("user rejected transaction")) {
        return "Transaction was rejected by the user.";
    }

    // Extract the reason string from Solidity revert messages
    const raw = error?.reason || error?.message || "";

    // Pattern: "reverted with reason string 'Actual reason here'"
    const reasonMatch = raw.match(/reverted with reason string '([^']+)'/);
    if (reasonMatch) {
        return reasonMatch[1]; // e.g. "Below min price" → "Below min price"
    }

    // Pattern: "execution reverted: Actual reason here"
    const execMatch = raw.match(/execution reverted:\s*(.+)/);
    if (execMatch) {
        return execMatch[1].trim();
    }

    // If error.reason is a clean short string (no "VM Exception" noise), use it directly
    if (error?.reason && !error.reason.includes("VM Exception")) {
        return error.reason;
    }

    return fallback;
}
