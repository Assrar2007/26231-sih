import { CLASSIFIER_VERSION } from "./classifier.js";
import { effectiveStatus } from "./profiles.js";
import { computeRecordHash, sha256Hex } from "./hash.js";

export { canonicalize, computeRecordHash, sha256Hex } from "./hash.js";
export { verifyRecordChain } from "./integrity.js";

export const RECORD_TYPES = Object.freeze({ field: "field", training: "training" });

/** Records saved before record types existed are field records. */
export function isTraining(record) {
  return record?.recordType === RECORD_TYPES.training;
}

/** Returns a reason when a stored entry is too damaged to use, otherwise null. */
export function recordFault(record) {
  if (!record || typeof record !== "object") return "entry is not a record";
  if (typeof record.id !== "string" || !record.id) return "record ID is missing";
  if (!Number.isInteger(record.sequence)) return "sequence number is missing";
  for (const part of ["capture", "review", "analysis", "kit", "integrity"]) {
    if (!record[part] || typeof record[part] !== "object") return `${part} section is missing`;
  }
  return null;
}

export async function hashImage(file) {
  if (!file || typeof file.arrayBuffer !== "function") throw new Error("Original image data is unavailable for hashing.");
  return sha256Hex(await file.arrayBuffer());
}

export function createRecordDraft({ id, sequence, previousHash, operatorId, profile, capturedAt, location, file, regions, analysis, review, imageHash, createdAt, recordType = RECORD_TYPES.field }) {
  const record = {
    id,
    sequence,
    recordType,
    operatorId,
    kit: {
      profileId: profile.id,
      name: profile.name,
      type: profile.kitType,
      profileVersion: profile.version,
      classifierVersion: CLASSIFIER_VERSION,
      source: profile.source,
      validationStatus: effectiveStatus(profile),
      thresholdOverride: Boolean(profile.overridden),
      comparison: {
        referenceWhite: [...profile.referenceWhite],
        expected: { positive: [...profile.expected.positive], negative: [...profile.expected.negative] },
        thresholds: { ...profile.thresholds }
      }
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
      referenceRgb: analysis.regions?.referenceRgb || null,
      reactionRgb: analysis.regions?.reactionRgb || null,
      regions: regions || null,
      reasonCode: analysis.result.reasonCode || null,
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
  // Drop undefined values so the hash can be recomputed from an exported JSON copy.
  return JSON.parse(JSON.stringify(record));
}

export async function sealRecord(record, cryptoProvider = globalThis.crypto) {
  const sealed = structuredClone(record);
  sealed.integrity.recordHash = null;
  sealed.integrity.recordHash = await computeRecordHash(sealed, cryptoProvider);
  return sealed;
}
