import {
  Entity,
  PrimaryColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Column,
} from "typeorm";
import { Block } from "./block.entity.js";
import { Output } from "./output.entity.js";
import { Input } from "./input.entity.js";

@Entity({ name: "transactions" })
export class Tx {
  @PrimaryColumn({ type: "text" })
  id!: string;

  @Column({ type: "text" })
  blockId!: string;

  @ManyToOne("Block", "transactions", { onDelete: "CASCADE" })
  @JoinColumn({ name: "blockId" })
  block!: any;

  @OneToMany("Output", "tx", {
    cascade: ["insert"],
    onDelete: "CASCADE",
  })
  outputs!: any[];

  @OneToMany("Input", "tx", {
    cascade: ["insert"],
    onDelete: "CASCADE",
  })
  inputs!: any[];
}
