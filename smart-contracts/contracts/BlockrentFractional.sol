// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import "@openzeppelin/contracts/token/ERC1155/utils/ERC1155Holder.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract BlockrentFractional is ERC1155, ERC1155Holder, Ownable, ReentrancyGuard {
    // ─── State ───────────────────────────────
    uint256 private _tokenIdCounter;

    struct FractionalAsset {
        uint256 tokenId;
        address creator;
        string title;
        string ipfsHash;
        uint256 totalShares;
        uint256 availableShares;
        uint256 pricePerShare;
        bool active;
    }

    mapping(uint256 => FractionalAsset) public assets;
    uint256[] public assetIds;

    // ─── Events ──────────────────────────────
    event AssetTokenized(
        uint256 indexed tokenId,
        address indexed creator,
        string title,
        uint256 totalShares,
        uint256 pricePerShare,
        string ipfsHash
    );

    event SharesPurchased(
        uint256 indexed tokenId,
        address indexed buyer,
        uint256 amount,
        uint256 totalPaid
    );

    // ─── Constructor ─────────────────────────
    constructor() ERC1155("") Ownable(msg.sender) {}

    // ─── Core ────────────────────────────────
    function tokenizeAsset(
        string calldata _title,
        uint256 _totalShares,
        uint256 _pricePerShare,
        string calldata _ipfsHash
    ) external returns (uint256) {
        require(_totalShares > 0, "Shares must be > 0");
        require(_pricePerShare > 0, "Price must be > 0");
        require(bytes(_title).length > 0, "Title required");

        _tokenIdCounter++;
        uint256 newId = _tokenIdCounter;

        assets[newId] = FractionalAsset({
            tokenId: newId,
            creator: msg.sender,
            title: _title,
            ipfsHash: _ipfsHash,
            totalShares: _totalShares,
            availableShares: _totalShares,
            pricePerShare: _pricePerShare,
            active: true
        });

        assetIds.push(newId);

        // Mint all shares to THIS contract so it can distribute them
        _mint(address(this), newId, _totalShares, "");

        emit AssetTokenized(newId, msg.sender, _title, _totalShares, _pricePerShare, _ipfsHash);
        return newId;
    }

    function buyShares(uint256 _tokenId, uint256 _amount) external payable nonReentrant {
        FractionalAsset storage asset = assets[_tokenId];
        require(asset.tokenId != 0, "Asset not found");
        require(asset.active, "Not active");
        require(_amount > 0 && _amount <= asset.availableShares, "Invalid amount");

        uint256 totalCost = _amount * asset.pricePerShare;
        require(msg.value >= totalCost, "Insufficient payment");

        asset.availableShares -= _amount;

        // Transfer shares from contract to buyer
        _safeTransferFrom(address(this), msg.sender, _tokenId, _amount, "");

        // Pay the creator
        (bool success, ) = payable(asset.creator).call{value: totalCost}("");
        require(success, "Payment failed");

        // Refund excess
        if (msg.value > totalCost) {
            (bool refund, ) = payable(msg.sender).call{value: msg.value - totalCost}("");
            require(refund, "Refund failed");
        }

        emit SharesPurchased(_tokenId, msg.sender, _amount, totalCost);
    }

    // ─── Views ───────────────────────────────
    function getAsset(uint256 _id) external view returns (FractionalAsset memory) {
        return assets[_id];
    }

    function getAssetCount() external view returns (uint256) {
        return _tokenIdCounter;
    }

    function getActiveAssets() external view returns (FractionalAsset[] memory) {
        uint256 activeCount = 0;
        for (uint256 i = 0; i < assetIds.length; i++) {
            if (assets[assetIds[i]].active) {
                activeCount++;
            }
        }

        FractionalAsset[] memory active = new FractionalAsset[](activeCount);
        uint256 idx = 0;
        for (uint256 i = 0; i < assetIds.length; i++) {
            if (assets[assetIds[i]].active) {
                active[idx] = assets[assetIds[i]];
                idx++;
            }
        }
        return active;
    }

    // Override required by Solidity (ERC1155 + ERC1155Holder both implement)
    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC1155, ERC1155Holder)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
