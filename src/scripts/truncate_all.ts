import { AppDataSource } from "@/db/data-source";

async function truncateAll() {
  await AppDataSource.initialize();
  if (!AppDataSource.isInitialized) {
    throw new Error("Database not initialized");
  }
  await AppDataSource.query(
    `TRUNCATE TABLE inputs, outputs, transactions, blocks RESTART IDENTITY CASCADE;`
  );
}

truncateAll()
  .then(() => {
    console.log("✅ Database truncated");
  })
  .catch((e) => {
    console.error("❌ Failed to truncate database", e);
    process.exit(1);
  });
