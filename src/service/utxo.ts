import "reflect-metadata";
import { AppDataSource } from "@/db/data-source.js";
import { Output } from "@/db/models/output.entity.js";
import { Input } from "@/db/models/input.entity.js";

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
