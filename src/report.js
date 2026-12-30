import { DISCLAIMER } from "./core/exports.js";
import { CHAIN_CANNOT_SHOW } from "./core/integrity.js";
import { VALIDATION_STATUSES } from "./core/profiles.js";
import { isTraining } from "./core/records.js";
import { recordLocation, recordProfileStatus } from "./pages/record.js";
import { escapeHtml, formatDate, formatRgb } from "./ui.js";

const rows = entries => `<table>${entries.map(([label, value]) => `<tr><th scope="row">${label}</th><td>${escapeHtml(value ?? "Unavailable")}</td></tr>`).join("")}</table>`;

/** Every stored value passes through escapeHtml, because records can hold anything an operator typed. */
export function recordReport(record, { chainState, imageState, imageUrl, printedAt }) {
  const review = record.review || {};
  return `<article class="report"><p class="report-label">${isTraining(record) ? "TRAINING EXAMPLE · NOT A FIELD TEST" : "PROTOTYPE · PRESUMPTIVE RESULT ONLY"}</p>
    <h1>Field test record ${escapeHtml(record.sequence)}</h1><p>${DISCLAIMER}</p>
    ${rows([["Record ID", record.id], ["Suggested by the app", record.analysis?.suggestedOutcome], ["Reviewed outcome", review.finalOutcome],
      ["Suggestion changed", review.changed ? `Yes. Reason: ${review.reason || "none recorded"}` : "No"], ["Explanation", record.analysis?.explanation],
      ["Captured (device clock)", formatDate(record.capture?.capturedAt)], ["Operator identifier (typed in)", record.operatorId], ["Location", recordLocation(record)],
      ["Kit profile", `${record.kit?.name || "Unknown"} · ${VALIDATION_STATUSES[recordProfileStatus(record)]?.label || "Unverified"}`], ["Calibration", record.analysis?.calibrationStatus],
      ["Measured reference / reaction RGB", `${formatRgb(record.analysis?.referenceRgb)} / ${formatRgb(record.analysis?.reactionRgb)}`],
      ["Quality issues", record.analysis?.qualityIssues?.join(" ") || "None found"]])}
    ${imageUrl ? `<img src="${escapeHtml(imageUrl)}" alt="Original test image">` : "<p>Original image unavailable.</p>"}
    ${rows([["Record chain check", chainState || "not verifiable"], ["Stored image check", imageState || "not checked"], ["Record hash (SHA-256)", record.integrity?.recordHash],
      ["Previous record hash", record.integrity?.previousHash || "None (first record)"], ["Image hash (SHA-256)", record.capture?.image?.sha256], ["Digital signature", "Unavailable"]])}
    <p>Printed ${escapeHtml(formatDate(printedAt))}</p></article>`;
}

export function auditReport(report, { imageStates, printedAt }) {
  return `<article class="report"><p class="report-label">PROTOTYPE · LOCAL INTEGRITY CHECK · NOT SIGNED</p><h1>Integrity audit summary</h1>
    ${rows([["Chain status", report.status], ["Checked", formatDate(report.verifiedAt)], ["Records", report.recordCount], ["Verified / broken / not verifiable", `${report.counts.verified} / ${report.counts.broken} / ${report.counts.unavailable}`],
      ["Unreadable entries", report.malformedCount], ["Chain head", report.chainHead || "None"], ["Digital signatures", "Unavailable"]])}
    ${report.issues.length ? `<h2>Problems</h2><ul>${report.issues.map(issue => `<li>${escapeHtml(issue.sequence == null ? issue.id : `Record ${issue.sequence}`)}: ${escapeHtml(issue.message)}</li>`).join("")}</ul>` : ""}
    <h2>Records</h2><table><thead><tr><th>No.</th><th>Record hash</th><th>Chain</th><th>Image</th></tr></thead><tbody>${report.entries.map(entry => `<tr><td>${escapeHtml(entry.sequence)}</td><td class="report-hash">${escapeHtml(entry.recordHash || "None")}</td><td>${escapeHtml(entry.state)}</td><td>${escapeHtml(imageStates.get(entry.id) || "not checked")}</td></tr>`).join("")}</tbody></table>
    <h2>What this check cannot show</h2><ul>${CHAIN_CANNOT_SHOW.map(item => `<li>${item}</li>`).join("")}</ul><p>Printed ${escapeHtml(formatDate(printedAt))}</p></article>`;
}
