import { DEMO_PROFILE, effectiveStatus, VALIDATION_STATUSES } from "../core/profiles.js";
import { button, escapeHtml, facts, notice, pageHeading, statusBadge, swatch } from "../ui.js";

export function renderProfiles({ profiles, profile, profileError, importProblems, inspectProfileId }) {
  const shown = profiles.find(item => item.id === inspectProfileId) || profile;
  const status = effectiveStatus(shown);
  const isDemo = shown.id === DEMO_PROFILE.id;
  const threshold = (name, label, hint, limits) => `<div class="field"><label for="threshold-${name}">${label}</label><input id="threshold-${name}" name="${name}" type="number" ${limits} value="${shown.thresholds[name]}" required aria-describedby="hint-${name}"><span class="hint" id="hint-${name}">${hint}. Supplied value: ${shown.defaultThresholds[name]}</span></div>`;
  const provenance = shown.provenance ? [["Claimed issuer", shown.provenance.issuer], ["Document", shown.provenance.documentReference], ["Document date", shown.provenance.documentDate], ["Claimed reviewer", shown.provenance.reviewedBy]].map(([label, value]) => [label, escapeHtml(value)]) : [["Provenance", "None supplied"]];
  return `${pageHeading("Kit profiles", "The colours and thresholds used to suggest a result.", button("Import profile", "import-profile", { tone: "primary" }))}
    <input id="profile-file" type="file" accept="application/json,.json" hidden aria-label="Choose a kit profile JSON file">
    ${profileError ? notice("bad", "Saved profile settings could not be read", escapeHtml(profileError), button("Reset profile settings", "reset-profiles", { small: true })) : ""}
    ${importProblems.length ? `<div class="notice notice-bad" role="alert"><div><strong>Profile not imported</strong><ul>${importProblems.map(problem => `<li>${escapeHtml(problem)}</li>`).join("")}</ul></div>${button("Dismiss", "dismiss-import", { small: true })}</div>` : ""}
    <div class="two-column wide-right">
      <section class="card"><h2>Available profiles</h2><ul class="profile-list">${profiles.map(item => `<li class="${item.id === shown.id ? "selected" : ""}"><button type="button" data-action="inspect-profile" data-id="${escapeHtml(item.id)}" aria-pressed="${item.id === shown.id}"><strong>${escapeHtml(item.name)}</strong>${statusBadge(effectiveStatus(item))}${item.id === profile.id ? '<span class="badge badge-ok">In use</span>' : ""}</button></li>`).join("")}</ul>
        <p class="hint">Only the built-in demo is included. No NCB, manufacturer or published kit values are supplied.</p></section>
      <div class="stack">
        <section class="card"><div class="card-head"><h2>${escapeHtml(shown.name)}</h2>${statusBadge(status)}</div>
          <p class="inline-warning">${VALIDATION_STATUSES[status].note}</p>
          <div class="swatches">${swatch(shown.referenceWhite, "Reference patch")}${swatch(shown.expected.positive, "Positive")}${swatch(shown.expected.negative, "Negative")}</div>
          ${facts([["Kit type", escapeHtml(shown.kitType)], ["Version", escapeHtml(shown.version)], ["Profile ID", `<code>${escapeHtml(shown.id)}</code>`], ["Source", escapeHtml(shown.source), true], ...provenance])}
          <div class="button-row">${shown.id === profile.id ? "" : button("Use this profile", "use-profile", { tone: "primary", data: { id: shown.id } })}${button("Export JSON", "export-profile", { data: { id: shown.id } })}${isDemo ? "" : button("Remove profile", "remove-profile", { tone: "danger", data: { id: shown.id } })}</div></section>
        <section class="card"><div class="card-head"><h2>Thresholds</h2>${shown.overridden ? statusBadge("local-override") : ""}</div>
          <p class="muted">Changes apply to new analyses in this browser and are labelled unverified. Saved records keep the values they were made with.</p>
          <form id="threshold-form" data-id="${escapeHtml(shown.id)}" novalidate><div class="form-grid three">
            ${threshold("maxDistance", "Maximum colour distance", "15 to 150 RGB units", 'min="15" max="150" step="1"')}
            ${threshold("minSeparation", "Minimum gap between colours", "0 to 120 RGB units", 'min="0" max="120" step="1"')}
            ${threshold("minimumConfidence", "Minimum closeness score", "0 to 1", 'min="0" max="1" step="0.01"')}</div>
            <p id="threshold-error" class="form-error" role="alert" hidden></p>
            <div class="button-row"><button class="button button-primary" type="submit">Save as local override</button>${button("Restore supplied values", "restore-thresholds", { data: { id: shown.id }, disabled: !shown.overridden })}</div></form></section>
        <section class="card"><details><summary>Import file format</summary><p>Export the demo profile to get a working template, then change its ID and values. Files must declare schema <code>fieldnote.kit-profile</code>, version 1.</p>
          <p>Validation status can be <code>synthetic-demo</code>, <code>unverified</code> or <code>manufacturer-validated</code>. The last one is refused unless issuer, document reference, document date and reviewer are all filled in. Even then Fieldnote shows it as a claim, because it cannot check the document.</p></details></section>
      </div></div>`;
}
