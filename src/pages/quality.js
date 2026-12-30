import { calibrationPanel, checksTable, regionEditor, resultPanel } from "../analysis-view.js";
import { effectiveStatus } from "../core/profiles.js";
import { isTraining } from "../core/records.js";
import { sortRecords } from "../core/search.js";
import {
  button, emptyState, escapeHtml, facts, imageStatusText, linkButton, pageHeading, recordLinks, recordNotFound, recordPicker, statusBadge
} from "../ui.js";
import { recordProfileStatus } from "./record.js";

/** Rebuilds the analysis shape from what was stored with a record. Nothing is re-measured. */
export function storedAnalysis(record) {
  const stored = record.analysis || {};
  return {
    quality: stored.quality, issues: stored.qualityIssues || [], calibrationStatus: stored.calibrationStatus,
    regions: { referenceRgb: stored.referenceRgb, reactionRgb: stored.reactionRgb },
    result: {
      classification: stored.suggestedOutcome || "inconclusive", confidence: stored.confidence, distance: stored.distance,
      calibratedRgb: stored.calibratedRgb, explanation: stored.explanation || "No explanation stored.", reasonCode: stored.reasonCode
    }
  };
}

function assumptions(name, status, comparison) {
  if (!comparison) return `<section class="card"><h2>Assumptions used</h2>${facts([["Profile", `${escapeHtml(name)} ${statusBadge(status)}`], ["Thresholds", "Not stored with this record"]])}</section>`;
  const { thresholds } = comparison;
  return `<section class="card"><h2>Assumptions used</h2>${facts([
    ["Profile", `${escapeHtml(name)} ${statusBadge(status)}`],
    ["Maximum colour distance", thresholds.maxDistance], ["Minimum gap", thresholds.minSeparation], ["Minimum closeness score", thresholds.minimumConfidence]
  ])}<ul class="plain-list"><li>Quality limits are rules of thumb chosen for this prototype. They have not been validated.</li><li>Calibration scales each colour channel using one patch. It reduces some colour cast. It does not remove differences between cameras, uneven light, or automatic phone processing.</li><li>Passing every check does not make a result correct.</li></ul></section>`;
}

const regionBox = (region, name, label) => (region ? `<span class="roi roi-${name}" style="left:${region.x * 100}%;top:${region.y * 100}%;width:${region.width * 100}%;height:${region.height * 100}%"><b>${label}</b></span>` : "");

export function renderQuality(state, id) {
  const { records, draft, profile, detail } = state;
  const heading = pageHeading("Quality & calibration", "See what was measured and why a result was, or was not, suggested.");
  const picker = records.length ? `<section class="card picker-bar">${recordPicker(sortRecords(records), "quality", id, "Inspect", draft.file ? "Current unsaved test" : "New image")}</section>` : "";

  if (id) {
    const record = records.find(item => item.id === id);
    if (!record) return `${heading}${picker}<section class="card">${recordNotFound()}</section>`;
    const analysis = storedAnalysis(record);
    const comparison = record.kit?.comparison || null;
    const regions = record.analysis?.regions;
    return `${heading}${picker}${isTraining(record) ? '<div class="training-banner">Training example. Not a field test.</div>' : ""}
      <div class="two-column wide-left"><section class="card"><div class="card-head"><h2>Record ${escapeHtml(record.sequence)}</h2><a href="${recordLinks(id).detail}">Open record</a></div>
        ${detail.imageUrl ? `<div class="region-figure"><img src="${escapeHtml(detail.imageUrl)}" alt="Saved test image with marked regions">${regionBox(regions?.reference, "reference", "1 Reference")}${regionBox(regions?.reaction, "reaction", "2 Reaction")}</div>` : `<div class="image-missing">${detail.imageStatus ? "Original image unavailable" : "Loading image…"}</div>`}
        <p class="hint">${imageStatusText(detail.imageStatus)} ${regions ? "" : "Region positions were not stored in this older record."} Saved records are sealed, so regions can only be changed before saving.</p></section>
        <div class="stack">${resultPanel(analysis)}<section class="card"><h2>Quality checks</h2>${checksTable(analysis)}</section></div></div>
      <div class="two-column wide-left"><section class="card"><h2>Colour calculation</h2>${calibrationPanel(analysis, comparison)}</section>${assumptions(record.kit?.name || "Unknown", recordProfileStatus(record), comparison)}</div>`;
  }

  if (!draft.file) {
    return `${heading}${picker}<section class="card">${emptyState("Nothing to inspect yet", "Choose an image to start a test here, or pick a saved record. You can change the regions and run the analysis as often as you like before saving.", `${button("Choose an image", "browse", { tone: "primary" })}${linkButton("Practise instead", "#capture-guide")}`)}
      ${draft.error ? `<p class="form-error" role="alert">${escapeHtml(draft.error)}</p>` : ""}<input id="image-file" data-image-input hidden type="file" accept="image/jpeg,image/png,image/webp" aria-label="Choose a test image"></section>${assumptions(profile.name, effectiveStatus(profile), profile)}`;
  }
  return `${heading}${picker}<div class="two-column wide-left"><section class="card"><div class="card-head"><h2>Current unsaved test</h2>${draft.analysis ? button("Continue to review", "open-review", { tone: "primary", small: true }) : linkButton("Back to test", "#new-test", "secondary", true)}</div>${regionEditor(draft, "draft")}</section>
      <div class="stack">${draft.analysis ? resultPanel(draft.analysis) : '<section class="card"><h2>No result yet</h2><p class="muted">Mark both regions, then run the analysis.</p></section>'}<section class="card"><h2>Quality checks</h2>${checksTable(draft.analysis)}</section></div></div>
    <div class="two-column wide-left"><section class="card"><h2>Colour calculation</h2>${calibrationPanel(draft.analysis, profile)}</section>${assumptions(profile.name, effectiveStatus(profile), profile)}</div>`;
}
