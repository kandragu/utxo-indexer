import { expect, test, beforeAll, afterAll, beforeEach } from "bun:test";
import { AppDataSource } from "@/db/data-source.js";
import { validateAndIngestBlock } from "@/service/blocks.service.js";
import { computeBlockId } from "@/utils/hash.js";
import sample1Data from "@/data/utxo/sample1.json";
import type { BlockBody } from "@/schema/block.schema.js";

// Initialize database connection before all tests
beforeAll(async () => {
  try {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
      console.log("✅ Database connection initialized for service tests");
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

// Clean database before each test
beforeEach(async () => {
  await truncateAll();
});

test("Database connection", async () => {
  expect(AppDataSource.isInitialized).toBe(true);
});

test("Valid block validation - Genesis block (height 1)", async () => {
  const genesisBlock = sample1Data[0]!;

  console.log("🔄 Testing genesis block validation...");
  console.log(`Block ID: ${genesisBlock.id}`);
  console.log(`Height: ${genesisBlock.height}`);

  const result = await validateAndIngestBlock(AppDataSource, genesisBlock);

  expect(result.ok).toBe(true);
  expect(result.height).toBe(1);
  expect(result.id).toBe(genesisBlock.id);

  // Verify block was saved to database
  const savedBlock = await AppDataSource.getRepository("Block").findOne({
    where: { id: genesisBlock.id },
  });
  expect(savedBlock).toBeTruthy();
  expect(savedBlock?.height).toBe("1");

  console.log("✅ Genesis block validation passed");
});

test("Valid block validation - Block 2 with inputs", async () => {
  // First, insert the genesis block
  const genesisBlock = sample1Data[0]!;
  await validateAndIngestBlock(AppDataSource, genesisBlock);

  const block2 = sample1Data[1]!;

  console.log("🔄 Testing block 2 validation...");
  console.log(`Block ID: ${block2.id}`);
  console.log(`Height: ${block2.height}`);

  const result = await validateAndIngestBlock(AppDataSource, block2);

  expect(result.ok).toBe(true);
  expect(result.height).toBe(2);
  expect(result.id).toBe(block2.id);

  console.log("✅ Block 2 validation passed");
});

test("Valid block validation - Block 3 with inputs", async () => {
  // First, insert blocks 1 and 2
  await validateAndIngestBlock(AppDataSource, sample1Data[0]!);
  await validateAndIngestBlock(AppDataSource, sample1Data[1]!);

  const block3 = sample1Data[2]!;

  console.log("🔄 Testing block 3 validation...");
  console.log(`Block ID: ${block3.id}`);
  console.log(`Height: ${block3.height}`);

  const result = await validateAndIngestBlock(AppDataSource, block3);

  expect(result.ok).toBe(true);
  expect(result.height).toBe(3);
  expect(result.id).toBe(block3.id);

  console.log("✅ Block 3 validation passed");
});

test("Invalid height validation - Wrong height sequence", async () => {
  const genesisBlock = sample1Data[0]!;
  await validateAndIngestBlock(AppDataSource, genesisBlock);

  // Try to insert block with height 3 instead of 2
  const invalidBlock: BlockBody = {
    ...sample1Data[1]!,
    height: 3, // Wrong height - should be 2
  };

  console.log("🔄 Testing invalid height validation...");

  try {
    await validateAndIngestBlock(AppDataSource, invalidBlock);
    expect(true).toBe(false); // Should not reach here
  } catch (error: any) {
    expect(error.message).toContain("invalid height");
    expect(error.message).toContain("expected 2, got 3");
    console.log("✅ Invalid height validation caught correctly");
  }
});

test("Invalid block ID validation - Wrong block ID", async () => {
  const genesisBlock = sample1Data[0]!;

  // Create block with wrong ID
  const invalidBlock: BlockBody = {
    ...genesisBlock,
    id: "wrong-block-id",
  };

  console.log("🔄 Testing invalid block ID validation...");

  try {
    await validateAndIngestBlock(AppDataSource, invalidBlock);
    expect(true).toBe(false); // Should not reach here
  } catch (error: any) {
    expect(error.message).toContain("invalid block id");
    console.log("✅ Invalid block ID validation caught correctly");
  }
});

test("Invalid input validation - Non-existent input", async () => {
  const genesisBlock = sample1Data[0]!;
  await validateAndIngestBlock(AppDataSource, genesisBlock);

  // Create block with non-existent input
  const invalidBlock: BlockBody = {
    id: computeBlockId(2, ["tx2"]),
    height: 2,
    transactions: [
      {
        id: "tx2",
        inputs: [{ txId: "non-existent-tx", index: 0 }],
        outputs: [
          { address: "addr2", value: 4 },
          { address: "addr3", value: 6 },
        ],
      },
    ],
  };

  console.log("🔄 Testing non-existent input validation...");

  try {
    await validateAndIngestBlock(AppDataSource, invalidBlock);
    expect(true).toBe(false); // Should not reach here
  } catch (error: any) {
    expect(error.message).toContain("input not found or already spent");
    console.log("✅ Non-existent input validation caught correctly");
  }
});

test("Invalid input validation - Double spend", async () => {
  const genesisBlock = sample1Data[0]!;
  await validateAndIngestBlock(AppDataSource, genesisBlock);

  // Create block with double spend (same input referenced twice)
  const invalidBlock: BlockBody = {
    id: computeBlockId(2, ["tx2"]),
    height: 2,
    transactions: [
      {
        id: "tx2",
        inputs: [
          { txId: "tx1", index: 0 },
          { txId: "tx1", index: 0 }, // Double spend
        ],
        outputs: [
          { address: "addr2", value: 4 },
          { address: "addr3", value: 6 },
        ],
      },
    ],
  };

  console.log("🔄 Testing double spend validation...");

  try {
    await validateAndIngestBlock(AppDataSource, invalidBlock);
    expect(true).toBe(false); // Should not reach here
  } catch (error: any) {
    expect(error.message).toContain("duplicate input within submitted block");
    console.log("✅ Double spend validation caught correctly");
  }
});

test("Invalid balance validation - Input sum != Output sum", async () => {
  const genesisBlock = sample1Data[0]!;
  await validateAndIngestBlock(AppDataSource, genesisBlock);

  // Create block with mismatched input/output sums
  const invalidBlock: BlockBody = {
    id: computeBlockId(2, ["tx2"]),
    height: 2,
    transactions: [
      {
        id: "tx2",
        inputs: [
          { txId: "tx1", index: 0 }, // Input value: 10
        ],
        outputs: [
          { address: "addr2", value: 4 },
          { address: "addr3", value: 7 }, // Total output: 11 (should be 10)
        ],
      },
    ],
  };

  console.log("🔄 Testing balance mismatch validation...");

  try {
    await validateAndIngestBlock(AppDataSource, invalidBlock);
    expect(true).toBe(false); // Should not reach here
  } catch (error: any) {
    expect(error.message).toContain("sum(inputs)=");
    expect(error.message).toContain("sum(outputs)=");
    console.log("✅ Balance mismatch validation caught correctly");
  }
});

test("Invalid non-genesis block with no inputs but non-zero outputs", async () => {
  const genesisBlock = sample1Data[0]!;
  await validateAndIngestBlock(AppDataSource, genesisBlock);

  // Create block 2 with no inputs but non-zero outputs (invalid for non-genesis)
  const invalidBlock: BlockBody = {
    id: computeBlockId(2, ["tx2"]), // Use correct computed ID
    height: 2,
    transactions: [
      {
        id: "tx2",
        inputs: [], // No inputs
        outputs: [
          { address: "addr2", value: 10 }, // Non-zero output
        ],
      },
    ],
  };

  console.log("🔄 Testing non-genesis block with no inputs validation...");

  try {
    await validateAndIngestBlock(AppDataSource, invalidBlock);
    expect(true).toBe(false); // Should not reach here
  } catch (error: any) {
    expect(error.message).toContain("inputs empty but outputs sum=");
    console.log("✅ Non-genesis no-inputs validation caught correctly");
  }
});

test("Block ID computation validation", async () => {
  console.log("🔄 Testing block ID computation...");

  // Test block 1
  const block1Id = computeBlockId(1, ["tx1"]);
  expect(block1Id).toBe(sample1Data[0]!.id);
  console.log(`✅ Block 1 ID computed correctly: ${block1Id}`);

  // Test block 2
  const block2Id = computeBlockId(2, ["tx2"]);
  expect(block2Id).toBe(sample1Data[1]!.id);
  console.log(`✅ Block 2 ID computed correctly: ${block2Id}`);

  // Test block 3
  const block3Id = computeBlockId(3, ["tx3"]);
  expect(block3Id).toBe(sample1Data[2]!.id);
  console.log(`✅ Block 3 ID computed correctly: ${block3Id}`);
});

test("Complete valid blockchain processing", async () => {
  console.log("🔄 Testing complete valid blockchain processing...");

  // Process all blocks in sequence
  for (let i = 0; i < sample1Data.length; i++) {
    const block = sample1Data[i]!;
    console.log(`Processing block ${i + 1} (height: ${block.height})`);

    const result = await validateAndIngestBlock(AppDataSource, block);
    expect(result.ok).toBe(true);
    expect(result.height).toBe(block.height);
    expect(result.id).toBe(block.id);
  }

  // Verify final database state
  const blockCount = await AppDataSource.getRepository("Block").count();
  const txCount = await AppDataSource.getRepository("Tx").count();
  const outputCount = await AppDataSource.getRepository("Output").count();
  const inputCount = await AppDataSource.getRepository("Input").count();

  expect(blockCount).toBe(3);
  expect(txCount).toBe(3);
  expect(outputCount).toBe(6); // 1 + 2 + 3 outputs
  expect(inputCount).toBe(2); // 0 + 1 + 1 inputs

  console.log("✅ Complete blockchain processing successful");
  console.log(
    `Final state: ${blockCount} blocks, ${txCount} transactions, ${outputCount} outputs, ${inputCount} inputs`
  );
});

test("Error status code validation", async () => {
  const genesisBlock = sample1Data[0]!;

  // Test with wrong block ID to verify error status code
  const invalidBlock: BlockBody = {
    ...genesisBlock,
    id: "wrong-block-id",
  };

  console.log("🔄 Testing error status code...");

  try {
    await validateAndIngestBlock(AppDataSource, invalidBlock);
    expect(true).toBe(false); // Should not reach here
  } catch (error: any) {
    expect(error.statusCode).toBe(400);
    expect(error.message).toContain("invalid block id");
    console.log("✅ Error status code validation passed");
  }
});
