import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";

import { SecretVote, SecretVote__factory } from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const factory = (await ethers.getContractFactory("SecretVote")) as SecretVote__factory;
  const contract = (await factory.deploy()) as SecretVote;
  const address = await contract.getAddress();
  return { contract, address };
}

describe("SecretVote", function () {
  let signers: Signers;
  let contract: SecretVote;
  let address: string;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn("This test suite runs only on fhevm mock env");
      this.skip();
    }
    ({ contract, address } = await deployFixture());
  });

  it("creates proposal and tallies encrypted votes", async function () {
    const now = Math.floor(Date.now() / 1000);
    const start = now - 10;
    const end = now + 3600;
    const tx = await contract
      .connect(signers.alice)
      .createProposal("Title", ["A", "B", "C"], BigInt(start), BigInt(end));
    await tx.wait();

    const count = await contract.getProposalCount();
    expect(count).eq(1n);

    // Vote for option 1 and 0 (encrypted index)
    const enc1 = await fhevm.createEncryptedInput(address, signers.alice.address).add32(1).encrypt();
    await (await contract.connect(signers.alice).vote(0, enc1.handles[0], enc1.inputProof)).wait();
    const enc0 = await fhevm.createEncryptedInput(address, signers.bob.address).add32(0).encrypt();
    await (await contract.connect(signers.bob).vote(0, enc0.handles[0], enc0.inputProof)).wait();

    // Decrypt option 1 count
    const encCt1 = await contract.getEncryptedCount(0, 1);
    const dec1 = await fhevm.userDecryptEuint(FhevmType.euint32, encCt1, address, signers.alice);
    expect(dec1).eq(1);

    const encCt0 = await contract.getEncryptedCount(0, 0);
    const dec0 = await fhevm.userDecryptEuint(FhevmType.euint32, encCt0, address, signers.alice);
    expect(dec0).eq(1);
  });

  it("prevents double voting", async function () {
    const now = Math.floor(Date.now() / 1000);
    const start = now - 10;
    const end = now + 3600;
    await (await contract.connect(signers.alice).createProposal("Title", ["A", "B"], BigInt(start), BigInt(end))).wait();

    const encA0 = await fhevm.createEncryptedInput(address, signers.alice.address).add32(0).encrypt();
    await (await contract.connect(signers.alice).vote(0, encA0.handles[0], encA0.inputProof)).wait();
    const encA1 = await fhevm.createEncryptedInput(address, signers.alice.address).add32(1).encrypt();
    await expect(contract.connect(signers.alice).vote(0, encA1.handles[0], encA1.inputProof)).to.be.revertedWith("already voted");
  });
});
