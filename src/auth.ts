import { createHash } from "node:crypto";

// Per-user access keys for the HTTP endpoint. The env var MCP_API_KEYS holds
// comma-separated `label:sha256(key)` records, so no plaintext key is stored on the server.
// Create a record with: npm run make-key -- <label>

export const hashKey = (key: string): string => createHash("sha256").update(key).digest("hex");

/** Returns the label of the user whose key matches, or null. */
export function findUserForKey(key: string | undefined, records: string | undefined): string | null {
  if (!key || !records) return null;
  const digest = hashKey(key);
  for (const record of records.split(",")) {
    const [label, hash] = record.trim().split(":");
    if (label && hash && hash === digest) return label;
  }
  return null;
}
