import { expect, test, beforeAll, afterAll } from "bun:test";
import { AppDataSource } from "@/db/data-source.js";
import { balanceOf, rollbackToHeight } from "@/service/utxo.js";
import utxo_data from "@/data/utxo/sample1.json";
import expectedBalances from "@/data/utxo/expected-balances.json";
import type { BlockDTO } from "@/types/dto.js";
import { saveBlock } from "@/service/utxo.js";

// Initialize database connection before all tests
beforeAll(async () => {
  try {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
      console.log("✅ Database connection initialized for tests");
    }
  } catch (error) {
    console.error("❌ Failed to initialize database:", error);
    throw error;
  }
});

// Clean up database connection after all tests
afterAll(async () => {
  try {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
      console.log("✅ Database connection closed");
    }
  } catch (error) {
    console.error("❌ Error closing database connection:", error);
  }
});

// Helper function to truncate all tables
async function truncateAll() {
  await AppDataSource.query(
    `TRUNCATE TABLE inputs, outputs, transactions, blocks RESTART IDENTITY CASCADE;`
  );
}

// Helper function to get all addresses from UTXO data
function getAllAddresses(data: BlockDTO[]): Set<string> {
  const addresses = new Set<string>();
  for (const block of data) {
    for (const transaction of block.transactions) {
      for (const output of transaction.outputs) {
        addresses.add(output.address);
      }
    }
  }
  return addresses;
}

test("Database connection", async () => {
  expect(AppDataSource.isInitialized).toBe(true);
});

test("Process UTXO data and check balances at every block", async () => {
  // Start with a clean database
  await truncateAll();

  // Process each block and verify balances
  for (const block of utxo_data) {
    console.log(`\n🔄 Processing block ${block.height}...`);

    // Save the block to database
    await saveBlock(block.height, block.transactions);

    // Verify balances for this block height using external expected results
    const expectedForThisBlock =
      expectedBalances.sample1[
        block.height.toString() as keyof typeof expectedBalances.sample1
      ];
    console.log(`✅ Block ${block.height} balances:`);

    for (const [address, expectedBalance] of Object.entries(
      expectedForThisBlock
    )) {
      const dbBalance = await balanceOf(address);
      console.log(`  ${address}: ${dbBalance} (expected: ${expectedBalance})`);

      // Assert the balance matches expected
      expect(dbBalance).toBe(BigInt(expectedBalance as number));
    }
  }

  console.log("\n🎉 All balance checks passed!");
});

test("Verify UTXO flow step by step", async () => {
  // Start with a clean database
  await truncateAll();

  console.log("\n📋 Step-by-step UTXO flow verification:");

  // Block 1: Genesis transaction - addr1 receives 10
  console.log("\n🔄 Block 1: Genesis transaction");
  await saveBlock(1, utxo_data[0]!.transactions);

  expect(await balanceOf("addr1")).toBe(10n); // addr1 has 10
  expect(await balanceOf("addr2")).toBe(0n); // others have 0
  expect(await balanceOf("addr3")).toBe(0n);
  console.log("✅ Block 1: addr1 = 10, others = 0");

  // Block 2: addr1 spends 10, creates outputs for addr2 (4) and addr3 (6)
  console.log(
    "\n🔄 Block 2: addr1 spends, creates outputs for addr2 and addr3"
  );
  await saveBlock(2, utxo_data[1]!.transactions);

  expect(await balanceOf("addr1")).toBe(0n); // addr1 spent everything
  expect(await balanceOf("addr2")).toBe(4n); // addr2 received 4
  expect(await balanceOf("addr3")).toBe(6n); // addr3 received 6
  console.log("✅ Block 2: addr1 = 0, addr2 = 4, addr3 = 6");

  // Block 3: addr3 spends 6 (from tx2 output index 1), creates 3 outputs of 2 each
  console.log("\n🔄 Block 3: addr3 spends 6, creates 3 outputs of 2 each");
  await saveBlock(3, utxo_data[2]!.transactions);

  expect(await balanceOf("addr1")).toBe(0n); // unchanged
  expect(await balanceOf("addr2")).toBe(4n); // unchanged
  expect(await balanceOf("addr3")).toBe(0n); // addr3 spent everything
  expect(await balanceOf("addr4")).toBe(2n); // addr4 received 2
  expect(await balanceOf("addr5")).toBe(2n); // addr5 received 2
  expect(await balanceOf("addr6")).toBe(2n); // addr6 received 2
  console.log(
    "✅ Block 3: addr1=0, addr2=4, addr3=0, addr4=2, addr5=2, addr6=2"
  );

  console.log("\n🎉 UTXO flow verification complete!");
});

test("Rollback test at height = 3 using sample1.json", async () => {
  // Start with a clean database
  await truncateAll();

  console.log(
    "\n🔄 Rollback Test: Testing rollback at height = 3 using sample1.json"
  );

  // Step 1: Process all 3 blocks from sample1.json
  console.log("\n📝 Step 1: Processing all 3 blocks from sample1.json...");
  for (const block of utxo_data) {
    await saveBlock(block.height, block.transactions);
    console.log(`  ✅ Block ${block.height} saved`);
  }

  // Verify final state before rollback (should match height 3 expected balances)
  console.log("\n💰 Final balances before rollback (height 3):");
  const expectedAtHeight3 = expectedBalances.sample1["3"];
  for (const [address, expectedBalance] of Object.entries(expectedAtHeight3)) {
    const dbBalance = await balanceOf(address);
    console.log(`  ${address}: ${dbBalance} (expected: ${expectedBalance})`);
    expect(dbBalance).toBe(BigInt(expectedBalance as number));
  }

  // Step 2: Rollback to height = 2
  console.log("\n⏪ Step 2: Rolling back to height = 2...");
  await rollbackToHeight(2);
  console.log("  ✅ Rollback completed");

  // Step 3: Verify state after rollback (should match height 2 expected balances)
  console.log("\n💰 Balances after rollback to height = 2:");
  const expectedAtHeight2 = expectedBalances.sample1["2"];
  for (const [address, expectedBalance] of Object.entries(expectedAtHeight2)) {
    const dbBalance = await balanceOf(address);
    console.log(`  ${address}: ${dbBalance} (expected: ${expectedBalance})`);
    expect(dbBalance).toBe(BigInt(expectedBalance as number));
  }

  console.log("\n🎉 Rollback test completed successfully!");
});
