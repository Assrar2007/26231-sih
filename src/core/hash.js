export function canonicalize(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map(key => `${JSON.stringify(key)}:${canonicalize(value[key])}`).join(",")}}`;
}

export async function sha256Hex(data, cryptoProvider = globalThis.crypto) {
  if (!cryptoProvider?.subtle) throw new Error("SHA-256 is unavailable in this browser context.");
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  const digest = await cryptoProvider.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

/** The record hash covers every field except itself. */
export async function computeRecordHash(record, cryptoProvider = globalThis.crypto) {
  const candidate = structuredClone(record);
  candidate.integrity.recordHash = null;
  return sha256Hex(canonicalize(candidate), cryptoProvider);
}
