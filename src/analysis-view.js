import { calibrationSteps, INCONCLUSIVE_REASONS, profileDistances } from "./core/classifier.js";
import { QUALITY_ISSUES, QUALITY_LIMITS } from "./core/image.js";
import { button, escapeHtml, outcomeBadge, swatch } from "./ui.js";

/** One row per check. `pass` is null when the check has not run. */
export function qualityChecks(analysis) {
  const quality = analysis?.quality || {};
  const issues = new Set((analysis?.issues || []).map(text => QUALITY_ISSUES.find(issue => issue.message === text)?.code));
  const measured = value => Number.isFinite(value);
  const reference = analysis?.regions?.referenceRgb;
  const reaction = analysis?.regions?.reactionRgb;
  return [
    { label: "Light level", value: quality.brightness, limit: `at least ${QUALITY_LIMITS.minBrightness} of 255`,
      pass: measured(quality.brightness) ? !issues.has("low-light") : null },
    { label: "Glare", value: measured(quality.glareFraction) ? `${(quality.glareFraction * 100).toFixed(1)}% near-white` : null,
      limit: `at most ${QUALITY_LIMITS.maxGlareFraction * 100}%`, pass: measured(quality.glareFraction) ? !issues.has("glare") : null },
    { label: "Focus", value: quality.blurVariance, limit: `edge variance at least ${QUALITY_LIMITS.minBlurVariance}`,
      pass: measured(quality.blurVariance) ? !issues.has("blur") : null },
    { label: "Reference patch", value: reference ? `darkest channel ${Math.min(...reference)}` : null,
      limit: `every channel at least ${QUALITY_LIMITS.minReferenceChannel}`,
      pass: !analysis ? null : Boolean(reference) && !issues.has("dark-reference") && analysis.calibrationStatus === "calibrated" },
    { label: "Reaction region", value: reaction ? "measured" : null, limit: "at least 4 × 4 pixels",
      pass: !analysis ? null : Boolean(reaction) }
  ];
}

export function checksTable(analysis) {
  const state = pass => (pass === null ? '<span class="check check-none">Not run</span>' : pass
    ? '<span class="check check-pass">✓ Pass</span>' : '<span class="check check-fail">✕ Fail</span>');
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th scope="col">Check</th><th scope="col">Measured</th><th scope="col">Limit</th><th scope="col">Result</th></tr></thead><tbody>${qualityChecks(analysis)
    .map(row => `<tr><th scope="row">${row.label}</th><td>${escapeHtml(row.value ?? "—")}</td><td>${row.limit}</td><td>${state(row.pass)}</td></tr>`).join("")}</tbody></table></div>`;
}

export function scoreText(result) {
  if (result?.distance == null) return "No distance calculated";
  return `Distance ${result.distance} RGB units · closeness score ${Number(result.confidence || 0).toFixed(2)} of 1`;
}

export function resultPanel(analysis) {
  const { result, issues = [] } = analysis;
  const reason = INCONCLUSIVE_REASONS[result.reasonCode];
  return `<section class="result-panel result-${escapeHtml(result.classification)}" aria-label="Suggested result">
    <div class="result-top"><span>Suggested result</span>${outcomeBadge(result.classification)}</div>
    ${reason ? `<h3>${reason}</h3>` : ""}
    ${issues.length > 1 ? `<p>No result was inferred.</p><ul>${issues.map(issue => `<li>${escapeHtml(issue)}</li>`).join("")}</ul>` : `<p>${escapeHtml(result.explanation)}</p>`}
    <p class="hint">${scoreText(result)}. The score only restates colour distance. It is not a probability or an accuracy figure.</p>
  </section>`;
}

/** `comparison` holds the profile values used: { referenceWhite, expected, thresholds }. */
export function calibrationPanel(analysis, comparison) {
  const reference = analysis?.regions?.referenceRgb;
  const reaction = analysis?.regions?.reactionRgb;
  if (!reference || !reaction) return `<p class="muted">Colour values appear here once both regions have been measured.</p>`;
  const swatches = [swatch(reference, "Measured reference"), swatch(reaction, "Measured reaction")];
  if (!comparison) {
    return `<div class="swatches">${swatches.join("")}${swatch(analysis.result.calibratedRgb, "Calibrated reaction")}</div><p class="muted">This record was saved before profile values were stored with each record, so the calculation cannot be shown.</p>`;
  }
  const steps = analysis.calibrationStatus === "calibrated"
    ? calibrationSteps({ referenceRgb: reference, reactionRgb: reaction, referenceWhite: comparison.referenceWhite }) : null;
  if (!steps) return `<div class="swatches">${swatches.join("")}</div><p class="muted">No calibration was applied because the reference patch is unusable.</p>`;
  const calibrated = steps.map(step => step.calibrated);
  const distances = profileDistances(calibrated, comparison.expected);
  const { thresholds } = comparison;
  const used = analysis.issues?.length === 0;
  return `<div class="swatches">${swatches.join("")}${swatch(calibrated, "Calibrated reaction")}${swatch(comparison.expected.positive, "Profile positive")}${swatch(comparison.expected.negative, "Profile negative")}</div>
    ${used ? "" : '<p class="inline-warning">A quality check failed, so these values were not used to suggest a result.</p>'}
    <div class="table-wrap"><table class="data-table numeric"><caption>Calibrated value = reaction × (profile reference ÷ measured reference), limited to 0–255</caption>
      <thead><tr><th scope="col">Channel</th><th scope="col">Reaction</th><th scope="col">Profile ref.</th><th scope="col">Measured ref.</th><th scope="col">Factor</th><th scope="col">Calibrated</th></tr></thead>
      <tbody>${steps.map(step => `<tr><th scope="row">${step.channel}</th><td>${step.reaction.toFixed(1)}</td><td>${step.targetReference}</td><td>${step.measuredReference.toFixed(1)}</td><td>${step.factor.toFixed(3)}</td><td>${step.calibrated.toFixed(1)}${step.clamped ? " (limited)" : ""}</td></tr>`).join("")}</tbody></table></div>
    <div class="table-wrap"><table class="data-table"><caption>Comparison with the profile thresholds</caption>
      <thead><tr><th scope="col">Measure</th><th scope="col">Value</th><th scope="col">Threshold</th></tr></thead><tbody>
      <tr><th scope="row">Distance to positive colour</th><td>${distances.positive.toFixed(1)}</td><td rowspan="2">nearest must be ${thresholds.maxDistance} or less</td></tr>
      <tr><th scope="row">Distance to negative colour</th><td>${distances.negative.toFixed(1)}</td></tr>
      <tr><th scope="row">Gap between the two</th><td>${Math.abs(distances.positive - distances.negative).toFixed(1)}</td><td>${thresholds.minSeparation} or more</td></tr>
      <tr><th scope="row">Closeness score</th><td>${Math.max(0, 1 - Math.min(distances.positive, distances.negative) / thresholds.maxDistance).toFixed(2)}</td><td>${thresholds.minimumConfidence} or more</td></tr></tbody></table></div>`;
}

/** Shared by New test, Quality and the practice flow. `key` is "draft" or "practice". */
export function regionEditor(session, key) {
  const mode = (name, number, label) => `<button type="button" class="region-button region-${name}" data-action="region-mode" data-session="${key}" data-mode="${name}" aria-pressed="${session.regionMode === name}"><b>${number}</b><span>${label}<small>${session.regions[name] ? "Marked. Draw again to replace." : "Not marked"}</small></span></button>`;
  const ready = session.regions.reference && session.regions.reaction;
  return `<div class="region-editor">
    <div class="region-modes" role="group" aria-label="Region to mark">${mode("reference", 1, "Reference patch")}${mode("reaction", 2, "Reaction area")}</div>
    <div class="canvas-wrap"><canvas data-canvas="${key}" id="canvas-${key}" tabindex="0" role="application" aria-label="Test image. Drag to mark the ${session.regionMode} region, or use the arrow keys to move it and Shift with arrow keys to resize it." aria-describedby="canvas-help-${key}"></canvas></div>
    <p class="hint" id="canvas-help-${key}">Drag a box on the image. With a keyboard, focus the image and press an arrow key to place the box, arrows to move it, and Shift + arrows to resize it.</p>
    <div class="button-row">${button("Clear regions", "clear-regions", { data: { session: key }, disabled: !session.regions.reference && !session.regions.reaction })}
    ${button(session.analyzing ? "Analysing…" : session.analysis ? "Run analysis again" : "Run analysis", "analyze", { tone: session.analysis ? "secondary" : "primary", data: { session: key }, disabled: !ready || session.analyzing })}</div>
    ${session.error ? `<p class="form-error" role="alert">${escapeHtml(session.error)}</p>` : ""}
  </div>`;
}
