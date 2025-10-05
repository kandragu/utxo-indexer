#!/usr/bin/env bun

import "reflect-metadata";
import { AppDataSource } from "../db/data-source.js";
import { validateAndIngestBlock } from "../service/blocks.service.js";
import { computeBlockId } from "../utils/hash.js";

// Test data from your Postman collection
const testBlocks = [
  // Genesis block (height 1) - Must have sum(outputs) = 0 when no inputs
  {
    id: "d1582b9e2cac15e170c39ef2e85855ffd7e6a820550a8ca16a2f016d366503dc", // SHA256("1tx1")
    height: 1,
    transactions: [
      {
        id: "tx1",
        inputs: [],
        outputs: [
          {
            address: "addr1",
            value: 10, // Changed from 10 to 0
          },
        ],
      },
    ],
  },
  // Block 2 with inputs
  {
    id: "c4701d0bfd7179e1db6e33e947e6c718bbc4a1ae927300cd1e3bda91a930cba5", // SHA256("2tx2")
    height: 2,
    transactions: [
      {
        id: "tx2",
        inputs: [
          {
            txId: "tx1",
            index: 0,
          },
        ],
        outputs: [
          {
            address: "addr2",
            value: 4,
          },
          {
            address: "addr3",
            value: 6,
          },
        ],
      },
    ],
  },
];

async function debugBlockValidation() {
  console.log("🚀 Starting block validation debug...");

  try {
    // Initialize database
    console.log("📊 Initializing database...");
    await AppDataSource.initialize();
    console.log("✅ Database connected");

    // Test block ID computation
    /*
    console.log("\n🔍 Testing block ID computation:");
    const txIds1 = testBlocks[0].transactions.map((t) => t.id);
    const computedId1 = computeBlockId(testBlocks[0].height, txIds1);
    console.log(
      `Block 1 - Expected: ${testBlocks[0].id}, Computed: ${computedId1}`
    );
    */

    // const txIds2 = testBlocks[1].transactions.map((t) => t.id);
    // const computedId2 = computeBlockId(testBlocks[1].height, txIds2);
    // console.log(
    //   `Block 2 - Expected: ${testBlocks[1].id}, Computed: ${computedId2}`
    // );

    // Process blocks one by one
    for (let i = 0; i < testBlocks.length; i++) {
      const block = testBlocks[i];
      console.log(`\n📦 Processing Block ${i + 1} (Height: ${block.height})`);
      console.log(`Block ID: ${block.id}`);
      console.log(`Transactions: ${block.transactions.length}`);

      // Set breakpoint here in VS Code to debug step by step
      console.log("🔍 Calling validateAndIngestBlock...");

      try {
        const result = await validateAndIngestBlock(AppDataSource, block);
        console.log("✅ Block validation successful:", result);
      } catch (error: any) {
        console.log("❌ Block validation failed:");
        console.log("Error message:", error.message);
        console.log("Status code:", error.statusCode);

        // Log current database state for debugging
        console.log("\n🔍 Current database state:");
        const blockCount = await AppDataSource.getRepository("Block").count();
        const txCount = await AppDataSource.getRepository("Tx").count();
        const outputCount = await AppDataSource.getRepository("Output").count();
        const inputCount = await AppDataSource.getRepository("Input").count();

        console.log(
          `Blocks: ${blockCount}, Transactions: ${txCount}, Outputs: ${outputCount}, Inputs: ${inputCount}`
        );
      }
    }

    // Final database state
    console.log("\n📊 Final database state:");
    const finalBlocks = await AppDataSource.getRepository("Block").find();
    const finalTxs = await AppDataSource.getRepository("Tx").find();
    const finalOutputs = await AppDataSource.getRepository("Output").find();
    const finalInputs = await AppDataSource.getRepository("Input").find();

    console.log("Blocks:", finalBlocks);
    console.log("Transactions:", finalTxs);
    console.log("Outputs:", finalOutputs);
    console.log("Inputs:", finalInputs);

    // lets clearn the database
    await AppDataSource.query(
      `TRUNCATE TABLE inputs, outputs, transactions, blocks RESTART IDENTITY CASCADE;`
    );
  } catch (error) {
    console.error("💥 Debug script failed:", error);
  } finally {
    // Clean up
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
      console.log("🔌 Database connection closed");
    }
  }
}

// Run the debug script
debugBlockValidation().catch(console.error);
