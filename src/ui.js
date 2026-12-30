export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

export function formatDate(value, includeTime = true) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unavailable";
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric", month: "short", day: "2-digit",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit" } : {})
  }).format(date);
}

export function outcomeBadge(outcome) {
  const safe = ["positive", "negative", "inconclusive"].includes(outcome) ? outcome : "inconclusive";
  return `<span class="badge badge-${safe}">${safe[0].toUpperCase()}${safe.slice(1)}</span>`;
}

export function integrityBadge(state) {
  if (state === "verified") return '<span class="badge badge-verified">✓ Verified</span>';
  if (state === "broken") return '<span class="badge badge-broken">! Broken</span>';
  return '<span class="badge badge-unavailable">Not verifiable</span>';
}

function pageHeading(eyebrow, title, subtitle, actions = "") {
  return `<div class="page-heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p class="page-subtitle">${subtitle}</p></div>${actions ? `<div class="heading-actions">${actions}</div>` : ""}</div>`;
}

function demoBanner() {
  return `<div class="demo-banner"><span class="banner-icon">◉</span><span><strong>DEMO WORKSPACE · NO SAMPLE RECORDS</strong><br>All activity shown here comes from records saved on this device. The example kit profile and its colour values are synthetic and are not validated for field use.</span></div>`;
}

function recordLink(record, state, condensed = false) {
  const result = outcomeBadge(record.review?.finalOutcome);
  if (condensed) {
    return `<a class="record-row" href="#record/${encodeURIComponent(record.id)}"><span class="record-id">${escapeHtml(record.id)}</span><span class="record-date">${escapeHtml(formatDate(record.capture?.capturedAt))}</span><span class="record-operator">${escapeHtml(record.operatorId)}</span>${result}</a>`;
  }
  return `<tr><td class="id-cell">${escapeHtml(record.id)}</td><td>${escapeHtml(formatDate(record.capture?.capturedAt))}</td><td>${escapeHtml(record.operatorId)}</td><td>${escapeHtml(record.kit?.name || "Unknown profile")}</td><td>${result}</td><td>${integrityBadge(state)}</td><td><a class="row-link" href="#record/${encodeURIComponent(record.id)}">Open</a></td></tr>`;
}

export function renderOverview(records, integrityStates) {
  const sorted = [...records].sort((a, b) => new Date(b.capture?.capturedAt || 0) - new Date(a.capture?.capturedAt || 0));
  const countFor = outcome => records.filter(record => record.review?.finalOutcome === outcome).length;
  const broken = [...integrityStates.values()].filter(state => state === "broken").length;
  const verified = [...integrityStates.values()].filter(state => state === "verified").length;
  const notVerifiable = [...integrityStates.values()].filter(state => state === "not verifiable").length;
  const max = Math.max(1, records.length);
  const recent = sorted.slice(0, 5);
  return `${pageHeading("FIELD OPERATIONS / OVERVIEW", "Good fieldwork starts with a clear record.", "A local workspace for documenting presumptive colorimetric test results.", '<a class="button button-primary" href="#new-test"><span class="button-icon">＋</span>Start new test</a>')}
    ${demoBanner()}
    <section class="stats-grid" aria-label="Local record summary">
      <article class="card stat-card"><div class="stat-label">Records on this device</div><div class="stat-value">${records.length}</div><div class="stat-foot">Saved locally · no sample data</div></article>
      <article class="card stat-card"><div class="stat-label">Presumptive positive</div><div class="stat-value">${countFor("positive")}</div><div class="stat-foot">Human-reviewed outcome</div></article>
      <article class="card stat-card"><div class="stat-label">Presumptive negative</div><div class="stat-value">${countFor("negative")}</div><div class="stat-foot">Human-reviewed outcome</div></article>
      <article class="card stat-card"><div class="stat-label">Integrity status</div><div class="stat-value">${broken ? `${broken} <span style="font-size:14px;color:#a63c36">issue${broken === 1 ? "" : "s"}</span>` : verified ? "✓" : "—"}</div><div class="stat-foot">${records.length ? `${verified} verified · ${broken} broken · ${notVerifiable} not verifiable` : "No saved chain to verify yet"}</div></article>
    </section>
    <section class="overview-grid">
      <article class="card section-card">
        <div class="section-head"><div><h2>Recent test records</h2><p>Most recently captured on this device</p></div><a class="text-link" href="#test-log">View test log →</a></div>
        ${recent.length ? `<div class="record-list">${recent.map(record => recordLink(record, integrityStates.get(record.id), true)).join("")}</div>` : `<div class="empty-state"><div class="empty-illustration">＋</div><strong>No test records yet</strong><p>Records created in this prototype stay in this browser on this device.</p><a class="button button-primary button-small" href="#new-test">Start first test</a></div>`}
      </article>
      <article class="card section-card">
        <div class="section-head"><div><h2>Reviewed outcomes</h2><p>Category totals · local records only</p></div></div>
        <div class="result-bars">
          ${[
            ["positive", "Positive", countFor("positive")],
            ["negative", "Negative", countFor("negative")],
            ["inconclusive", "Inconclusive", countFor("inconclusive")]
          ].map(([key, label, count]) => `<div class="bar-row"><span class="bar-label"><i class="category-dot dot-${key}"></i>${label}</span><span class="bar-track"><span class="bar-fill ${key}" style="width:${Math.round(count / max * 100)}%"></span></span><span class="bar-count">${count}</span></div>`).join("")}
        </div>
        <div class="integrity-line"><span>Local hash-chain verification</span>${integrityBadge(broken ? "broken" : notVerifiable ? "not verifiable" : records.length ? "verified" : "not verifiable")}</div>
      </article>
    </section>
    <div class="integrity-card"><span aria-hidden="true">✓</span><div><strong>Presumptive only · local integrity is not proof of authenticity</strong>Results do not identify a substance with laboratory certainty. A local hash chain can reveal some edits or missing records, but is not immutable, signed, or legally admissible evidence. Confirmatory laboratory testing is required.</div></div>`;
}

function stepItem(number, title, current) {
  const status = number < current ? "done" : number === current ? "active" : "";
  return `<li class="step ${status}" aria-current="${number === current ? "step" : "false"}"><span class="step-number">${number < current ? "✓" : number}</span>${title}</li>`;
}

function checklist() {
  return `<article class="card side-panel"><div class="section-head"><div><h3>Field capture checklist</h3><p>Before you begin</p></div></div>
    <ul class="checklist"><li><span class="check-icon">1</span><span>Use the kit profile selected for this test. The included profile is synthetic demo data only.</span></li>
    <li><span class="check-icon">2</span><span>Keep the reference card and reaction area visible in the same frame.</span></li>
    <li><span class="check-icon">3</span><span>Avoid harsh glare, shadows, and movement. Mark regions manually; this prototype does not auto-detect them.</span></li>
    <li><span class="check-icon">4</span><span>Review the suggestion. Record any change with a reason before saving.</span></li></ul>
    <div class="privacy-note">Images and records are stored locally in this browser. No cloud backup, trusted signing key, or access controls are configured.</div>
  </article>`;
}

export function renderWorkflow(state) {
  const steps = `<ol class="steps" aria-label="New test steps">${stepItem(1, "Details & image", state.stage)}${stepItem(2, "Mark & analyze", state.stage)}${stepItem(3, "Review & save", state.stage)}</ol>`;
  const details = `<section class="step-panel" ${state.stage !== 1 ? "hidden" : ""} data-step-panel="1">
      <div class="eyebrow">STEP 1 OF 3</div><h2 style="margin:5px 0 6px">Set up this test</h2><p class="page-subtitle" style="font-size:10px;margin-bottom:16px">Use an operator identifier you are authorized to enter. This prototype does not authenticate identities.</p>
      <div class="form-grid">
        <div class="field"><label for="operator-id">Operator identifier <span aria-hidden="true">*</span></label><input id="operator-id" data-field="operatorId" autocomplete="off" maxlength="80" placeholder="Enter your assigned identifier" value="${escapeHtml(state.operatorId)}" required><span class="field-hint">Not saved as a real-world identity proof.</span></div>
        <div class="field"><label for="kit-profile">Kit / reference profile <span aria-hidden="true">*</span></label><select id="kit-profile" data-field="profile"><option value="demo-color-card-v1" selected>Demo color card · synthetic</option><option value="unsupported" disabled>No validated profiles available</option></select><span class="field-hint">No manufacturer-approved kit criteria are included.</span></div>
        <div class="field full"><div class="field-label">Capture image <span aria-hidden="true">*</span></div>
          ${state.file ? `<div class="capture-guide"><strong>Image ready for review</strong>${escapeHtml(state.file.name)} · added ${escapeHtml(formatDate(state.capturedAt))}. This device time is not independently trusted and is not extracted from image metadata.</div>
            <div class="image-meta"><span>${Math.round(state.file.size / 1024)} KB</span><span>${escapeHtml(state.file.type || "unknown type")}</span><span>${state.imageDimensions ? `${state.imageDimensions.width} × ${state.imageDimensions.height}` : "Loading dimensions…"}</span></div>
            <div style="margin-top:9px"><button class="button button-secondary button-small" type="button" data-action="retake">Replace image</button></div>`
            : `<div class="upload-zone"><div class="upload-icon">▧</div><strong>Capture or choose an image</strong><p>JPEG, PNG or WebP · maximum 20 MB</p><div class="upload-actions"><button class="button button-primary button-small" type="button" data-action="camera">Use camera</button><button class="button button-secondary button-small" type="button" data-action="browse">Browse files</button></div><input id="image-file" class="hidden-input" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" aria-label="Capture a test image"><input id="image-file-browse" class="hidden-input" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Choose a test image"></div>`}
        </div>
        ${state.error ? `<p class="form-error field full" role="alert">${escapeHtml(state.error)}</p>` : ""}
      </div>
      <div class="form-actions"><span class="field-hint">No GPS or operator details are invented.</span><div class="form-actions-right"><button class="button button-primary" type="button" data-action="next-details" ${!state.file ? "disabled" : ""}>Continue to image review <span>→</span></button></div></div>
    </section>`;
  const imageStep = `<section class="step-panel" ${state.stage !== 2 ? "hidden" : ""} data-step-panel="2">
      <div class="eyebrow">STEP 2 OF 3</div><h2 style="margin:5px 0 6px">Mark the two colour regions</h2><p class="page-subtitle" style="font-size:10px;margin-bottom:14px">Draw a box around a neutral reference patch on the card, then the reaction area. The app uses the average RGB colour of each box.</p>
      ${state.file ? `<div class="capture-layout"><div class="capture-canvas-wrap"><canvas class="capture-canvas" id="capture-canvas" tabindex="0" aria-label="Image preview. Drag to select the currently active region."></canvas></div>
        <div class="capture-side">
          <div class="guide-card"><strong>Expected in-frame guide</strong>Keep the reference card and test reaction together. Select the plain light reference patch; avoid text, borders, shadows and reflections. Then select only the reaction area.<div class="guide-swatch"><i class="swatch" style="background:#ededed"></i><i class="swatch" style="background:#b4c8bb"></i><i class="swatch" style="background:#d88969"></i></div><div style="margin-top:5px">Illustrative only · use the real supplied reference card.</div></div>
          <div><div class="field-label" style="margin-bottom:6px">Selection mode</div><div class="roi-controls"><button type="button" data-action="region-mode" data-mode="reference" class="roi-button ${state.regionMode === "reference" ? "active" : ""} ${state.regions.reference ? "complete" : ""}">1 · Reference patch <span>${state.regions.reference ? "Marked" : "Mark region"}</span></button><button type="button" data-action="region-mode" data-mode="reaction" class="roi-button ${state.regionMode === "reaction" ? "active" : ""} ${state.regions.reaction ? "complete" : ""}">2 · Reaction area <span>${state.regions.reaction ? "Marked" : "Mark region"}</span></button></div></div>
          <div class="guide-card"><strong>Capture checks</strong><ul class="quality-list">${(state.analysis?.quality ? [
              ["supported", "Supported image format", state.analysis.quality.supported],
              ["framing", "Reference and reaction regions marked", Boolean(state.regions.reference && state.regions.reaction)],
              ["light", `Light level · ${state.analysis.quality.brightness ?? "—"}`, state.analysis.quality.brightness >= 38],
              ["glare", `Glare · ${state.analysis.quality.glareFraction ?? "—"}`, state.analysis.quality.glareFraction <= .12],
              ["focus", `Focus heuristic · ${state.analysis.quality.blurVariance ?? "—"}`, state.analysis.quality.blurVariance >= 24]
            ] : [
              ["format", "Supported image format", true],
              ["reference", "Reference patch marked", Boolean(state.regions.reference)],
              ["reaction", "Reaction area marked", Boolean(state.regions.reaction)],
              ["light", "Low-light and glare check runs on analysis", null],
              ["focus", "Blur check runs on analysis", null]
            ]).map(([,label,pass]) => `<li class="${pass ? "pass" : ""}">${escapeHtml(label)}${pass === false ? " · review" : ""}</li>`).join("")}</ul></div>
        </div></div>
        ${state.analysis ? `<div class="analysis-result"><div class="result-header">${outcomeBadge(state.analysis.result.classification)}<span class="result-confidence">${state.analysis.result.confidence ? `${Math.round(state.analysis.result.confidence * 100)}% distance-based score` : "No confidence score"}</span></div><p>${escapeHtml(state.analysis.result.explanation)}</p>${state.analysis.regions ? `<div class="analysis-samples">Reference sample RGB ${state.analysis.regions.referenceRgb?.map(Math.round).join(", ") || "unavailable"} · Reaction sample RGB ${state.analysis.regions.reactionRgb?.map(Math.round).join(", ") || "unavailable"} · Calibrated RGB ${state.analysis.result.calibratedRgb?.join(", ") || "unavailable"}</div>` : ""}${state.analysis.issues.length ? `<ul class="quality-list" style="margin-top:8px">${state.analysis.issues.map(issue => `<li>${escapeHtml(issue)}</li>`).join("")}</ul>` : ""}</div>` : ""}
      ` : `<div class="empty-state"><strong>Image unavailable</strong><p>Return to step one to choose an image.</p></div>`}
      ${state.error ? `<p class="form-error" role="alert">${escapeHtml(state.error)}</p>` : ""}
      <div class="form-actions"><button class="button button-secondary" type="button" data-action="back-details">← Back</button><div class="form-actions-right">${state.analysis ? `<button class="button button-secondary" type="button" data-action="reanalyze">Analyze again</button>` : ""}<button class="button button-primary" type="button" data-action="analyze" ${!state.regions.reference || !state.regions.reaction || state.analyzing ? "disabled" : ""}>${state.analyzing ? "Analyzing…" : state.analysis ? "Recalculate suggestion" : "Analyze image"}</button><button class="button button-primary" type="button" data-action="next-review" ${!state.analysis || state.analyzing ? "disabled" : ""}>Review result →</button></div></div>
    </section>`;
  const review = `<section class="step-panel" ${state.stage !== 3 ? "hidden" : ""} data-step-panel="3">
      <div class="eyebrow">STEP 3 OF 3</div><h2 style="margin:5px 0 6px">Review before saving</h2><p class="page-subtitle" style="font-size:10px;margin-bottom:15px">A human-reviewed outcome is recorded separately from the machine suggestion. A correction requires a reason.</p>
      ${state.analysis ? `<div class="analysis-result" style="margin:0 0 14px"><div class="result-header"><span class="field-label">Machine suggestion</span>${outcomeBadge(state.analysis.result.classification)}<span class="result-confidence">${state.analysis.result.confidence ? `${Math.round(state.analysis.result.confidence * 100)}% score` : "No confidence score"}</span></div><p>${escapeHtml(state.analysis.result.explanation)}</p></div>` : ""}
      <div class="form-grid">
        <div class="field full"><span class="field-label">Final reviewed outcome <span aria-hidden="true">*</span></span><div class="review-choice">${["positive","negative","inconclusive"].map(value => `<label><input type="radio" name="final-outcome" value="${value}" data-field="reviewChoice" ${state.reviewChoice === value ? "checked" : ""}><span>${value[0].toUpperCase()}${value.slice(1)}</span></label>`).join("")}</div></div>
        ${state.reviewChoice !== state.analysis?.result.classification ? `<div class="field full"><label for="review-reason">Reason for correction <span aria-hidden="true">*</span></label><textarea id="review-reason" data-field="reviewReason" maxlength="500" placeholder="Explain the reason for changing the machine suggestion" required>${escapeHtml(state.reviewReason)}</textarea></div>` : ""}
        <div class="field full"><span class="field-label">Location · optional</span><div class="location-status" id="location-status">${escapeHtml(locationText(state.location))}</div><div class="upload-actions" style="justify-content:flex-start;margin-top:8px"><button class="button button-secondary button-small" type="button" data-action="request-location">Request device location</button><button class="button button-secondary button-small" type="button" data-action="manual-location">Enter manually</button><button class="button button-quiet button-small" type="button" data-action="clear-location">Mark unavailable</button></div>
          ${state.location.status === "manual" ? `<div class="field" style="margin-top:8px"><label for="manual-location">Manual location description</label><input id="manual-location" data-field="manualLocation" maxlength="160" placeholder="Enter a location label (not GPS)" value="${escapeHtml(state.location.value)}"></div>` : ""}
          <span class="field-hint">Location is requested only after you press the button. You can leave it unavailable.</span>
        </div>
      </div>
      ${state.error ? `<p class="form-error" role="alert">${escapeHtml(state.error)}</p>` : ""}
      <div class="capture-guide" style="margin-top:14px"><strong>Before confirming</strong>Capture time: ${escapeHtml(formatDate(state.capturedAt))} (device time when image was added). Saving creates a local record and SHA-256 hash chain; neither proves who created the record or when.</div>
      <div class="form-actions"><button class="button button-secondary" type="button" data-action="back-analysis">← Back to analysis</button><div class="form-actions-right"><button class="button button-primary" type="button" data-action="save-record">Confirm & save record</button></div></div>
    </section>`;
  const detailHead = pageHeading("FIELD OPERATIONS / NEW RECORD", "Create a presumptive test record", "Capture, calibrate, review and save a local field record.");
  return `${detailHead}<div class="workflow-grid"><article class="card workflow-card">${steps}${details}${imageStep}${review}</article>${checklist()}</div>`;
}

function locationText(location) {
  if (location.status === "consented") return `Location captured with your permission: ${location.value}. Device coordinates are not independently verified.`;
  if (location.status === "manual") return location.value ? `Manual location entered: ${location.value}` : "Manual location selected. Enter a location description below.";
  if (location.status === "denied") return "Location permission was denied. No coordinates were stored; you can enter a manual description or leave unavailable.";
  if (location.status === "pending") return "Waiting for your browser's location permission…";
  return "Unavailable · location has not been requested. No coordinates will be added.";
}

export function renderTestLog(records, integrityStates, filters, filteredRecords) {
  const options = Array.from(new Map(records.map(record => [record.kit?.profileId, record.kit?.name]).filter(([id]) => id)).entries());
  const dateFilters = "";
  return `${pageHeading("FIELD OPERATIONS / RECORDS", "Test log", "Search and filter saved local records. No cloud sync or sample records.", '<a class="button button-primary" href="#new-test"><span class="button-icon">＋</span>New test</a>')}
    ${demoBanner()}
    <section class="card filters-card" aria-label="Search and filters">
      <div class="filters-grid">
        <div class="filter-field"><label for="filter-query">Search record, operator, kit or result</label><input class="filter-control" id="filter-query" data-filter="query" type="search" value="${escapeHtml(filters.query)}" placeholder="Try a record ID or operator"></div>
        <div class="filter-field"><label for="filter-operator">Operator identifier</label><input class="filter-control" id="filter-operator" data-filter="operator" value="${escapeHtml(filters.operator)}" placeholder="Any operator"></div>
        <div class="filter-field"><label for="filter-result">Reviewed result</label><select class="filter-control" id="filter-result" data-filter="result"><option value="">Any result</option>${["positive","negative","inconclusive"].map(value => `<option value="${value}" ${filters.result === value ? "selected" : ""}>${value[0].toUpperCase()}${value.slice(1)}</option>`).join("")}</select></div>
        <div class="filter-field"><label for="filter-kit">Kit profile</label><select class="filter-control" id="filter-kit" data-filter="kit"><option value="">Any profile</option>${options.map(([id,name]) => `<option value="${escapeHtml(id)}" ${filters.kit === id ? "selected" : ""}>${escapeHtml(name)}</option>`).join("")}</select></div>
      </div>
      <div class="filters-advanced">
        <div class="filter-field"><label for="filter-from">Captured from</label><input class="filter-control" type="date" id="filter-from" data-filter="dateFrom" value="${escapeHtml(filters.dateFrom)}"></div>
        <div class="filter-field"><label for="filter-to">Captured through</label><input class="filter-control" type="date" id="filter-to" data-filter="dateTo" value="${escapeHtml(filters.dateTo)}"></div>
        <div class="filter-field"><label for="filter-review">Review status</label><select class="filter-control" id="filter-review" data-filter="reviewStatus"><option value="">Any review</option><option value="corrected" ${filters.reviewStatus === "corrected" ? "selected" : ""}>Corrected</option><option value="unchanged" ${filters.reviewStatus === "unchanged" ? "selected" : ""}>Unchanged</option></select></div>
        <div class="filter-field"><label for="filter-integrity">Integrity</label><select class="filter-control" id="filter-integrity" data-filter="integrity"><option value="">Any state</option><option value="verified" ${filters.integrity === "verified" ? "selected" : ""}>Verified</option><option value="broken" ${filters.integrity === "broken" ? "selected" : ""}>Broken</option><option value="not verifiable" ${filters.integrity === "not verifiable" ? "selected" : ""}>Not verifiable</option></select></div>
        <button class="button button-secondary button-small" type="button" data-action="clear-filters">Clear filters</button>
      </div>
    </section>
    <p class="record-count">${filteredRecords.length} of ${records.length} record${records.length === 1 ? "" : "s"}${dateFilters}</p>
    <section class="card table-card"><div class="table-wrap">${filteredRecords.length ? `<table class="record-table"><thead><tr><th>Record ID</th><th>Captured</th><th>Operator</th><th>Kit profile</th><th>Reviewed outcome</th><th>Integrity</th><th></th></tr></thead><tbody>${[...filteredRecords].sort((a,b) => b.sequence - a.sequence).map(record => recordLink(record, integrityStates.get(record.id))).join("")}</tbody></table>` : `<div class="table-empty">${records.length ? "No records match these filters. Adjust or clear the filters." : "No local records yet. Start a test to create the first record."}</div>`}</div></section>`;
}

export function renderProfiles(profile) {
  const [posR,posG,posB] = profile.expected.positive;
  const [negR,negG,negB] = profile.expected.negative;
  const [whiteR,whiteG,whiteB] = profile.referenceWhite;
  return `${pageHeading("CONFIGURATION / KIT PROFILES", "Kit profiles & thresholds", "Control the demonstrator's comparison range. This is not an operational kit registry.", '<a class="button button-secondary" href="#new-test">Back to new test</a>')}
    <div class="profile-grid">
      <article class="card profile-card">
        <div class="profile-header"><div class="profile-icon">◉</div><div><div class="eyebrow">ACTIVE DEMO PROFILE</div><h2>${escapeHtml(profile.name)}</h2><p>${escapeHtml(profile.kitType)} · ${escapeHtml(profile.version)}</p></div></div>
        <div class="profile-tags"><span class="tag">SYNTHETIC VALUES</span><span class="tag">NOT VALIDATED</span><span class="tag">MANUAL REGIONS</span></div>
        <div class="field-label" style="margin-bottom:8px">Example comparison values · calibrated RGB</div>
        <div class="profile-values"><div class="value-chip"><span>Reference patch</span><strong>${whiteR}, ${whiteG}, ${whiteB}</strong></div><div class="value-chip"><span>Example positive</span><strong>${posR}, ${posG}, ${posB}</strong></div><div class="value-chip"><span>Example negative</span><strong>${negR}, ${negG}, ${negB}</strong></div></div>
        <p class="profile-source"><strong>Source:</strong> ${escapeHtml(profile.source)}</p>
        <div class="integrity-card" style="margin-top:14px"><span>!</span><div><strong>No field kit validation</strong>This illustrative color-space comparison is not a manufacturer criterion, does not detect a named substance, and must not guide enforcement decisions.</div></div>
      </article>
      <article class="card profile-card">
        <div class="section-head"><div><h2>Classifier thresholds</h2><p>Stored on this device and used for new tests</p></div></div>
        <form id="threshold-form">
          <div class="threshold-form">
            <div class="field"><label for="threshold-distance">Max colour distance</label><input id="threshold-distance" name="maxDistance" type="number" min="15" max="150" step="1" value="${profile.thresholds.maxDistance}" required><span class="field-hint">15–150 RGB distance units</span></div>
            <div class="field"><label for="threshold-separation">Min class separation</label><input id="threshold-separation" name="minSeparation" type="number" min="0" max="120" step="1" value="${profile.thresholds.minSeparation}" required><span class="field-hint">0–120 RGB distance units</span></div>
            <div class="field full"><label for="threshold-confidence">Minimum distance-based score</label><input id="threshold-confidence" name="minimumConfidence" type="number" min="0" max="1" step="0.01" value="${profile.thresholds.minimumConfidence}" required><span class="field-hint">0–1, derived from distance to the nearest synthetic reference</span></div>
          </div>
          <p id="profile-message" class="field-hint" style="margin:10px 0" aria-live="polite"></p>
          <div class="form-actions"><button class="button button-secondary" type="button" data-action="reset-thresholds">Reset demo values</button><button class="button button-primary" type="submit">Save thresholds</button></div>
        </form>
      </article>
    </div>
    <div class="settings-note" style="margin-top:15px"><strong>Adding a properly validated kit profile</strong>Requires documented manufacturer criteria or a validated kit-specific study, controlled color acquisition and calibration, defined operating limits, independent verification, and jurisdictional approval. This prototype provides no validated profile or production criteria.</div>`;
}

export function renderRecordDetail(record, integrityState, detailState = {}) {
  if (!record) return `<article class="card not-found"><div class="empty-illustration">?</div><h2>Record not found</h2><p class="page-subtitle" style="margin:8px auto 17px">This record is not available in the local database for this browser.</p><a class="button button-primary" href="#test-log">Return to test log</a></article>`;
  const location = record.capture?.location?.status === "consented"
    ? `${record.capture.location.value} · consented device location`
    : record.capture?.location?.status === "manual"
      ? `${record.capture.location.value || "Manual location not entered"} · manual`
      : record.capture?.location?.status === "denied" ? "Permission denied" : "Unavailable";
  const suggested = record.analysis?.suggestedOutcome || "inconclusive";
  const final = record.review?.finalOutcome || "inconclusive";
  const hashStatus = detailState.imageStatus === "verified" ? "Image SHA-256 matches the stored original." :
    detailState.imageStatus === "broken" ? "Image hash mismatch or original image missing. Do not rely on this record." :
      detailState.imageStatus === "not verifiable" ? "Image SHA-256 could not be checked because Web Crypto is unavailable." :
      "Checking original image hash…";
  return `${pageHeading("FIELD OPERATIONS / RECORD DETAIL", "Prototype field record", "A local record for documentation and review; not confirmed identification or legal proof.", '<a class="button button-secondary" href="#test-log">← Back to log</a>')}
    ${demoBanner()}
    <div class="detail-layout">
      <article class="card detail-card">
        <div class="detail-title"><div><div class="eyebrow">RECORD ${escapeHtml(record.sequence || "—")}</div><h2>${escapeHtml(record.id)}</h2><p class="detail-subtitle">Created ${escapeHtml(formatDate(record.capture?.createdAt))} · ${escapeHtml(record.kit?.profileVersion || "Unknown profile version")}</p></div>${integrityBadge(integrityState)}</div>
        ${detailState.imageUrl ? `<img class="detail-image" src="${escapeHtml(detailState.imageUrl)}" alt="Original test image for record ${escapeHtml(record.id)}">` : `<div class="image-placeholder">${detailState.imageStatus === "broken" ? "Original image missing or failed integrity verification." : "Loading original image…"}</div>`}
        <div class="verify-message ${detailState.imageStatus === "broken" || integrityState === "broken" ? "error" : ""}" role="status">${escapeHtml(hashStatus)} ${integrityState === "broken" ? "Record hash-chain verification failed." : "Hash-chain state: " + integrityState + "."}</div>
        <hr class="detail-divider">
        <div class="detail-explanation"><strong>Classifier suggestion · ${escapeHtml(suggested)}</strong><br>${escapeHtml(record.analysis?.explanation || "No explanation stored.")}</div>
        <div class="detail-actions"><button class="button button-secondary button-small" type="button" data-action="export-record" data-id="${escapeHtml(record.id)}">Export record JSON</button><button class="button button-secondary button-small" type="button" data-action="print-record">Print report</button></div>
      </article>
      <aside class="card detail-card">
        <div class="section-head"><div><h3>Record summary</h3><p>Prototype field record · local device</p></div></div>
        <div class="detail-meta">
          <div class="meta-item"><span>Reviewed outcome</span><strong>${outcomeBadge(final)}</strong></div>
          <div class="meta-item"><span>Operator identifier</span><strong>${escapeHtml(record.operatorId || "Unavailable")}</strong></div>
          <div class="meta-item"><span>Captured · device time</span><strong>${escapeHtml(formatDate(record.capture?.capturedAt))}</strong></div>
          <div class="meta-item"><span>Location</span><strong>${escapeHtml(location)}</strong></div>
          <div class="meta-item"><span>Kit / profile</span><strong>${escapeHtml(record.kit?.name || "Unknown")}</strong></div>
          <div class="meta-item"><span>Classifier version</span><strong>${escapeHtml(record.kit?.classifierVersion || "Unknown")}</strong></div>
          <div class="meta-item"><span>Calibration</span><strong>${escapeHtml(record.analysis?.calibrationStatus || "not verifiable")}</strong></div>
              <div class="meta-item"><span>Reference / reaction RGB</span><strong>${escapeHtml(record.analysis?.referenceRgb?.join(", ") || "Unavailable")} / ${escapeHtml(record.analysis?.reactionRgb?.join(", ") || "Unavailable")}</strong></div>
          <div class="meta-item"><span>Distance / score</span><strong>${record.analysis?.distance == null ? "Unavailable" : `${record.analysis.distance} RGB units · ${Math.round((record.analysis.confidence || 0) * 100)}%`}</strong></div>
          <div class="meta-item full"><span>Original image · SHA-256</span><strong class="hash-value">${escapeHtml(record.capture?.image?.sha256 || "Unavailable")}</strong></div>
          <div class="meta-item full"><span>Record chain · SHA-256</span><strong class="hash-value">${escapeHtml(record.integrity?.recordHash || "Unavailable")}</strong></div>
          <div class="meta-item"><span>Signature</span><strong>Unavailable</strong></div>
          <div class="meta-item"><span>Integrity state</span><strong>${integrityBadge(integrityState)}</strong></div>
        </div>
        ${record.review?.changed ? `<hr class="detail-divider"><div class="review-box"><strong>Human review · corrected from ${escapeHtml(record.review.suggestedOutcome)}</strong><p>Final outcome: ${escapeHtml(final)} · ${escapeHtml(record.review.reason || "No reason recorded")}</p><p>Reviewed ${escapeHtml(formatDate(record.review.reviewedAt))}</p></div>` : `<hr class="detail-divider"><div class="review-box"><strong>Human review · suggestion retained</strong><p>The operator reviewed and retained the machine suggestion (${escapeHtml(final)}). This does not make it a confirmed result.</p></div>`}
        <hr class="detail-divider"><div class="detail-explanation">Image quality: ${escapeHtml((record.analysis?.qualityIssues || []).length ? record.analysis.qualityIssues.join(" · ") : "No quality warnings reported by the prototype heuristics.")}</div>
        <div class="settings-note" style="margin-top:12px"><strong>Presumptive only</strong>This result does not identify a substance with laboratory certainty. Confirmatory laboratory testing is required.</div>
      </aside>
    </div>`;
}

export function renderError(title, message, action = "Reload") {
  return `<article class="card not-found"><div class="empty-illustration">!</div><h2>${escapeHtml(title)}</h2><p class="page-subtitle" style="margin:8px auto 17px">${escapeHtml(message)}</p><button class="button button-primary" type="button" data-action="retry-load">${escapeHtml(action)}</button></article>`;
}
