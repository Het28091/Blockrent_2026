const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
    const [deployer] = await hre.ethers.getSigners();
    console.log("Deploying contracts with:", deployer.address);
    console.log("Balance:", hre.ethers.formatEther(await hre.ethers.provider.getBalance(deployer.address)), "ETH\n");

    // 1. Deploy Escrow
    const Escrow = await hre.ethers.getContractFactory("BlockrentEscrow");
    const escrow = await Escrow.deploy();
    await escrow.waitForDeployment();
    const escrowAddr = await escrow.getAddress();
    console.log("✅ BlockrentEscrow deployed to:", escrowAddr);

    // 2. Deploy Marketplace
    const Marketplace = await hre.ethers.getContractFactory("BlockrentMarketplace");
    const marketplace = await Marketplace.deploy();
    await marketplace.waitForDeployment();
    const marketplaceAddr = await marketplace.getAddress();
    console.log("✅ BlockrentMarketplace deployed to:", marketplaceAddr);

    // 3. Link Escrow to Marketplace
    await marketplace.setEscrowContract(escrowAddr);
    console.log("   → Escrow linked to Marketplace");

    // 4. Deploy Auction
    const Auction = await hre.ethers.getContractFactory("BlockrentAuction");
    const auction = await Auction.deploy();
    await auction.waitForDeployment();
    const auctionAddr = await auction.getAddress();
    console.log("✅ BlockrentAuction deployed to:", auctionAddr);

    // 5. Deploy Fractional
    const Fractional = await hre.ethers.getContractFactory("BlockrentFractional");
    const fractional = await Fractional.deploy();
    await fractional.waitForDeployment();
    const fractionalAddr = await fractional.getAddress();
    console.log("✅ BlockrentFractional deployed to:", fractionalAddr);

    // 6. Build shared contracts.json with ABIs
    const contractsData = {
        marketplace: {
            address: marketplaceAddr,
            abi: JSON.parse(Marketplace.interface.formatJson()),
        },
        escrow: {
            address: escrowAddr,
            abi: JSON.parse(Escrow.interface.formatJson()),
        },
        auction: {
            address: auctionAddr,
            abi: JSON.parse(Auction.interface.formatJson()),
        },
        fractional: {
            address: fractionalAddr,
            abi: JSON.parse(Fractional.interface.formatJson()),
        },
    };

    const sharedPath = path.join(__dirname, "..", "..", "shared", "contracts.json");
    fs.mkdirSync(path.dirname(sharedPath), { recursive: true });
    fs.writeFileSync(sharedPath, JSON.stringify(contractsData, null, 2));
    console.log("\n📄 Contract addresses & ABIs saved to shared/contracts.json");
}

main()
    .then(() => {
        setTimeout(() => process.exit(0), 2500);
    })
    .catch((error) => {
        console.error(error);
        setTimeout(() => process.exit(1), 2500);
    });
