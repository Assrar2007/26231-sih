import { CLASSIFIER_VERSION } from "./classifier.js";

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

export async function hashImage(file) {
  if (!file || typeof file.arrayBuffer !== "function") throw new Error("Original image data is unavailable for hashing.");
  return sha256Hex(await file.arrayBuffer());
}

export function createRecordDraft({ id, sequence, previousHash, operatorId, profile, capturedAt, location, file, analysis, review, imageHash, createdAt }) {
  const record = {
    id,
    sequence,
    operatorId,
    kit: {
      profileId: profile.id,
      name: profile.name,
      type: profile.kitType,
      profileVersion: profile.version,
      classifierVersion: CLASSIFIER_VERSION,
      source: profile.source
    },
    capture: {
      capturedAt,
      createdAt,
      location: { status: location.status, value: location.value || null },
      image: {
        storageKey: id,
        sha256: imageHash,
        mimeType: file.type,
        sizeBytes: file.size
      }
    },
    analysis: {
      suggestedOutcome: analysis.result.classification,
      confidence: analysis.result.confidence,
      distance: analysis.result.distance,
      calibratedRgb: analysis.result.calibratedRgb,
      referenceRgb: analysis.regions?.referenceRgb?.map(Math.round) || null,
      reactionRgb: analysis.regions?.reactionRgb?.map(Math.round) || null,
      calibrationStatus: analysis.calibrationStatus || "failed",
      explanation: analysis.result.explanation,
      quality: analysis.quality,
      qualityIssues: analysis.issues
    },
    review: {
      suggestedOutcome: analysis.result.classification,
      finalOutcome: review.finalOutcome,
      changed: review.finalOutcome !== analysis.result.classification,
      reason: review.reason || null,
      reviewedAt: createdAt
    },
    integrity: { previousHash: previousHash || null, recordHash: null },
    signing: { status: "unavailable", note: "No trusted signing key or server is configured." }
  };
  return record;
}

export async function sealRecord(record, cryptoProvider = globalThis.crypto) {
  const sealed = structuredClone(record);
  sealed.integrity.recordHash = null;
  sealed.integrity.recordHash = await sha256Hex(canonicalize(sealed), cryptoProvider);
  return sealed;
}

export async function verifyRecordChain(records, cryptoProvider = globalThis.crypto) {
  const ordered = [...records].sort((a, b) => Number(a?.sequence) - Number(b?.sequence));
  const states = new Map();
  if (!cryptoProvider?.subtle) {
    for (const [index, record] of ordered.entries()) {
      states.set(typeof record?.id === "string" ? record.id : `invalid-${index + 1}`, "not verifiable");
    }
    return states;
  }
  let previousHash = null;
  let expectedSequence = 1;
  let chainBroken = false;
  for (const record of ordered) {
    const id = typeof record?.id === "string" ? record.id : `invalid-${expectedSequence}`;
    let status = "verified";
    try {
      if (!Number.isInteger(record.sequence) || record.sequence !== expectedSequence) {
        status = "broken";
      } else if (record.integrity?.previousHash !== previousHash) {
        status = "broken";
      } else {
        const expectedHash = record.integrity?.recordHash;
        const candidate = structuredClone(record);
        candidate.integrity.recordHash = null;
        const actualHash = await sha256Hex(canonicalize(candidate), cryptoProvider);
        if (typeof expectedHash !== "string" || actualHash !== expectedHash) status = "broken";
      }
    } catch {
      status = "broken";
    }
    if (status === "broken") chainBroken = true;
    states.set(id, chainBroken ? "broken" : status);
    previousHash = typeof record?.integrity?.recordHash === "string" ? record.integrity.recordHash : null;
    expectedSequence += 1;
  }
  return states;
}
