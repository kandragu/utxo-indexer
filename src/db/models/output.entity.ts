import {
  Entity,
  PrimaryColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from "typeorm";
import { Tx } from "./tx.entity.js";
import { Input } from "./input.entity.js";

@Entity({ name: "outputs" })
export class Output {
  @PrimaryColumn({ type: "text" })
  txId!: string;

  @PrimaryColumn({ type: "int" })
  idx!: number;

  @Column({ type: "text" })
  address!: string;

  // bigint in PG; use string in TS to avoid precision issues
  @Column({ type: "bigint" })
  value!: string;

  @ManyToOne("Tx", "outputs", { onDelete: "CASCADE" })
  @JoinColumn({ name: "txId" })
  tx!: any;

  @OneToMany("Input", "sourceOutput")
  spentBy!: any[];
}
