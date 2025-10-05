import "reflect-metadata";
import { DataSource } from "typeorm";
import { Block } from "./models/block.entity.js";
import { Tx } from "./models/tx.entity.js";
import { Output } from "./models/output.entity.js";
import { Input } from "./models/input.entity.js";

const isTest = process.env.NODE_ENV === "test";

// Default database URL for local development
const defaultDatabaseUrl =
  "postgres://myuser:mypassword@localhost:5432/mydatabase";
const databaseUrl = process.env.DATABASE_URL || defaultDatabaseUrl;

export const AppDataSource = new DataSource({
  type: "postgres",
  url: databaseUrl,
  entities: [Block, Tx, Output, Input],
  synchronize: true,
  dropSchema: isTest, // clean DB in tests
  logging: false,
});
