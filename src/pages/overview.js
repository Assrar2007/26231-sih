import { attentionReasons, OUTCOMES, summarize } from "../core/insights.js";
import { effectiveStatus } from "../core/profiles.js";
import { isTraining } from "../core/records.js";
import { logHref, routeHref } from "../core/routes.js";
import { sortRecords } from "../core/search.js";
import {
  capitalize, emptyState, escapeHtml, formatDate, integrityBadge, linkButton, notice, outcomeBadge, pageHeading, plural, statusBadge
} from "../ui.js";

const integrityLine = report => ({
  empty: "Starts with your first saved record.",
  verified: `${plural(report.recordCount, "record")} checked on ${formatDate(report.verifiedAt)}.`,
  broken: `${plural(report.issues.length, "problem")} found. New records are blocked until this is resolved.`,
  unavailable: "This browser cannot calculate SHA-256 hashes here."
}[report.status]);

export function renderOverview({ records, integrityStates, report, profile, draft }) {
  const summary = summarize(records, integrityStates);
  const field = records.filter(record => !isTraining(record));
  const recent = sortRecords(field).slice(0, 5);
  const attention = sortRecords(field)
    .map(record => ({ record, reasons: attentionReasons(record, integrityStates.get(record.id)) }))
    .filter(item => item.reasons.length).slice(0, 4);
  const segments = OUTCOMES.filter(outcome => summary.byOutcome[outcome]);

  return `${pageHeading("Overview", "Presumptive field tests saved in this browser.", `${linkButton("Capture guide", "#capture-guide")}${linkButton("Start new test", "#new-test", "primary")}`)}
    ${draft?.file ? notice("info", "You have an unsaved test in progress", "It is held in memory only and will be lost if you close or reload this page.", linkButton("Continue test", "#new-test", "primary", true)) : ""}
    <section class="readout" aria-label="Saved test summary">
      <div class="readout-total"><span>Saved field tests</span><strong>${summary.total}</strong>${summary.training ? `<small>${plural(summary.training, "training example")} not counted</small>` : ""}</div>
      <div class="readout-outcomes"><span>Reviewed outcome</span>
        ${segments.length ? `<div class="stack-bar" aria-hidden="true">${segments.map(outcome => `<i class="fill-${outcome}" style="flex-grow:${summary.byOutcome[outcome]}"></i>`).join("")}</div>` : '<div class="stack-bar stack-empty" aria-hidden="true"></div>'}
        <ul>${OUTCOMES.map(outcome => `<li><a href="${escapeHtml(logHref({ result: outcome, recordType: "field" }))}"><i class="key fill-${outcome}" aria-hidden="true"></i><b>${summary.byOutcome[outcome]}</b> ${capitalize(outcome)}</a></li>`).join("")}</ul>
      </div>
      <a class="readout-review" href="${escapeHtml(logHref({ attention: "yes", recordType: "field" }))}"><span>Needing review</span><strong>${summary.needsReview}</strong><small>Show in test log</small></a>
    </section>
    <section class="status-row" aria-label="Workspace status">
      <a class="status-item" href="#integrity"><span>Record chain</span>${integrityBadge(report.status)}<p>${integrityLine(report)}</p></a>
      <a class="status-item" href="#settings"><span>Storage</span><span class="badge badge-plain">This browser only</span><p>No sync and no backup. Clearing site data deletes everything.</p></a>
      <a class="status-item" href="#profiles"><span>Kit profile in use</span>${statusBadge(effectiveStatus(profile))}<p>${escapeHtml(profile.name)}</p></a>
      <a class="status-item" href="#integrity"><span>Digital signatures</span><span class="badge badge-plain">Unavailable</span><p>Record hashes are not signatures.</p></a>
    </section>
    ${field.length ? `<div class="two-column">
      <section class="card"><div class="card-head"><h2>Recent tests</h2><a href="#test-log">Open test log</a></div>
        <ul class="record-list">${recent.map(record => `<li><a href="${routeHref("record", record.id)}"><span class="record-main"><strong>${escapeHtml(formatDate(record.capture?.capturedAt))}</strong><small>${escapeHtml(record.kit?.name || "Unknown profile")} · record ${escapeHtml(record.sequence)}</small></span>${outcomeBadge(record.review?.finalOutcome)}</a></li>`).join("")}</ul></section>
      <section class="card"><div class="card-head"><h2>Needing review</h2></div>
        ${attention.length ? `<ul class="record-list">${attention.map(({ record, reasons }) => `<li><a href="${routeHref("record", record.id)}"><span class="record-main"><strong>Record ${escapeHtml(record.sequence)}</strong><small>${reasons.join(" · ")}</small></span></a></li>`).join("")}</ul>` : `<p class="muted">Nothing is flagged.</p>`}
        <p class="hint">Flagged when a record is inconclusive, failed calibration or a quality check, was changed by the operator, or fails its integrity check. Saved records are sealed, so flags stay.</p></section>
    </div>` : `<section class="card">${emptyState("No field tests saved yet", "Counts and recent tests will appear here once you save a record. Nothing is pre-filled. If this is your first time, practise with a drawn image before testing.", `${linkButton("Start new test", "#new-test", "primary")}${linkButton("Practise first", "#capture-guide")}`)}</section>`}`;
}
