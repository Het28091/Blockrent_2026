// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IBlockrentEscrow {
    function createEscrow(
        uint256 listingId,
        address seller,
        uint256 price,
        bool isRental
    ) external payable returns (uint256);
}

contract BlockrentMarketplace is Ownable, ReentrancyGuard {
    // ─── State ───────────────────────────────
    uint256 private _listingIdCounter;
    IBlockrentEscrow public escrowContract;

    enum ListingType { SALE, RENTAL }
    enum ListingStatus { ACTIVE, SOLD, CANCELLED }

    struct Listing {
        uint256 id;
        address seller;
        string title;
        string description;
        uint256 price;
        uint256 deposit;
        string ipfsHash;
        ListingType listingType;
        ListingStatus status;
        uint256 createdAt;
    }

    mapping(uint256 => Listing) public listings;
    uint256[] public listingIds;

    // ─── Events ──────────────────────────────
    event ListingCreated(
        uint256 indexed id,
        address indexed seller,
        string title,
        uint256 price,
        uint256 deposit,
        string ipfsHash,
        uint8 listingType
    );

    event ListingSold(
        uint256 indexed id,
        address indexed buyer,
        uint256 escrowId
    );

    event ListingCancelled(uint256 indexed id);

    // ─── Constructor ─────────────────────────
    constructor() Ownable(msg.sender) {}

    // ─── Admin ───────────────────────────────
    function setEscrowContract(address _escrow) external onlyOwner {
        escrowContract = IBlockrentEscrow(_escrow);
    }

    // ─── Listings ────────────────────────────
    function createListing(
        string calldata _title,
        string calldata _description,
        uint256 _price,
        uint256 _deposit,
        string calldata _ipfsHash,
        ListingType _listingType
    ) external returns (uint256) {
        require(_price > 0, "Price must be > 0");
        require(bytes(_title).length > 0, "Title required");

        _listingIdCounter++;
        uint256 newId = _listingIdCounter;

        listings[newId] = Listing({
            id: newId,
            seller: msg.sender,
            title: _title,
            description: _description,
            price: _price,
            deposit: _deposit,
            ipfsHash: _ipfsHash,
            listingType: _listingType,
            status: ListingStatus.ACTIVE,
            createdAt: block.timestamp
        });

        listingIds.push(newId);

        emit ListingCreated(
            newId,
            msg.sender,
            _title,
            _price,
            _deposit,
            _ipfsHash,
            uint8(_listingType)
        );

        return newId;
    }

    function buyListing(uint256 _listingId) external payable nonReentrant {
        Listing storage listing = listings[_listingId];
        require(listing.id != 0, "Listing not found");
        require(listing.status == ListingStatus.ACTIVE, "Not active");
        require(msg.sender != listing.seller, "Cannot buy own listing");
        require(msg.value >= listing.price, "Insufficient payment");
        require(address(escrowContract) != address(0), "Escrow not set");

        listing.status = ListingStatus.SOLD;

        // CRITICAL FIX: Ensure the exact correct msg.value is forwarded to the Escrow contract
        bool isRental = listing.listingType == ListingType.RENTAL;
        uint256 escrowId = escrowContract.createEscrow{value: msg.value}(
            _listingId,
            listing.seller,
            listing.price,
            isRental
        );

        emit ListingSold(_listingId, msg.sender, escrowId);
    }

    function cancelListing(uint256 _listingId) external {
        Listing storage listing = listings[_listingId];
        require(listing.id != 0, "Listing not found");
        require(listing.seller == msg.sender || owner() == msg.sender, "Not authorized");
        require(listing.status == ListingStatus.ACTIVE, "Not active");

        listing.status = ListingStatus.CANCELLED;
        emit ListingCancelled(_listingId);
    }

    // ─── Views ───────────────────────────────
    function getListing(uint256 _id) external view returns (Listing memory) {
        return listings[_id];
    }

    function getListingCount() external view returns (uint256) {
        return _listingIdCounter;
    }

    function getActiveListings() external view returns (Listing[] memory) {
        uint256 activeCount = 0;
        for (uint256 i = 0; i < listingIds.length; i++) {
            if (listings[listingIds[i]].status == ListingStatus.ACTIVE) {
                activeCount++;
            }
        }

        Listing[] memory active = new Listing[](activeCount);
        uint256 idx = 0;
        for (uint256 i = 0; i < listingIds.length; i++) {
            if (listings[listingIds[i]].status == ListingStatus.ACTIVE) {
                active[idx] = listings[listingIds[i]];
                idx++;
            }
        }
        return active;
    }
}
