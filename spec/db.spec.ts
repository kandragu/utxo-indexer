import { expect, test, beforeAll, afterAll } from "bun:test";
import { AppDataSource } from "@/db/data-source.js";
import utxo_data from "@/data/utxo/sample1.json";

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

test("Database connection", async () => {
  expect(AppDataSource.isInitialized).toBe(true);
});

// read the utxo data from the json file and output the balances of the addresses
test("Utxo data", async () => {
  const addresses = new Set<string>();
  for (const block of utxo_data) {
    for (const transaction of block.transactions) {
      for (const output of transaction.outputs) {
        addresses.add(output.address);
      }
    }
  }
  console.log(addresses);
});
