import { isTraining } from "../core/records.js";
import { effectiveStatus } from "../core/profiles.js";
import { routeHref } from "../core/routes.js";
import { sortRecords } from "../core/search.js";
import { scoreText } from "../analysis-view.js";
import {
  button, emptyState, escapeHtml, facts, formatDate, formatRgb, imageStatusText, integrityBadge, linkButton, notice,
  outcomeBadge, pageHeading, recordLinks, recordNotFound, recordPicker, statusBadge
} from "../ui.js";

export function recordLocation(record) {
  const location = record.capture?.location;
  if (location?.status === "consented") return `${location.value} (device location, recorded with permission)`;
  if (location?.status === "manual") return `${location.value || "No description"} (typed in)`;
  return location?.status === "denied" ? "Not recorded, permission denied" : "Not recorded";
}

/** Old records have no stored status. The built-in demo is the only profile they could have used. */
export const recordProfileStatus = record => record.kit?.validationStatus || (record.kit?.profileId ? "synthetic-demo" : effectiveStatus({}));

export function renderRecordIndex({ records }) {
  if (!records.length) return `${pageHeading("Record detail", "Open one saved record.")}<section class="card">${emptyState("No records to open", "Save a test first, then open it here or from the test log.", linkButton("Start new test", "#new-test", "primary"))}</section>`;
  return `${pageHeading("Record detail", "Open one saved record.", linkButton("Search the test log", "#test-log"))}<section class="card narrow">${recordPicker(sortRecords(records), "record", "", "Choose a record", "Select a record")}</section>`;
}

export function renderRecord({ records, integrityStates, detail }, id) {
  const record = records.find(item => item.id === id);
  if (!record) return `${pageHeading("Record detail", "")}<section class="card">${recordNotFound()}</section>`;
  const integrity = integrityStates.get(id);
  const index = records.indexOf(record);
  const links = recordLinks(id);
  const review = record.review || {};
  const neighbour = (other, label) => (other ? linkButton(label, routeHref("record", other.id), "secondary", true) : "");
  return `${pageHeading(`Record ${escapeHtml(record.sequence)}`, `<code>${escapeHtml(id)}</code>`, `${neighbour(records[index - 1], "Previous")}${neighbour(records[index + 1], "Next")}${linkButton("Test log", "#test-log", "secondary", true)}`)}
    ${isTraining(record) ? '<div class="training-banner">Training example. This is a drawn practice image, not a field test.</div>' : ""}
    ${integrity === "broken" ? notice("bad", "This record's chain check failed", "Its contents, or an earlier record, changed after saving.", linkButton("See what failed", links.integrity, "secondary", true)) : ""}
    <div class="two-column wide-left">
      <section class="card">
        <div class="compare"><div><span>Suggested by the app</span>${outcomeBadge(record.analysis?.suggestedOutcome)}<p>${escapeHtml(record.analysis?.explanation || "No explanation stored.")}</p></div>
          <div><span>Reviewed by the operator</span>${outcomeBadge(review.finalOutcome)}<p>${review.changed ? `<strong>Changed.</strong> Reason: ${escapeHtml(review.reason || "none recorded")}` : isTraining(record) ? "Saved from practice without operator review." : "Suggestion kept."}</p></div></div>
        <figure class="record-image">${detail.imageUrl ? `<img src="${escapeHtml(detail.imageUrl)}" alt="Original image saved with record ${escapeHtml(record.sequence)}">` : `<div class="image-missing">${detail.imageStatus ? "Original image unavailable" : "Loading image…"}</div>`}<figcaption role="status" class="${detail.imageStatus === "broken" ? "text-bad" : ""}">${imageStatusText(detail.imageStatus)}</figcaption></figure>
        <p class="inline-warning">Presumptive only. This does not identify a substance. Confirmatory laboratory testing is required.</p>
      </section>
      <div class="stack">
        <section class="card"><h2>Test details</h2>${facts([
          ["Captured", `${escapeHtml(formatDate(record.capture?.capturedAt))}<small>Device clock, when the image was added</small>`],
          ["Operator identifier", escapeHtml(record.operatorId || "Unavailable")],
          ["Location", escapeHtml(recordLocation(record))],
          ["Kit profile", `${escapeHtml(record.kit?.name || "Unknown")} ${statusBadge(recordProfileStatus(record))}`],
          ["Calibration", record.analysis?.calibrationStatus === "calibrated" ? "Calibrated" : "Failed"],
          ["Measured reference / reaction RGB", `${formatRgb(record.analysis?.referenceRgb)} / ${formatRgb(record.analysis?.reactionRgb)}`],
          ["Colour comparison", escapeHtml(scoreText(record.analysis))],
          ["Quality issues", escapeHtml(record.analysis?.qualityIssues?.join(" ") || "None found")]
        ])}${linkButton("Inspect quality and calibration", links.quality)}</section>
        <section class="card"><h2>Integrity</h2>${facts([["Record chain", integrityBadge(integrity)], ["Digital signature", "Unavailable"]])}${linkButton("Inspect hashes", links.integrity)}</section>
        <section class="card"><h2>Export</h2><p class="muted">Exports include the operator identifier and any saved location.</p><div class="button-row">${button("Export JSON", "export-record", { data: { id } })}${button("Print report", "print-record", { data: { id } })}</div></section>
      </div>
    </div>`;
}
