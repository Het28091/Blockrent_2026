/**
 * Blockchain Event Sync Service
 * 
 * Listens to on-chain events from Blockrent smart contracts
 * (Marketplace, Escrow, Auction) and syncs them to the MySQL database.
 * Also emits real-time notifications via Socket.io.
 */

const { ethers } = require("ethers");
const path = require("path");
const fs = require("fs");
const { Listing, Escrow, Auction, Notification, TransactionLog } = require("../models");

let provider;
let contracts = {};

function loadContracts() {
    try {
        const contractsPath = path.join(__dirname, "..", "..", "..", "shared", "contracts.json");
        if (!fs.existsSync(contractsPath)) {
            console.log("shared/contracts.json not found. Deploy contracts first.");
            return false;
        }

        const data = JSON.parse(fs.readFileSync(contractsPath, "utf-8"));
        provider = new ethers.providers.JsonRpcProvider(process.env.RPC_URL || "http://127.0.0.1:8545");

        if (data.marketplace.address) {
            contracts.marketplace = new ethers.Contract(
                data.marketplace.address,
                data.marketplace.abi,
                provider
            );
        }
        if (data.escrow.address) {
            contracts.escrow = new ethers.Contract(
                data.escrow.address,
                data.escrow.abi,
                provider
            );
        }
        if (data.auction.address) {
            contracts.auction = new ethers.Contract(
                data.auction.address,
                data.auction.abi,
                provider
            );
        }
        if (data.fractional.address) {
            contracts.fractional = new ethers.Contract(
                data.fractional.address,
                data.fractional.abi,
                provider
            );
        }

        return true;
    } catch (error) {
        console.error("Failed to load contracts:", error.message);
        return false;
    }
}

async function createNotification(io, walletAddress, type, title, message, metadata = {}) {
    try {
        const notification = await Notification.create({
            walletAddress: walletAddress.toLowerCase(),
            type,
            title,
            message,
            metadata,
        });

        if (io) {
            io.to(walletAddress.toLowerCase()).emit("notification", {
                id: notification.id,
                type,
                title,
                message,
                metadata,
                createdAt: notification.createdAt,
            });
        }
    } catch (err) {
        console.error("Notification error:", err.message);
    }
}

function startSync(io) {
    if (!loadContracts()) {
        console.log("Blockchain sync skipped — contracts not deployed.");
        return;
    }

    console.log("Starting blockchain event listeners...");

    // ─── Marketplace Events ───
    if (contracts.marketplace) {
        contracts.marketplace.on("ListingCreated", async (id, seller, title, price, deposit, ipfsHash, listingType) => {
            try {
                // Sync listing to database

                await Listing.upsert({
                    onChainId: id.toNumber(),
                    seller: seller.toLowerCase(),
                    title: title,
                    price: price.toString(),
                    deposit: deposit.toString(),
                    ipfsHash: ipfsHash,
                    listingType: listingType === 0 ? "sale" : "rental",
                    status: "active",
                });

                await TransactionLog.create({
                    action: "listing_created",
                    walletAddress: seller.toLowerCase(),
                    details: `Created listing "${title}" for ${ethers.utils.formatEther(price)} ETH`,
                    metadata: { listingId: id.toNumber(), price: price.toString(), deposit: deposit.toString(), listingType: listingType === 0 ? "sale" : "rental" }
                });

                await createNotification(
                    io,
                    seller,
                    "listing_created",
                    "Listing Created",
                    `Your listing "${title}" is now live!`,
                    { listingId: id.toNumber() }
                );
            } catch (err) {
                console.error("Sync ListingCreated error:", err.message);
            }
        });

        contracts.marketplace.on("ListingSold", async (id, buyer, escrowId) => {
            try {
                // Update listing status in database

                const listing = await Listing.findOne({ where: { onChainId: id.toNumber() } });
                if (listing) {
                    listing.status = "sold";
                    await listing.save();

                    await TransactionLog.create({
                        action: "listing_sold",
                        walletAddress: buyer.toLowerCase(),
                        details: `Purchased listing "${listing.title}" from ${listing.seller}`,
                        metadata: { listingId: id.toNumber(), escrowId: escrowId.toNumber(), seller: listing.seller }
                    });

                    await createNotification(
                        io,
                        listing.seller,
                        "listing_sold",
                        "Item Sold!",
                        `Your listing "${listing.title}" has been purchased.`,
                        { listingId: id.toNumber(), buyer: buyer.toLowerCase() }
                    );

                    await createNotification(
                        io,
                        buyer,
                        "escrow_created",
                        "Purchase Made",
                        `You bought "${listing.title}". Funds are in escrow.`,
                        { listingId: id.toNumber(), escrowId: escrowId.toNumber() }
                    );
                }
            } catch (err) {
                console.error("Sync ListingSold error:", err.message);
            }
        });
    }

    // ─── Escrow Events ───
    if (contracts.escrow) {
        contracts.escrow.on("EscrowCreated", async (id, listingId, buyer, seller, amount, securityDeposit, isRental) => {
            try {
                // Sync escrow record to database

                await Escrow.upsert({
                    onChainId: id.toNumber(),
                    listingId: listingId.toNumber(),
                    buyer: buyer.toLowerCase(),
                    seller: seller.toLowerCase(),
                    amount: amount.toString(),
                    securityDeposit: securityDeposit.toString(),
                    status: "active",
                });

                await TransactionLog.create({
                    action: "escrow_created",
                    walletAddress: buyer.toLowerCase(),
                    details: `Escrow #${id.toNumber()} created for ${ethers.utils.formatEther(amount)} ETH`,
                    metadata: { escrowId: id.toNumber(), listingId: listingId.toNumber(), amount: amount.toString(), seller: seller.toLowerCase(), securityDeposit: securityDeposit.toString(), isRental }
                });
            } catch (err) {
                console.error("Sync EscrowCreated error:", err.message);
            }
        });

        contracts.escrow.on("EscrowReleased", async (id, seller, amount) => {
            try {
                // Mark escrow as released

                const escrow = await Escrow.findOne({ where: { onChainId: id.toNumber() } });
                if (escrow) {
                    escrow.status = "released";
                    await escrow.save();

                    const listing = await Listing.findOne({ where: { onChainId: escrow.listingId } });
                    if (listing) {
                        listing.status = "released";
                        await listing.save();
                    }

                    await TransactionLog.create({
                        action: "escrow_released",
                        walletAddress: seller.toLowerCase(),
                        details: `Escrow #${id.toNumber()} released. Seller received ${ethers.utils.formatEther(amount)} ETH`,
                        metadata: { escrowId: id.toNumber(), amount: amount.toString(), buyer: escrow.buyer }
                    });

                    await createNotification(
                        io,
                        seller,
                        "escrow_released",
                        "Payment Received",
                        `Escrow #${id} released — you've received ${ethers.utils.formatEther(amount)} ETH.`,
                        { escrowId: id.toNumber() }
                    );
                }
            } catch (err) {
                console.error("Sync EscrowReleased error:", err.message);
            }
        });

        contracts.escrow.on("EscrowRentalStarted", async (id, firstMonthRent) => {
            try {
                // Transition escrow to rental_ongoing

                const escrow = await Escrow.findOne({ where: { onChainId: id.toNumber() } });
                if (escrow) {
                    escrow.status = "rental_ongoing";
                    await escrow.save();

                    const listing = await Listing.findOne({ where: { onChainId: escrow.listingId } });
                    if (listing) {
                        listing.status = "rental_ongoing";
                        await listing.save();
                    }

                    await TransactionLog.create({
                        action: "escrow_rental_started",
                        walletAddress: escrow.seller,
                        details: `Rental #${id.toNumber()} started. Seller received 1st month rent of ${ethers.utils.formatEther(firstMonthRent)} ETH`,
                        metadata: { escrowId: id.toNumber(), amount: firstMonthRent.toString(), buyer: escrow.buyer }
                    });

                    await createNotification(
                        io,
                        escrow.seller,
                        "escrow_rental_started",
                        "Rental Started",
                        `The buyer of listing #${escrow.listingId} confirmed receipt! You have been sent ${ethers.utils.formatEther(firstMonthRent)} ETH.`,
                        { escrowId: id.toNumber() }
                    );
                }
            } catch (err) {
                console.error("Sync EscrowRentalStarted error:", err.message);
            }
        });

        contracts.escrow.on("EscrowReturnPending", async (id, extraRentPaid) => {
            try {
                // Transition escrow to return_pending

                const escrow = await Escrow.findOne({ where: { onChainId: id.toNumber() } });
                if (escrow) {
                    escrow.status = "return_pending";
                    await escrow.save();

                    const listing = await Listing.findOne({ where: { onChainId: escrow.listingId } });
                    if (listing) {
                        listing.status = "return_pending";
                        await listing.save();
                    }

                    await TransactionLog.create({
                        action: "escrow_return_pending",
                        walletAddress: escrow.buyer,
                        details: `Buyer initiated return for #${id.toNumber()}. Extra rent paid: ${ethers.utils.formatEther(extraRentPaid)} ETH`,
                        metadata: { escrowId: id.toNumber(), extraRentPaid: extraRentPaid.toString() }
                    });

                    // Notify seller to confirm return
                    await createNotification(
                        io,
                        escrow.seller,
                        "escrow_return_pending",
                        "Return Pending",
                        `The buyer of listing #${escrow.listingId} has initiated a return. Please confirm receipt to release the deposit.`,
                        { escrowId: id.toNumber() }
                    );
                }
            } catch (err) {
                console.error("Sync EscrowReturnPending error:", err.message);
            }
        });

        contracts.escrow.on("EscrowDisputed", async (id, reason) => {
            try {
                // Mark escrow as disputed

                const escrow = await Escrow.findOne({ where: { onChainId: id.toNumber() } });
                if (escrow) {
                    escrow.status = "disputed";
                    escrow.disputeReason = reason;
                    await escrow.save();

                    const listing = await Listing.findOne({ where: { onChainId: escrow.listingId } });
                    if (listing) {
                        listing.status = "disputed";
                        await listing.save();
                    }

                    await TransactionLog.create({
                        action: "escrow_disputed",
                        walletAddress: escrow.buyer,
                        details: `Escrow #${id.toNumber()} disputed. Reason: ${reason}`,
                        metadata: { escrowId: id.toNumber(), reason }
                    });
                }
            } catch (err) {
                console.error("Sync EscrowDisputed error:", err.message);
            }
        });
    }

    // ─── Auction Events ───
    if (contracts.auction) {
        contracts.auction.on("AuctionCreated", async (id, seller, title, minPrice, endTime, ipfsHash) => {
            try {
                // Sync auction to database

                await Auction.upsert({
                    onChainId: id.toNumber(),
                    seller: seller.toLowerCase(),
                    title: title,
                    minPrice: minPrice.toString(),
                    ipfsHash: ipfsHash,
                    endTime: new Date(endTime.toNumber() * 1000),
                    status: "active",
                });

                await TransactionLog.create({
                    action: "auction_created",
                    walletAddress: seller.toLowerCase(),
                    details: `Created auction "${title}" starting at ${ethers.utils.formatEther(minPrice)} ETH`,
                    metadata: { auctionId: id.toNumber(), minPrice: minPrice.toString() }
                });

                await createNotification(
                    io,
                    seller,
                    "listing_created",
                    "Auction Created",
                    `Your auction "${title}" is now live!`,
                    { auctionId: id.toNumber() }
                );
            } catch (err) {
                console.error("Sync AuctionCreated error:", err.message);
            }
        });

        contracts.auction.on("BidPlaced", async (auctionId, bidder, amount) => {
            try {
                // Update highest bid and notify previous bidder

                const auction = await Auction.findOne({ where: { onChainId: auctionId.toNumber() } });
                if (auction) {
                    // Notify previous highest bidder they've been outbid
                    if (auction.highestBidder && auction.highestBidder !== bidder.toLowerCase()) {
                        await createNotification(
                            io,
                            auction.highestBidder,
                            "auction_outbid",
                            "Outbid!",
                            `You've been outbid on "${auction.title}".`,
                            { auctionId: auctionId.toNumber() }
                        );
                    }

                    auction.highestBid = amount.toString();
                    auction.highestBidder = bidder.toLowerCase();
                    await auction.save();

                    await TransactionLog.create({
                        action: "bid_placed",
                        walletAddress: bidder.toLowerCase(),
                        details: `Bid ${ethers.utils.formatEther(amount)} ETH on auction "${auction.title}"`,
                        metadata: { auctionId: auctionId.toNumber(), amount: amount.toString() }
                    });
                }
            } catch (err) {
                console.error("Sync BidPlaced error:", err.message);
            }
        });

        contracts.auction.on("AuctionEnded", async (id, winner, amount) => {
            try {
                // Mark auction as ended and notify participants

                const auction = await Auction.findOne({ where: { onChainId: id.toNumber() } });
                if (auction) {
                    auction.status = "ended";
                    await auction.save();

                    await TransactionLog.create({
                        action: "auction_ended",
                        walletAddress: winner !== ethers.constants.AddressZero ? winner.toLowerCase() : auction.seller,
                        details: winner !== ethers.constants.AddressZero
                            ? `Auction "${auction.title}" won by ${winner} for ${ethers.utils.formatEther(amount)} ETH`
                            : `Auction "${auction.title}" ended with no bids.`,
                        metadata: { auctionId: id.toNumber(), winner, amount: amount.toString() }
                    });

                    if (winner !== ethers.constants.AddressZero) {
                        await createNotification(
                            io,
                            winner,
                            "auction_ended",
                            "You Won!",
                            `You won the auction for "${auction.title}"!`,
                            { auctionId: id.toNumber(), amount: amount.toString() }
                        );
                    }

                    await createNotification(
                        io,
                        auction.seller,
                        "auction_ended",
                        "Auction Ended",
                        `Your auction "${auction.title}" has ended.`,
                        { auctionId: id.toNumber() }
                    );
                }
            } catch (err) {
                console.error("Sync AuctionEnded error:", err.message);
            }
        });
    }

    console.log("Blockchain sync active");
}

module.exports = { startSync };
