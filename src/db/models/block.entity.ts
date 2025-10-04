import { Entity, PrimaryColumn, Column, OneToMany, Index } from "typeorm";
import { Tx } from "./tx.entity.js";

@Entity({ name: "blocks" })
export class Block {
  @PrimaryColumn({ type: "text" })
  id!: string;

  @Index({ unique: true })
  @Column({ type: "bigint" })
  height!: string; // store as string (PG bigint)

  @OneToMany("Tx", "block", {
    cascade: ["insert"],
    onDelete: "CASCADE",
  })
  transactions!: any[];
}
