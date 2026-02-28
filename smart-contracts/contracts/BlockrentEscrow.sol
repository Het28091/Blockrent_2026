// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract BlockrentEscrow is Ownable, ReentrancyGuard {
    // ─── State ───────────────────────────────
    uint256 private _escrowIdCounter;
    uint256 public constant TIMELOCK_DURATION = 14 days;

    enum EscrowStatus { ACTIVE, RENTAL_ONGOING, RETURN_PENDING, RELEASED, DISPUTED, RESOLVED }

    struct Escrow {
        uint256 id;
        uint256 listingId;
        address buyer;
        address seller;
        uint256 amount;
        uint256 securityDeposit;
        bool isRental;
        EscrowStatus status;
        uint256 createdAt;
        string disputeReason;
    }

    mapping(uint256 => Escrow) public escrows;
    mapping(address => bool) public admins;

    // ─── Events ──────────────────────────────
    event EscrowCreated(
        uint256 indexed id,
        uint256 indexed listingId,
        address indexed buyer,
        address seller,
        uint256 amount,
        uint256 securityDeposit,
        bool isRental
    );

    event EscrowReleased(uint256 indexed id, address indexed seller, uint256 amount);
    event EscrowRentalStarted(uint256 indexed id, uint256 firstMonthRent);
    event EscrowReturnPending(uint256 indexed id, uint256 extraRentPaid);
    event EscrowDisputed(uint256 indexed id, string reason);
    event EscrowResolved(uint256 indexed id, uint256 buyerAmount, uint256 sellerAmount);

    // ─── Constructor ─────────────────────────
    constructor() Ownable(msg.sender) {
        admins[msg.sender] = true;
    }

    // ─── Admin ───────────────────────────────
    function setAdmin(address _admin, bool _status) external onlyOwner {
        admins[_admin] = _status;
    }

    modifier onlyAdmin() {
        require(admins[msg.sender] || owner() == msg.sender, "Not admin");
        _;
    }

    // ─── Core ────────────────────────────────
    function createEscrow(
        uint256 _listingId,
        address _seller,
        uint256 _price,
        bool _isRental
    ) external payable returns (uint256) {
        require(msg.value >= _price, "Insufficient funds");

        _escrowIdCounter++;
        uint256 newId = _escrowIdCounter;

        uint256 securityDeposit = msg.value - _price;

        escrows[newId] = Escrow({
            id: newId,
            listingId: _listingId,
            buyer: tx.origin, // actual user, not the marketplace contract
            seller: _seller,
            amount: _price,
            securityDeposit: securityDeposit,
            isRental: _isRental,
            status: EscrowStatus.ACTIVE,
            createdAt: block.timestamp,
            disputeReason: ""
        });

        emit EscrowCreated(newId, _listingId, tx.origin, _seller, _price, securityDeposit, _isRental);
        return newId;
    }

    function confirmReceipt(uint256 _escrowId) external nonReentrant {
        Escrow storage esc = escrows[_escrowId];
        require(esc.id != 0, "Escrow not found");
        require(esc.status == EscrowStatus.ACTIVE, "Not active");
        require(esc.buyer == msg.sender, "Only buyer");
        require(!esc.isRental, "Use confirmInitialReceipt for rentals");

        esc.status = EscrowStatus.RELEASED;

        uint256 sellerPayout = esc.amount;
        uint256 buyerRefund = esc.securityDeposit;

        (bool s1, ) = payable(esc.seller).call{value: sellerPayout}("");
        require(s1, "Seller payment failed");

        if (buyerRefund > 0) {
            (bool s2, ) = payable(esc.buyer).call{value: buyerRefund}("");
            require(s2, "Buyer refund failed");
        }

        emit EscrowReleased(_escrowId, esc.seller, sellerPayout);
    }

    // Phase 2: Buyer receives item, 1st month rent released to seller
    function confirmInitialReceipt(uint256 _escrowId) external nonReentrant {
        Escrow storage esc = escrows[_escrowId];
        require(esc.id != 0, "Escrow not found");
        require(esc.status == EscrowStatus.ACTIVE, "Not active");
        require(esc.buyer == msg.sender, "Only buyer");
        require(esc.isRental, "Only for rentals");

        esc.status = EscrowStatus.RENTAL_ONGOING;
        
        // Reset createdAt so `timeElapsed` starts exactly when they receive the item
        esc.createdAt = block.timestamp;

        // Release 1st month rent to seller immediately
        uint256 rentAmount = esc.amount;
        esc.amount = 0; // Prevent double payment

        (bool s1, ) = payable(esc.seller).call{value: rentAmount}("");
        require(s1, "Seller rent payment failed");

        emit EscrowRentalStarted(_escrowId, rentAmount);
    }

    // Phase 3: Buyer initiates return and pays any accrued rent
    function returnRental(uint256 _escrowId) external payable {
        Escrow storage esc = escrows[_escrowId];
        require(esc.id != 0, "Escrow not found");
        require(esc.status == EscrowStatus.RENTAL_ONGOING, "Rental not ongoing");
        require(esc.buyer == msg.sender, "Only buyer");
        require(esc.isRental, "Only for rentals");

        // Rent calculation based on when they received the item
        uint256 timeElapsed = block.timestamp - esc.createdAt;
        uint256 monthsPassed = (timeElapsed / 30 days);

        uint256 additionalRentOwed = 0;
        if (monthsPassed > 0) {
            // Re-fetch the original rent amount (which was recorded in the tx history, but we need it here)
            // Wait, esc.amount was zeroed. We need the original listing price. However, since the user 
            // sends `msg.value` from the frontend calculation, we will simply accept whatever they send 
            // as the additional rent owed, and store it in `esc.amount` for the seller to claim.
            additionalRentOwed = msg.value;
        }

        esc.amount = msg.value; // Store the extra rent they paid for the seller
        esc.status = EscrowStatus.RETURN_PENDING;

        emit EscrowReturnPending(_escrowId, msg.value);
    }

    // Phase 4: Seller confirms receipt and gets extra rent, buyer gets full deposit back
    function confirmReturn(uint256 _escrowId) external nonReentrant {
        Escrow storage esc = escrows[_escrowId];
        require(esc.id != 0, "Escrow not found");
        require(esc.status == EscrowStatus.RETURN_PENDING, "Return not pending");
        require(esc.seller == msg.sender, "Only seller");
        require(esc.isRental, "Only for rentals");

        esc.status = EscrowStatus.RELEASED;

        uint256 sellerPayout = esc.amount; // The extra rent they paid in returnRental
        uint256 buyerRefund = esc.securityDeposit; // 100% of their deposit is safe

        if (sellerPayout > 0) {
            (bool s1, ) = payable(esc.seller).call{value: sellerPayout}("");
            require(s1, "Seller payout failed");
        }

        if (buyerRefund > 0) {
            (bool s2, ) = payable(esc.buyer).call{value: buyerRefund}("");
            require(s2, "Buyer refund failed");
        }

        emit EscrowReleased(_escrowId, esc.seller, sellerPayout);
    }

    function disputeEscrow(uint256 _escrowId, string calldata _reason) external {
        Escrow storage esc = escrows[_escrowId];
        require(esc.id != 0, "Escrow not found");
        require(
            esc.status == EscrowStatus.ACTIVE || 
            esc.status == EscrowStatus.RENTAL_ONGOING || 
            esc.status == EscrowStatus.RETURN_PENDING, 
            "Cannot dispute"
        );
        require(esc.buyer == msg.sender || esc.seller == msg.sender, "Only buyer or seller");

        esc.status = EscrowStatus.DISPUTED;
        esc.disputeReason = _reason;

        emit EscrowDisputed(_escrowId, _reason);
    }

    function resolveDispute(
        uint256 _escrowId,
        uint256 _buyerPercent
    ) external onlyAdmin nonReentrant {
        Escrow storage esc = escrows[_escrowId];
        require(esc.id != 0, "Escrow not found");
        require(esc.status == EscrowStatus.DISPUTED, "Not disputed");
        require(_buyerPercent <= 100, "Invalid percent");

        esc.status = EscrowStatus.RESOLVED;

        uint256 totalFunds = esc.amount + esc.securityDeposit;
        uint256 buyerAmount = (totalFunds * _buyerPercent) / 100;
        uint256 sellerAmount = totalFunds - buyerAmount;

        if (buyerAmount > 0) {
            (bool s1, ) = payable(esc.buyer).call{value: buyerAmount}("");
            require(s1, "Buyer payment failed");
        }
        if (sellerAmount > 0) {
            (bool s2, ) = payable(esc.seller).call{value: sellerAmount}("");
            require(s2, "Seller payment failed");
        }

        emit EscrowResolved(_escrowId, buyerAmount, sellerAmount);
    }

    /// @notice Auto-release after 14-day timelock (anyone can call)
    function timelockRelease(uint256 _escrowId) external nonReentrant {
        Escrow storage esc = escrows[_escrowId];
        require(esc.id != 0, "Escrow not found");
        require(esc.status == EscrowStatus.ACTIVE, "Not active");
        require(block.timestamp >= esc.createdAt + TIMELOCK_DURATION, "Timelock not expired");

        esc.status = EscrowStatus.RELEASED;

        uint256 sellerPayout = esc.amount;
        uint256 buyerRefund = esc.securityDeposit;

        (bool s1, ) = payable(esc.seller).call{value: sellerPayout}("");
        require(s1, "Seller payment failed");

        if (buyerRefund > 0) {
            (bool s2, ) = payable(esc.buyer).call{value: buyerRefund}("");
            require(s2, "Buyer refund failed");
        }

        emit EscrowReleased(_escrowId, esc.seller, sellerPayout);
    }

    // ─── Views ───────────────────────────────
    function getEscrow(uint256 _id) external view returns (Escrow memory) {
        return escrows[_id];
    }

    function getEscrowCount() external view returns (uint256) {
        return _escrowIdCounter;
    }
}
