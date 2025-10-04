import {
  Entity,
  PrimaryColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
} from "typeorm";
import { Tx } from "./tx.entity.js";
import { Output } from "./output.entity.js";

@Entity({ name: "inputs" })
@Index("uniq_spend", ["sourceTxId", "sourceIdx"], { unique: true }) // prevent double-spend
export class Input {
  // Composite PK: (txId, idx) — this input inside its transaction
  @PrimaryColumn({ type: "text" })
  txId!: string;

  @PrimaryColumn({ type: "int" })
  idx!: number;

  // Which prior output we are spending
  @Column({ type: "text" })
  sourceTxId!: string;

  @Column({ type: "int" })
  sourceIdx!: number;

  @ManyToOne("Tx", "inputs", { onDelete: "CASCADE" })
  @JoinColumn({ name: "txId" })
  tx!: any;

  @ManyToOne("Output", "spentBy", {
    onDelete: "RESTRICT",
    createForeignKeyConstraints: false,
  })
  sourceOutput!: any;
}
