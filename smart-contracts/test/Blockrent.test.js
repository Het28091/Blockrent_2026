const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Blockrent Smart Contracts", function () {
    let marketplace, escrow, auction, fractional;
    let owner, seller, buyer, bidder1, bidder2, admin;

    beforeEach(async function () {
        [owner, seller, buyer, bidder1, bidder2, admin] = await ethers.getSigners();

        // Deploy Escrow
        const Escrow = await ethers.getContractFactory("BlockrentEscrow");
        escrow = await Escrow.deploy();
        await escrow.waitForDeployment();

        // Deploy Marketplace and link Escrow
        const Marketplace = await ethers.getContractFactory("BlockrentMarketplace");
        marketplace = await Marketplace.deploy();
        await marketplace.waitForDeployment();
        await marketplace.setEscrowContract(await escrow.getAddress());

        // Deploy Auction
        const Auction = await ethers.getContractFactory("BlockrentAuction");
        auction = await Auction.deploy();
        await auction.waitForDeployment();

        // Deploy Fractional
        const Fractional = await ethers.getContractFactory("BlockrentFractional");
        fractional = await Fractional.deploy();
        await fractional.waitForDeployment();
    });

    // ─── MARKETPLACE ─────────────────────────────
    describe("Marketplace", function () {
        it("should create a listing", async function () {
            const tx = await marketplace.connect(seller).createListing(
                "Test Item",
                "A test item description",
                ethers.parseEther("1.0"),
                "QmTestHash123",
                0 // SALE
            );
            const receipt = await tx.wait();

            const listing = await marketplace.getListing(1);
            expect(listing.title).to.equal("Test Item");
            expect(listing.seller).to.equal(seller.address);
            expect(listing.price).to.equal(ethers.parseEther("1.0"));
            expect(listing.status).to.equal(0); // ACTIVE
        });

        it("should buy a listing via escrow", async function () {
            // Create listing
            await marketplace.connect(seller).createListing(
                "Buyable Item",
                "Description",
                ethers.parseEther("1.0"),
                "QmHash",
                0
            );

            // Buy it
            await marketplace.connect(buyer).buyListing(1, {
                value: ethers.parseEther("1.0"),
            });

            const listing = await marketplace.getListing(1);
            expect(listing.status).to.equal(1); // SOLD
        });

        it("should not allow buying own listing", async function () {
            await marketplace.connect(seller).createListing(
                "My Item",
                "Desc",
                ethers.parseEther("1.0"),
                "QmHash",
                0
            );

            await expect(
                marketplace.connect(seller).buyListing(1, { value: ethers.parseEther("1.0") })
            ).to.be.revertedWith("Cannot buy own listing");
        });

        it("should cancel a listing", async function () {
            await marketplace.connect(seller).createListing(
                "Cancel Me",
                "Desc",
                ethers.parseEther("1.0"),
                "QmHash",
                0
            );

            await marketplace.connect(seller).cancelListing(1);
            const listing = await marketplace.getListing(1);
            expect(listing.status).to.equal(2); // CANCELLED
        });
    });

    // ─── ESCROW ──────────────────────────────────
    describe("Escrow", function () {
        beforeEach(async function () {
            await marketplace.connect(seller).createListing(
                "Escrow Item",
                "Description",
                ethers.parseEther("1.0"),
                "QmHash",
                0
            );
            await marketplace.connect(buyer).buyListing(1, {
                value: ethers.parseEther("1.5"), // 1 ETH price + 0.5 ETH security deposit
            });
        });

        it("should create an escrow on purchase", async function () {
            const esc = await escrow.getEscrow(1);
            expect(esc.buyer).to.equal(buyer.address);
            expect(esc.seller).to.equal(seller.address);
            expect(esc.amount).to.equal(ethers.parseEther("1.0"));
            expect(esc.securityDeposit).to.equal(ethers.parseEther("0.5"));
            expect(esc.status).to.equal(0); // ACTIVE
        });

        it("should release funds on confirmReceipt", async function () {
            const sellerBalBefore = await ethers.provider.getBalance(seller.address);
            await escrow.connect(buyer).confirmReceipt(1);

            const esc = await escrow.getEscrow(1);
            expect(esc.status).to.equal(1); // RELEASED

            const sellerBalAfter = await ethers.provider.getBalance(seller.address);
            expect(sellerBalAfter).to.be.gt(sellerBalBefore);
        });

        it("should allow buyer to dispute", async function () {
            await escrow.connect(buyer).disputeEscrow(1, "Item not as described");
            const esc = await escrow.getEscrow(1);
            expect(esc.status).to.equal(2); // DISPUTED
            expect(esc.disputeReason).to.equal("Item not as described");
        });

        it("should allow admin to resolve dispute", async function () {
            await escrow.connect(buyer).disputeEscrow(1, "Broken item");
            await escrow.connect(owner).resolveDispute(1, 70); // 70% to buyer

            const esc = await escrow.getEscrow(1);
            expect(esc.status).to.equal(3); // RESOLVED
        });
    });

    // ─── AUCTION ─────────────────────────────────
    describe("Auction", function () {
        it("should create an auction", async function () {
            await auction.connect(seller).createAuction(
                "Auction Item",
                ethers.parseEther("0.5"),
                3600, // 1 hour
                "QmAuctionHash"
            );

            const auc = await auction.getAuction(1);
            expect(auc.seller).to.equal(seller.address);
            expect(auc.minPrice).to.equal(ethers.parseEther("0.5"));
            expect(auc.status).to.equal(0); // ACTIVE
        });

        it("should accept bids and track highest bidder", async function () {
            await auction.connect(seller).createAuction(
                "Bid Item",
                ethers.parseEther("0.5"),
                3600,
                "QmHash"
            );

            await auction.connect(bidder1).placeBid(1, { value: ethers.parseEther("0.5") });
            let auc = await auction.getAuction(1);
            expect(auc.highestBidder).to.equal(bidder1.address);

            await auction.connect(bidder2).placeBid(1, { value: ethers.parseEther("1.0") });
            auc = await auction.getAuction(1);
            expect(auc.highestBidder).to.equal(bidder2.address);
        });

        it("should allow outbid users to withdraw", async function () {
            await auction.connect(seller).createAuction(
                "Withdraw Test",
                ethers.parseEther("0.5"),
                3600,
                "QmHash"
            );

            await auction.connect(bidder1).placeBid(1, { value: ethers.parseEther("0.5") });
            await auction.connect(bidder2).placeBid(1, { value: ethers.parseEther("1.0") });

            // bidder1 should be able to withdraw
            const pending = await auction.pendingReturns(1, bidder1.address);
            expect(pending).to.equal(ethers.parseEther("0.5"));
        });

        it("should end auction and pay seller", async function () {
            await auction.connect(seller).createAuction(
                "End Test",
                ethers.parseEther("0.5"),
                10, // 10 seconds
                "QmHash"
            );

            await auction.connect(bidder1).placeBid(1, { value: ethers.parseEther("1.0") });

            // Fast-forward time past auction end
            await ethers.provider.send("evm_increaseTime", [15]);
            await ethers.provider.send("evm_mine");

            const sellerBalBefore = await ethers.provider.getBalance(seller.address);
            await auction.endAuction(1);

            const auc = await auction.getAuction(1);
            expect(auc.status).to.equal(1); // ENDED

            const sellerBalAfter = await ethers.provider.getBalance(seller.address);
            expect(sellerBalAfter).to.be.gt(sellerBalBefore);
        });
    });

    // ─── FRACTIONAL ──────────────────────────────
    describe("Fractional", function () {
        it("should tokenize an asset", async function () {
            await fractional.connect(seller).tokenizeAsset(
                "Luxury Watch",
                100,
                ethers.parseEther("0.1"),
                "QmFracHash"
            );

            const asset = await fractional.getAsset(1);
            expect(asset.creator).to.equal(seller.address);
            expect(asset.totalShares).to.equal(100);
            expect(asset.availableShares).to.equal(100);

            // Contract should hold all shares
            const balance = await fractional.balanceOf(await fractional.getAddress(), 1);
            expect(balance).to.equal(100);
        });

        it("should allow buying shares", async function () {
            await fractional.connect(seller).tokenizeAsset(
                "Art Piece",
                100,
                ethers.parseEther("0.1"),
                "QmHash"
            );

            await fractional.connect(buyer).buyShares(1, 10, {
                value: ethers.parseEther("1.0"), // 10 * 0.1 ETH
            });

            const buyerBal = await fractional.balanceOf(buyer.address, 1);
            expect(buyerBal).to.equal(10);

            const asset = await fractional.getAsset(1);
            expect(asset.availableShares).to.equal(90);
        });
    });
});
