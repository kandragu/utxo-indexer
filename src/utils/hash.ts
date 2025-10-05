import { createHash } from "crypto";

export function sha256Hex(input: string | Uint8Array): string {
  const hash = createHash("sha256");

  if (typeof input === "string") {
    hash.update(input, "utf8");
  } else {
    hash.update(input);
  }

  return hash.digest("hex");
}

export function computeBlockId(height: number, txIds: string[]): string {
  // sha256(height + tx1.id + tx2.id + ... + txN.id) -- concatenated as strings
  const payload = String(height) + txIds.join("");
  return sha256Hex(payload);
}
