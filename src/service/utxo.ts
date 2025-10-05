import "reflect-metadata";
import { AppDataSource } from "@/db/data-source.js";
import { Output } from "@/db/models/output.entity.js";
import { Input } from "@/db/models/input.entity.js";
import { Block } from "@/db/models/block.entity";
import type { TransactionDTO } from "@/types/dto";
import { Tx } from "@/db/models/tx.entity";

export async function balanceOf(address: string): Promise<bigint> {
  const row = await AppDataSource.getRepository(Output)
    .createQueryBuilder("o")
    .leftJoin(Input, "i", "i.sourceTxId = o.txId AND i.sourceIdx = o.idx")
    .where("o.address = :address", { address })
    .andWhere("i.txId IS NULL")
    .select("COALESCE(SUM(o.value::bigint), 0)", "balance")
    .getRawOne<{ balance: string }>();
  return BigInt(row?.balance ?? "0");
}

export async function rollbackToHeight(height: number) {
  await AppDataSource.getRepository(Block)
    .createQueryBuilder()
    .delete()
    .where("height::bigint > :h", { h: height })
    .execute();
}

export async function saveBlock(height: number, txs: TransactionDTO[]) {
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
