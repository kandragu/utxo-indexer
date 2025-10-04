#!/usr/bin/env bun
import "reflect-metadata";
import { AppDataSource } from "../../src/db/data-source.js";
import { Block } from "../../src/db/models/block.entity.js";
import { Tx } from "../../src/db/models/tx.entity.js";
import { Input } from "../../src/db/models/input.entity.js";
import { Output } from "../../src/db/models/output.entity.js";

type InputDTO = { txId: string; index: number };
type OutputDTO = { address: string; value: number | string };
type TransactionDTO = { id: string; inputs: InputDTO[]; outputs: OutputDTO[] };
type BlockDTO = { height: number; transactions: TransactionDTO[] };

function parseArgs() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error(
      "Usage: bun scripts/run_utxo_plan.ts <plan.json> [--rollback=<height>]"
    );
    process.exit(1);
  }
  const planPath = args[0]!;
  let rollback: number | null = null;
  for (const a of args.slice(1)) {
    if (a.startsWith("--rollback=")) {
      const v = Number(a.split("=")[1]);
      if (!Number.isFinite(v) || v < 0) {
        console.error("Invalid --rollback value");
        process.exit(1);
      }
      rollback = v;
    }
  }
  return { planPath, rollback };
}

async function readPlan(path: string): Promise<BlockDTO[]> {
  const file = Bun.file(path);
  if (!(await file.exists())) {
    console.error(`Plan file not found: ${path}`);
    process.exit(1);
  }
  const json = await file.json();
  if (!Array.isArray(json)) {
    console.error("Plan must be a JSON array of blocks");
    process.exit(1);
  }
  // very light validation
  for (const b of json) {
    if (typeof b.height !== "number" || !Array.isArray(b.transactions)) {
      console.error(
        "Each block must have { height: number, transactions: [] }"
      );
      process.exit(1);
    }
  }
  return json as BlockDTO[];
}

async function truncateAll() {
  await AppDataSource.query(
    `TRUNCATE TABLE inputs, outputs, transactions, blocks RESTART IDENTITY CASCADE;`
  );
}

async function balanceOf(address: string): Promise<bigint> {
  const row = await AppDataSource.getRepository(Output)
    .createQueryBuilder("o")
    .leftJoin(Input, "i", "i.sourceTxId = o.txId AND i.sourceIdx = o.idx")
    .where("o.address = :address", { address })
    .andWhere("i.txId IS NULL")
    .select("COALESCE(SUM(o.value::bigint), 0)", "balance")
    .getRawOne<{ balance: string }>();
  return BigInt(row?.balance ?? "0");
}

async function logBalances(tag: string, addresses: Set<string>) {
  const entries: [string, string][] = [];
  for (const a of Array.from(addresses).sort()) {
    const bal = await balanceOf(a);
    entries.push([a, bal.toString()]);
  }
  console.log(tag, Object.fromEntries(entries));
}

async function saveBlock(height: number, txs: TransactionDTO[]) {
  // create a deterministic id based on height
  const block = new Block();
  block.id = `block-${height}`;
  block.height = String(height);
  await AppDataSource.manager.save(block);

  for (const t of txs) {
    // Tx
    const tx = new Tx();
    tx.id = t.id;
    tx.blockId = block.id;
    await AppDataSource.manager.save(tx);

    // Outputs first (so same-block spends of earlier txs work)
    for (let idx = 0; idx < t.outputs.length; idx++) {
      const out = new Output();
      out.txId = tx.id;
      out.idx = idx;
      out.address = t.outputs[idx]!.address;
      out.value = String(t.outputs[idx]!.value);
      await AppDataSource.manager.save(out);
    }

    // Inputs second (must reference already-created outputs)
    for (let idx = 0; idx < t.inputs.length; idx++) {
      const inp = new Input();
      inp.txId = tx.id;
      inp.idx = idx;
      inp.sourceTxId = t.inputs[idx]!.txId;
      inp.sourceIdx = t.inputs[idx]!.index;
      await AppDataSource.manager.save(inp);
    }
  }
}

async function rollbackToHeight(height: number) {
  await AppDataSource.getRepository(Block)
    .createQueryBuilder()
    .delete()
    .where("height::bigint > :h", { h: height })
    .execute();
}

async function main() {
  const { planPath, rollback } = parseArgs();
  const plan = await readPlan(planPath);

  if (!AppDataSource.isInitialized) await AppDataSource.initialize();
  // Start from a clean state to make runs repeatable
  await truncateAll();

  // Track addresses we’ve seen (from outputs) so we can print their balances
  const addresses = new Set<string>();

  console.log(`🚀 Ingesting plan from ${planPath}`);
  for (const block of plan) {
    await saveBlock(block.height, block.transactions);
    // collect addresses from outputs in this block
    for (const t of block.transactions) {
      for (const o of t.outputs) {
        addresses.add(o.address);
      }
    }
    await logBalances(`After height ${block.height}`, addresses);
  }

  if (rollback !== null) {
    console.log(`↩️  Rolling back to height ${rollback}`);
    await rollbackToHeight(rollback);
    await logBalances(`After rollback to ${rollback}`, addresses);
  }

  await AppDataSource.destroy();
  console.log("✅ Done");
}

main().catch(async (e) => {
  console.error("❌ Error:", e);
  if (AppDataSource.isInitialized) await AppDataSource.destroy();
  process.exit(1);
});
