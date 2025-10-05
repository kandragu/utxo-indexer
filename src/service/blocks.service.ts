import { DataSource } from "typeorm";
import { Block } from "../db/models/block.entity.js"; // ← adjust if you use models
import { Tx } from "../db/models/tx.entity.js";
import { Output } from "../db/models/output.entity.js";
import { Input as Inp } from "../db/models/input.entity.js";
import { type BlockBody } from "../schema/block.schema.js";
import { computeBlockId } from "../utils/hash.js";

/**
 * Validates height, block id, UTXO references, and sum(inputs)==sum(outputs).
 * Assumption per your instruction: inputs MUST reference previous blocks only
 * (no same-block references), so we enforce source block height <= prevHeight.
 */
export async function validateAndIngestBlock(ds: DataSource, body: BlockBody) {
  return ds.transaction(async (m) => {
    // A) Height must be prev+1 (or 1 for the first block)
    const result = await m
      .getRepository(Block)
      .createQueryBuilder("b")
      .select("MAX(b.height::bigint)", "h")
      .getRawOne<{ h: string | null }>();
    const { h } = result || { h: null };

    const expectedHeight = h === null ? 1 : Number(h) + 1;
    if (body.height !== expectedHeight) {
      badRequest(
        `invalid height: expected ${expectedHeight}, got ${body.height}`
      );
    }

    // B) Block ID must be sha256(height + tx1.id + ... + txN.id)
    const txIds = body.transactions.map((t) => t.id);
    const expectedId = computeBlockId(body.height, txIds);
    if (expectedId !== body.id) {
      badRequest(`invalid block id; expected ${expectedId}`);
    }

    // Prepare prevHeight to forbid same-block spending
    const prevHeight = expectedHeight - 1;

    // C) UTXO validation per-transaction
    //    - Inputs must exist and be unspent
    //    - Inputs' source block height <= prevHeight
    //    - Sum(inputs) == Sum(outputs)
    //    - No double-spend across the *incoming* block (same input referenced twice)
    const seenInputs = new Set<string>(); // "txId:index" across this body

    for (const t of body.transactions) {
      let sumIn = 0n;
      let sumOut = 0n;

      // outputs sum
      for (const o of t.outputs) {
        sumOut += BigInt(o.value);
      }

      if (t.inputs.length === 0) {
        // Genesis block (height 1) can have outputs without inputs
        // All other blocks must have sum(inputs) == sum(outputs)
        if (body.height !== 1 && sumOut !== 0n) {
          badRequest(
            `transaction ${t.id}: inputs empty but outputs sum=${sumOut} (must be 0 for non-genesis blocks)`
          );
        }
      } else {
        // resolve each input
        for (const i of t.inputs) {
          const key = `${i.txId}:${i.index}`;
          if (seenInputs.has(key)) {
            badRequest(
              `transaction ${t.id}: duplicate input within submitted block (${key})`
            );
          }

          // find referenced output, ensure unspent and from previous blocks only
          const row = await m
            .getRepository(Output)
            .createQueryBuilder("o")
            .innerJoin(Tx, "txp", "txp.id = o.txId")
            .innerJoin(Block, "bp", "bp.id = txp.blockId")
            .leftJoin(
              Inp,
              "spend",
              "spend.sourceTxId = o.txId AND spend.sourceIdx = o.idx"
            )
            .where("o.txId = :tx AND o.idx = :idx", {
              tx: i.txId,
              idx: i.index,
            })
            .andWhere("spend.txId IS NULL") // unspent
            .select([
              "o.value::bigint AS value",
              "bp.height::bigint AS source_height",
            ])
            .getRawOne<{ value: string; source_height: string }>();

          if (!row) {
            badRequest(
              `transaction ${t.id}: input not found or already spent (${key})`
            );
          }

          const srcH = Number(row.source_height);
          if (!(srcH <= prevHeight)) {
            badRequest(
              `transaction ${t.id}: input (${key}) comes from height=${srcH}, must be <= ${prevHeight}`
            );
          }

          sumIn += BigInt(row.value);
          seenInputs.add(key);
        }

        if (sumIn !== sumOut) {
          badRequest(
            `transaction ${t.id}: sum(inputs)=${sumIn} != sum(outputs)=${sumOut}`
          );
        }
      }
    }

    // D) APPLY (atomic): insert Block, then each Tx (outputs first, then inputs)
    const block = m.create(Block, { id: body.id, height: String(body.height) });
    await m.save(block);

    for (const t of body.transactions) {
      const tx = m.create(Tx, { id: t.id, blockId: block.id });
      await m.save(tx);

      for (let idx = 0; idx < t.outputs.length; idx++) {
        const o = t.outputs[idx]!;
        await m.save(Output, {
          txId: tx.id,
          idx,
          address: o.address,
          value: String(o.value),
        });
      }

      for (let idx = 0; idx < t.inputs.length; idx++) {
        const i = t.inputs[idx]!;
        // Unique index on (sourceTxId, sourceIdx) in `inputs` will guard
        await m.save(Inp, {
          txId: tx.id,
          idx,
          sourceTxId: i.txId,
          sourceIdx: i.index,
        });
      }
    }

    // done (commit by returning)
    return { ok: true, height: body.height, id: body.id };
  });
}

function badRequest(msg: string): never {
  const err = new Error(msg);
  (err as any).statusCode = 400;
  throw err;
}
