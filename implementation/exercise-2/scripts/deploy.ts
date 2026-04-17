import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { artifacts, network } from "hardhat";
import { parseEther } from "viem";

const now = Math.floor(Date.now() / 1000);
const seedEvents = [
  {
    name: "Campus Blockchain Summit",
    venue: "Aula Magna",
    startsAt: BigInt(now + 7 * 24 * 60 * 60),
    priceWei: parseEther("0.03"),
    totalTickets: 40n,
  },
  {
    name: "Ethereum Security Workshop",
    venue: "Innovation Lab",
    startsAt: BigInt(now + 14 * 24 * 60 * 60),
    priceWei: parseEther("0.02"),
    totalTickets: 25n,
  },
];

async function main() {
  const { viem } = await network.create();
  const [admin] = await viem.getWalletClients();
  const publicClient = await viem.getPublicClient();

  const ticketing = await viem.deployContract("Ticketing", []);

  for (const eventConfig of seedEvents) {
    const hash = await ticketing.write.createEvent(
      [
        eventConfig.name,
        eventConfig.venue,
        eventConfig.startsAt,
        eventConfig.priceWei,
        eventConfig.totalTickets,
      ],
      { account: admin.account },
    );

    await publicClient.waitForTransactionReceipt({ hash });
  }

  const artifact = await artifacts.readArtifact("Ticketing");
  const chainId = await publicClient.getChainId();

  const rootDir = path.dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
  const generatedDir = path.join(rootDir, "app", "src", "generated");
  const generatedFile = path.join(generatedDir, "ticketing.ts");

  await mkdir(generatedDir, { recursive: true });
  await writeFile(
    generatedFile,
    `import type { Address } from "viem";

export const ticketingAddress = ${JSON.stringify(ticketing.address)} as Address;
export const ticketingChainId = ${chainId};
export const ticketingAbi = ${JSON.stringify(artifact.abi, null, 2)} as const;
`,
  );

  console.log(`Ticketing deployed to ${ticketing.address}`);
  console.log(`Generated frontend config at ${generatedFile}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
