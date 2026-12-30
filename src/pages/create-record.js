import { checksTable, regionEditor, resultPanel } from "../analysis-view.js";
import { OUTCOMES } from "../core/insights.js";
import { effectiveStatus } from "../core/profiles.js";
import { button, capitalize, escapeHtml, facts, formatDate, linkButton, options, outcomeBadge, pageHeading, statusBadge } from "../ui.js";

const STEPS = ["Details and image", "Mark and analyse", "Review and save"];

export function locationText(location) {
  return {
    consented: `Device location recorded: ${location.value}. It has not been independently checked.`,
    manual: "Enter a description below.",
    denied: "Location permission was denied. No coordinates were recorded. You can enter a description or save without one.",
    pending: "Waiting for your browser's location prompt…"
  }[location.status] || "Not recorded. Fieldnote only asks for your location when you press the button.";
}

function detailsStep(session, profile, profiles) {
  return `<h2>Details and image</h2>
    <div class="form-grid">
      <div class="field"><label for="operator-id">Operator identifier</label><input id="operator-id" data-field="operatorId" autocomplete="off" maxlength="80" value="${escapeHtml(session.operatorId)}" required aria-describedby="operator-hint"><span class="hint" id="operator-hint">Typed in, not authenticated.</span></div>
      <div class="field"><label for="kit-profile">Kit profile</label><select id="kit-profile" data-profile-select>${options(profiles.map(item => [item.id, item.name]), profile.id)}</select><span class="hint">${statusBadge(effectiveStatus(profile))} <a href="#profiles">Inspect profile values</a></span></div>
    </div>
    <div class="field"><span class="field-label">Test image</span>
      ${session.file ? `<div class="image-ready"><canvas data-canvas-static aria-hidden="true"></canvas>${facts([
        ["File", escapeHtml(session.file.name)],
        ["Size", `${session.imageDimensions.width} × ${session.imageDimensions.height} · ${Math.max(1, Math.round(session.file.size / 1024))} KB`],
        ["Added", `${escapeHtml(formatDate(session.capturedAt))} (this device's clock)`]
      ])}</div>` : `<div class="drop-zone"><div class="card-strip" aria-hidden="true"><i></i><i></i><i></i><i></i></div><p>JPEG, PNG or WebP, up to 20 MB. Keep the reference card and test area in the same photo.</p></div>`}
      <div class="button-row">${button(session.file ? "Retake with camera" : "Use camera", "camera", { tone: session.file ? "secondary" : "primary" })}${button(session.file ? "Choose a different file" : "Choose a file", "browse")}</div>
      <input id="image-camera" data-image-input hidden type="file" accept="image/jpeg,image/png,image/webp" capture="environment" aria-label="Take a test photo"><input id="image-file" data-image-input hidden type="file" accept="image/jpeg,image/png,image/webp" aria-label="Choose a test image">
      <span class="hint">On a computer, "Use camera" may open the file chooser instead.</span></div>
    ${session.error ? `<p class="form-error" role="alert">${escapeHtml(session.error)}</p>` : ""}
    <div class="step-actions"><span></span>${button("Continue to marking", "step-mark", { tone: "primary" })}</div>`;
}

function markStep(session) {
  return `<h2>Mark and analyse</h2><p class="muted">Mark a plain, light patch on the reference card, then the reaction area. Fieldnote does not find these for you.</p>
    <div class="editor-layout">${regionEditor(session, "draft")}
      <div class="editor-side">${session.analysis ? `${resultPanel(session.analysis)}<details><summary>Quality checks</summary>${checksTable(session.analysis)}</details>${linkButton("See the colour calculation", "#quality")}` : `<div class="tip"><strong>Good regions</strong><p>Stay inside one flat colour. Avoid borders, printed text, shadows and shiny spots.</p></div>`}</div></div>
    <div class="step-actions">${button("Back", "step-details")}${button("Review result", "step-review", { tone: "primary", disabled: !session.analysis || session.analyzing })}</div>`;
}

function reviewStep(session) {
  const suggested = session.analysis.result.classification;
  const changed = session.reviewChoice !== suggested;
  const { location } = session;
  return `<h2>Review and save</h2>
    <div class="compare"><div><span>Suggested by the app</span>${outcomeBadge(suggested)}<p>${escapeHtml(session.analysis.result.explanation)}</p></div>
      <fieldset><legend>Your reviewed outcome</legend><div class="choice-row">${OUTCOMES.map(value => `<label class="choice"><input type="radio" name="final-outcome" value="${value}"${session.reviewChoice === value ? " checked" : ""}><span>${capitalize(value)}</span></label>`).join("")}</div>
      ${changed ? `<div class="field"><label for="review-reason">Reason for changing the suggestion</label><textarea id="review-reason" data-field="reviewReason" maxlength="500" rows="3" required>${escapeHtml(session.reviewReason)}</textarea><span class="hint">Required. Saved with both outcomes.</span></div>` : ""}</fieldset></div>
    <fieldset class="location"><legend>Location (optional)</legend><p role="status">${escapeHtml(locationText(location))}</p>
      <div class="button-row">${button("Use device location", "request-location", { disabled: location.status === "pending" })}${button("Enter a description", "manual-location")}${location.status === "unavailable" ? "" : button("Remove location", "clear-location")}</div>
      ${location.status === "manual" ? `<div class="field"><label for="manual-location">Location description</label><input id="manual-location" data-field="manualLocation" maxlength="160" value="${escapeHtml(location.value)}"></div>` : ""}</fieldset>
    <p class="inline-warning">Saving seals this record in this browser. It cannot be edited afterwards. It is a presumptive observation, not a confirmed identification.</p>
    ${session.error ? `<p class="form-error" role="alert">${escapeHtml(session.error)}</p>` : ""}
    <div class="step-actions">${button("Back", "step-mark")}${button("Save record", "save-record", { tone: "primary" })}</div>`;
}

export function renderNewTest({ draft, profile, profiles }) {
  const steps = STEPS.map((title, index) => {
    const number = index + 1;
    return `<li class="${number < draft.stage ? "done" : number === draft.stage ? "current" : ""}"${number === draft.stage ? ' aria-current="step"' : ""}><b>${number < draft.stage ? "✓" : number}</b><span>${title}</span></li>`;
  }).join("");
  const body = draft.stage === 3 && draft.analysis ? reviewStep(draft) : draft.stage === 2 && draft.file ? markStep(draft) : detailsStep(draft, profile, profiles);
  return `${pageHeading("New test", "Record one presumptive field test.", draft.file ? button("Discard test", "discard-draft") : linkButton("Capture guide", "#capture-guide"))}
    <article class="card workflow"><ol class="steps" aria-label="Progress">${steps}</ol>${body}</article>`;
}
