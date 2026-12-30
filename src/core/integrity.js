import { computeRecordHash } from "./hash.js";

const hashOrNull = value => (typeof value === "string" && value ? value : null);

/**
 * Walk the chain in sequence order. `problems` are faults found on that record itself;
 * a record with no problems can still be "broken" because an earlier link failed.
 */
export async function inspectChain(records, cryptoProvider = globalThis.crypto) {
  const ordered = [...records].sort((a, b) => Number(a?.sequence) - Number(b?.sequence));
  const available = Boolean(cryptoProvider?.subtle);
  const entries = [];
  let previousHash = null;
  let previousSequence = 0;
  let chainBroken = false;

  for (const [index, record] of ordered.entries()) {
    const id = typeof record?.id === "string" ? record.id : `invalid-${index + 1}`;
    const storedHash = hashOrNull(record?.integrity?.recordHash);
    const storedPrevious = hashOrNull(record?.integrity?.previousHash);
    const entry = {
      id,
      sequence: record?.sequence ?? null,
      recordHash: storedHash,
      computedHash: null,
      previousHash: storedPrevious,
      expectedPreviousHash: previousHash,
      imageHash: hashOrNull(record?.capture?.image?.sha256),
      signatureStatus: "unavailable",
      problems: [],
      state: "not verifiable"
    };
    if (available) {
      if (!Number.isInteger(record?.sequence)) {
        entry.problems.push({ type: "sequence", message: "Sequence number is missing or invalid." });
      } else if (record.sequence !== previousSequence + 1) {
        entry.problems.push(record.sequence > previousSequence + 1
          ? { type: "missing", message: `Expected record ${previousSequence + 1} but found record ${record.sequence}. ${record.sequence - previousSequence - 1} earlier record(s) missing.` }
          : { type: "sequence", message: `Sequence number ${record.sequence} is repeated or out of order.` });
      }
      if (record?.integrity?.previousHash !== previousHash) {
        entry.problems.push({ type: "link", message: "Previous-record hash does not match the record before it." });
      }
      try {
        entry.computedHash = await computeRecordHash(record, cryptoProvider);
        if (!storedHash) entry.problems.push({ type: "content", message: "No record hash is stored." });
        else if (entry.computedHash !== storedHash) {
          entry.problems.push({ type: "content", message: "Record contents no longer match the stored record hash." });
        }
      } catch {
        entry.problems.push({ type: "content", message: "Record contents could not be hashed." });
      }
      if (entry.problems.length) chainBroken = true;
      entry.state = chainBroken ? "broken" : "verified";
    }
    entries.push(entry);
    previousHash = storedHash;
    if (Number.isInteger(record?.sequence)) previousSequence = record.sequence;
  }
  return entries;
}

export async function verifyRecordChain(records, cryptoProvider = globalThis.crypto) {
  const entries = await inspectChain(records, cryptoProvider);
  return new Map(entries.map(entry => [entry.id, entry.state]));
}

/** status: "empty" | "verified" | "broken" | "unavailable" */
export async function buildIntegrityReport(records, {
  malformed = [], cryptoProvider = globalThis.crypto, now = () => new Date()
} = {}) {
  const entries = await inspectChain(records, cryptoProvider);
  const issues = entries.flatMap(entry => entry.problems.map(problem => ({
    ...problem, id: entry.id, sequence: entry.sequence
  })));
  for (const item of malformed) {
    issues.push({ type: "malformed", id: item.key, sequence: null, message: `Unreadable stored entry: ${item.reason}` });
  }
  const count = state => entries.filter(entry => entry.state === state).length;
  const available = Boolean(cryptoProvider?.subtle);
  let status = "verified";
  if (!entries.length && !malformed.length) status = "empty";
  else if (malformed.length || count("broken")) status = "broken";
  else if (!available) status = "unavailable";
  const head = entries.at(-1) || null;
  return {
    status,
    recordCount: entries.length,
    malformedCount: malformed.length,
    counts: { verified: count("verified"), broken: count("broken"), unavailable: count("not verifiable") },
    chainHead: head?.recordHash || null,
    headSequence: head?.sequence ?? null,
    verifiedAt: available && entries.length ? now().toISOString() : null,
    issues,
    entries
  };
}

export const CHAIN_CAN_SHOW = [
  "A saved record was edited after it was sealed, without its hashes being recalculated.",
  "A record in the middle of the chain is missing or out of order.",
  "A stored image no longer matches the hash in its record."
];

export const CHAIN_CANNOT_SHOW = [
  "Who made a record. Operator identifiers are typed in, not authenticated.",
  "When it was made. Times come from this device's clock, which can be changed.",
  "That the newest records were deleted. Removing records from the end leaves a shorter chain that still verifies.",
  "That someone with access to this browser did not rewrite records and recalculate every hash."
];
