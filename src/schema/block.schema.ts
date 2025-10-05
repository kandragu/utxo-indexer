import { Type, type Static } from "@sinclair/typebox";

export const OutputSchema = Type.Object(
  {
    address: Type.String({ minLength: 1 }),
    value: Type.Integer({ minimum: 0 }), // non-negative integer (sats/wei etc.)
  },
  { additionalProperties: false }
);

export const InputSchema = Type.Object(
  {
    txId: Type.String({ minLength: 1 }),
    index: Type.Integer({ minimum: 0 }),
  },
  { additionalProperties: false }
);

export const TransactionSchema = Type.Object(
  {
    id: Type.String({ minLength: 1 }),
    inputs: Type.Array(InputSchema, { default: [] }),
    outputs: Type.Array(OutputSchema, { minItems: 1 }),
  },
  { additionalProperties: false }
);

export const BlockSchema = Type.Object(
  {
    id: Type.String({ minLength: 1 }),
    height: Type.Integer({ minimum: 1 }),
    transactions: Type.Array(TransactionSchema, { minItems: 1 }),
  },
  { additionalProperties: false }
);

export type BlockBody = Static<typeof BlockSchema>;
