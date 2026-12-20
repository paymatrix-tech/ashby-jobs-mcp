// Generate a per-user API key for the ashby-jobs HTTP endpoint.
// Usage: npm run make-key -- <label>
// Prints the key (give it to the user once) and the MCP_API_KEYS record to add on Vercel.
import { randomBytes, createHash } from "node:crypto";

const label = process.argv[2];
if (!label || !/^[a-zA-Z0-9_-]+$/.test(label)) {
  console.error("Usage: npm run make-key -- <label>   (letters, digits, _ or -)");
  process.exit(1);
}
const key = `ajm_${randomBytes(32).toString("base64url")}`;
const hash = createHash("sha256").update(key).digest("hex");
console.log(`Key for ${label} (shown once, send it to them):\n  ${key}\n`);
console.log(`Add this record to MCP_API_KEYS (comma-separated with existing records):\n  ${label}:${hash}`);
