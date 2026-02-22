// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract BlockrentEscrow is Ownable, ReentrancyGuard {
    // ─── State ───────────────────────────────
    uint256 private _escrowIdCounter;
    uint256 public constant TIMELOCK_DURATION = 14 days;

    enum EscrowStatus { ACTIVE, RELEASED, DISPUTED, RESOLVED }

    struct Escrow {
        uint256 id;
        uint256 listingId;
        address buyer;
        address seller;
        uint256 amount;
        uint256 securityDeposit;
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
        uint256 amount
    );

    event EscrowReleased(uint256 indexed id, address indexed seller, uint256 amount);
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
        uint256 _price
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
            status: EscrowStatus.ACTIVE,
            createdAt: block.timestamp,
            disputeReason: ""
        });

        emit EscrowCreated(newId, _listingId, tx.origin, _seller, _price);
        return newId;
    }

    function confirmReceipt(uint256 _escrowId) external nonReentrant {
        Escrow storage esc = escrows[_escrowId];
        require(esc.id != 0, "Escrow not found");
        require(esc.status == EscrowStatus.ACTIVE, "Not active");
        require(esc.buyer == msg.sender, "Only buyer");

        esc.status = EscrowStatus.RELEASED;

        // Release payment to seller + return security deposit to buyer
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

    function disputeEscrow(uint256 _escrowId, string calldata _reason) external {
        Escrow storage esc = escrows[_escrowId];
        require(esc.id != 0, "Escrow not found");
        require(esc.status == EscrowStatus.ACTIVE, "Not active");
        require(esc.buyer == msg.sender, "Only buyer");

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
