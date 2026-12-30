import { CHAIN_CANNOT_SHOW } from "./integrity.js";
import { isTraining } from "./records.js";

export const DISCLAIMER = "Presumptive colorimetric field observation from a prototype. Not laboratory identification, not a digital signature, and not proof of authenticity. Confirmatory laboratory testing is required.";

/** Escaping "<" keeps the JSON valid and stops it closing a script tag if it is ever pasted into HTML. */
export function toSafeJson(value) {
  return JSON.stringify(value, null, 2).replace(/</g, "\\u003c");
}

export function safeFilename(name, extension) {
  const base = String(name).replace(/[^a-z0-9._-]+/gi, "-").replace(/^[-.]+/, "").slice(0, 100) || "fieldnote";
  return `${base}.${extension}`;
}

export function recordExport(record, { chainState, imageState, exportedAt }) {
  return {
    documentType: isTraining(record)
      ? "TRAINING EXAMPLE - not a field record"
      : "Prototype field record - presumptive only",
    exportedAt, disclaimer: DISCLAIMER,
    chainVerification: chainState || "not verifiable",
    imageVerification: imageState || "not checked",
    signature: "unavailable",
    record
  };
}

/** Hashes and chain state only: no operator, location, outcome or image content. */
export function integrityExport(report, { imageStates = new Map(), exportedAt }) {
  return {
    documentType: "Fieldnote local integrity metadata - prototype",
    exportedAt,
    notice: "Results of a local SHA-256 hash-chain check. This is not a digital signature, trusted timestamp or independent audit.",
    cannotShow: CHAIN_CANNOT_SHOW,
    status: report.status,
    verifiedAt: report.verifiedAt,
    recordCount: report.recordCount,
    malformedCount: report.malformedCount,
    chainHead: report.chainHead,
    issues: report.issues,
    records: report.entries.map(({ problems, ...entry }) => ({
      ...entry, problems: problems.map(problem => problem.message),
      imageVerification: imageStates.get(entry.id) || "not checked"
    }))
  };
}

export function workspaceExport({ records, malformed, report, profiles, exportedAt, images = null }) {
  return {
    documentType: "Fieldnote workspace export - prototype, presumptive records only",
    exportedAt, disclaimer: DISCLAIMER,
    notice: "Contains operator identifiers and any saved locations. Fieldnote cannot restore a workspace from this file.",
    integrityStatus: report.status, chainHead: report.chainHead,
    unreadableEntries: malformed,
    profiles, records,
    ...(images ? { images } : {})
  };
}

export function profileExportName(profile) {
  return `kit-profile-${profile.id}${profile.overridden ? "-local-override" : ""}`;
}
