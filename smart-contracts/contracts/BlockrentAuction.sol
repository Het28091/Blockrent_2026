// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract BlockrentAuction is Ownable, ReentrancyGuard {
    // ─── State ───────────────────────────────
    uint256 private _auctionIdCounter;
    uint256 public constant DEFAULT_DURATION = 7 days;

    enum AuctionStatus { ACTIVE, ENDED, CANCELLED }

    struct Auction {
        uint256 id;
        address seller;
        string title;
        string ipfsHash;
        uint256 minPrice;
        uint256 highestBid;
        address highestBidder;
        uint256 startTime;
        uint256 endTime;
        AuctionStatus status;
    }

    mapping(uint256 => Auction) public auctions;
    uint256[] public auctionIds;

    // Track pending withdrawals for outbid bidders
    mapping(uint256 => mapping(address => uint256)) public pendingReturns;

    // ─── Events ──────────────────────────────
    event AuctionCreated(
        uint256 indexed id,
        address indexed seller,
        string title,
        uint256 minPrice,
        uint256 endTime,
        string ipfsHash
    );

    event BidPlaced(
        uint256 indexed auctionId,
        address indexed bidder,
        uint256 amount
    );

    event AuctionEnded(
        uint256 indexed id,
        address indexed winner,
        uint256 amount
    );

    event AuctionCancelled(uint256 indexed id);

    // ─── Constructor ─────────────────────────
    constructor() Ownable(msg.sender) {}

    // ─── Core ────────────────────────────────
    function createAuction(
        string calldata _title,
        uint256 _minPrice,
        uint256 _duration,
        string calldata _ipfsHash
    ) external returns (uint256) {
        require(_minPrice > 0, "Min price must be > 0");
        require(bytes(_title).length > 0, "Title required");

        uint256 duration = _duration > 0 ? _duration : DEFAULT_DURATION;

        _auctionIdCounter++;
        uint256 newId = _auctionIdCounter;

        auctions[newId] = Auction({
            id: newId,
            seller: msg.sender,
            title: _title,
            ipfsHash: _ipfsHash,
            minPrice: _minPrice,
            highestBid: 0,
            highestBidder: address(0),
            startTime: block.timestamp,
            endTime: block.timestamp + duration,
            status: AuctionStatus.ACTIVE
        });

        auctionIds.push(newId);

        emit AuctionCreated(newId, msg.sender, _title, _minPrice, block.timestamp + duration, _ipfsHash);
        return newId;
    }

    function placeBid(uint256 _auctionId) external payable nonReentrant {
        Auction storage auction = auctions[_auctionId];
        require(auction.id != 0, "Auction not found");
        require(auction.status == AuctionStatus.ACTIVE, "Not active");
        require(block.timestamp < auction.endTime, "Auction ended");
        require(msg.sender != auction.seller, "Cannot bid on own auction");
        require(msg.value > auction.highestBid, "Bid too low");
        require(msg.value >= auction.minPrice, "Below min price");

        // Refund previous highest bidder via pending withdrawals
        if (auction.highestBidder != address(0)) {
            pendingReturns[_auctionId][auction.highestBidder] += auction.highestBid;
        }

        auction.highestBid = msg.value;
        auction.highestBidder = msg.sender;

        emit BidPlaced(_auctionId, msg.sender, msg.value);
    }

    function withdraw(uint256 _auctionId) external nonReentrant {
        uint256 amount = pendingReturns[_auctionId][msg.sender];
        require(amount > 0, "Nothing to withdraw");

        pendingReturns[_auctionId][msg.sender] = 0;

        (bool success, ) = payable(msg.sender).call{value: amount}("");
        require(success, "Withdrawal failed");
    }

    function endAuction(uint256 _auctionId) external nonReentrant {
        Auction storage auction = auctions[_auctionId];
        require(auction.id != 0, "Auction not found");
        require(auction.status == AuctionStatus.ACTIVE, "Not active");
        require(block.timestamp >= auction.endTime, "Not ended yet");

        auction.status = AuctionStatus.ENDED;

        if (auction.highestBidder != address(0)) {
            // Transfer funds to seller
            (bool success, ) = payable(auction.seller).call{value: auction.highestBid}("");
            require(success, "Payment failed");
        }

        emit AuctionEnded(_auctionId, auction.highestBidder, auction.highestBid);
    }

    function cancelAuction(uint256 _auctionId) external {
        Auction storage auction = auctions[_auctionId];
        require(auction.id != 0, "Auction not found");
        require(auction.seller == msg.sender || owner() == msg.sender, "Not authorized");
        require(auction.status == AuctionStatus.ACTIVE, "Not active");
        require(auction.highestBidder == address(0), "Has bids, cannot cancel");

        auction.status = AuctionStatus.CANCELLED;
        emit AuctionCancelled(_auctionId);
    }

    // ─── Views ───────────────────────────────
    function getAuction(uint256 _id) external view returns (Auction memory) {
        return auctions[_id];
    }

    function getAuctionCount() external view returns (uint256) {
        return _auctionIdCounter;
    }

    function getActiveAuctions() external view returns (Auction[] memory) {
        uint256 activeCount = 0;
        for (uint256 i = 0; i < auctionIds.length; i++) {
            if (auctions[auctionIds[i]].status == AuctionStatus.ACTIVE) {
                activeCount++;
            }
        }

        Auction[] memory active = new Auction[](activeCount);
        uint256 idx = 0;
        for (uint256 i = 0; i < auctionIds.length; i++) {
            if (auctions[auctionIds[i]].status == AuctionStatus.ACTIVE) {
                active[idx] = auctions[auctionIds[i]];
                idx++;
            }
        }
        return active;
    }
}
