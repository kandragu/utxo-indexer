export type InputDTO = { txId: string; index: number };
export type OutputDTO = { address: string; value: number | string };
export type TransactionDTO = {
  id: string;
  inputs: InputDTO[];
  outputs: OutputDTO[];
};
export type BlockDTO = { height: number; transactions: TransactionDTO[] };
