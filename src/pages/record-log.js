import { routeHref } from "../core/routes.js";
import { activeFilterCount, filterRecords, sortRecords, SORTS } from "../core/search.js";
import {
  button, emptyState, escapeHtml, formatDate, integrityBadge, linkButton, options, outcomeBadge, pageHeading, plural, trainingBadge
} from "../ui.js";

const select = (name, label, entries, filters) => `<div class="field"><label for="filter-${name}">${label}</label><select id="filter-${name}" data-filter="${name}">${options([["", "Any"], ...entries], filters[name])}</select></div>`;
const input = (name, label, type, filters) => `<div class="field"><label for="filter-${name}">${label}</label><input id="filter-${name}" data-filter="${name}" type="${type}" autocomplete="off" value="${escapeHtml(filters[name])}"></div>`;

/** Rendered separately so typing in a filter never rebuilds the field being typed in. */
export function renderLogResults({ records, integrityStates, filters, sort }) {
  const matches = sortRecords(filterRecords(records, filters, integrityStates), sort);
  const active = activeFilterCount(filters);
  const count = `<p class="result-count" role="status">${active ? `${matches.length} of ${plural(records.length, "record")}` : plural(records.length, "record")}${active ? ` · ${plural(active, "filter")} on` : ""}</p>`;
  if (!records.length) return `<section class="card">${emptyState("No records yet", "Saved tests are listed here with their outcome and integrity status.", linkButton("Start new test", "#new-test", "primary"))}</section>`;
  if (!matches.length) return `${count}<section class="card">${emptyState("No records match", "Try removing a filter or widening the dates.", button("Clear filters", "clear-filters", { tone: "primary" }))}</section>`;
  return `${count}<section class="card table-card"><table class="log-table"><thead><tr><th scope="col">Record</th><th scope="col">Captured</th><th scope="col">Operator</th><th scope="col">Kit profile</th><th scope="col">Suggested</th><th scope="col">Reviewed</th><th scope="col">Calibration</th><th scope="col">Integrity</th></tr></thead><tbody>${matches.map(record => `<tr>
    <td data-label="Record"><a href="${routeHref("record", record.id)}" title="${escapeHtml(record.id)}">${escapeHtml(record.sequence)} · ${escapeHtml(record.id.slice(0, 11))}</a>${trainingBadge(record)}</td>
    <td data-label="Captured">${escapeHtml(formatDate(record.capture?.capturedAt))}</td>
    <td data-label="Operator">${escapeHtml(record.operatorId || "Unavailable")}</td>
    <td data-label="Kit profile">${escapeHtml(record.kit?.name || "Unknown profile")}</td>
    <td data-label="Suggested">${outcomeBadge(record.analysis?.suggestedOutcome)}</td>
    <td data-label="Reviewed">${outcomeBadge(record.review?.finalOutcome)}${record.review?.changed ? '<small class="changed">Changed by operator</small>' : ""}</td>
    <td data-label="Calibration">${record.analysis?.calibrationStatus === "calibrated" ? "Calibrated" : "Failed"}</td>
    <td data-label="Integrity">${integrityBadge(integrityStates.get(record.id))}</td></tr>`).join("")}</tbody></table></section>`;
}

export function renderTestLog(state) {
  const { records, filters, sort } = state;
  const kits = [...new Map(records.filter(record => record.kit?.profileId).map(record => [record.kit.profileId, record.kit.name || record.kit.profileId]))];
  const outcomes = [["positive", "Positive"], ["negative", "Negative"], ["inconclusive", "Inconclusive"]];
  const detailed = ["kit", "dateFrom", "dateTo", "reviewStatus", "calibration", "integrity", "recordType", "attention"].some(key => filters[key]);
  return `${pageHeading("Test log", "Every record saved in this browser.", linkButton("Start new test", "#new-test", "primary"))}
    ${records.length ? `<section class="card filters" aria-label="Filters">
      <div class="filter-grid">${input("query", "Search", "search", filters)}${input("operator", "Operator identifier", "text", filters)}${select("result", "Reviewed outcome", outcomes, filters)}
        <div class="field"><label for="log-sort">Sort by</label><select id="log-sort" data-sort>${options(Object.entries(SORTS), sort)}</select></div></div>
      <details${detailed ? " open" : ""}><summary>More filters</summary><div class="filter-grid">
        ${input("dateFrom", "Captured from", "date", filters)}${input("dateTo", "Captured to", "date", filters)}${select("kit", "Kit profile", kits, filters)}
        ${select("reviewStatus", "Operator review", [["corrected", "Changed the suggestion"], ["unchanged", "Kept the suggestion"]], filters)}
        ${select("calibration", "Calibration", [["calibrated", "Calibrated"], ["failed", "Failed"]], filters)}
        ${select("integrity", "Chain integrity", [["verified", "Verified locally"], ["broken", "Broken"], ["not verifiable", "Not verifiable"]], filters)}
        ${select("recordType", "Record type", [["field", "Field tests"], ["training", "Training examples"]], filters)}
        ${select("attention", "Needing review", [["yes", "Only flagged records"]], filters)}</div></details>
      <div class="button-row">${button("Clear filters", "clear-filters")}</div></section>` : ""}
    <div id="log-results">${renderLogResults(state)}</div>`;
}
