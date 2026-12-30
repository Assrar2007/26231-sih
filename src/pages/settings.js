import { button, escapeHtml, facts, pageHeading, plural } from "../ui.js";

const PERMISSION = {
  granted: "Allowed. Fieldnote still only reads your location when you press the button in a test.",
  denied: "Blocked. Change this in your browser's site settings.",
  prompt: "Not decided. Your browser will ask when you press the button in a test.",
  unknown: "This browser does not report the permission."
};
const size = bytes => (Number.isFinite(bytes) ? bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB` : "Not reported");

export function renderSettings({ records, malformed, profiles, environment }) {
  const count = records.length + malformed.length;
  return `${pageHeading("Settings & privacy", "What is stored, where, and how to export or delete it.")}
    <div class="two-column">
      <section class="card"><h2>What is stored here</h2>${facts([
        ["IndexedDB", `${plural(count, "record")} with original images, operator identifiers and any saved locations`, true],
        ["localStorage", `Threshold overrides, ${plural(profiles.length - 1, "imported profile")}, and which profile is in use`, true],
        ["Space used by this site", escapeHtml(size(environment.usage))],
        ["Protected from automatic clean-up", environment.persisted === true ? "Yes" : environment.persisted === false ? "No" : "Not reported"]
      ])}<ul class="plain-list"><li>Records stay until you delete them. There is no automatic expiry.</li><li>Clearing this browser's site data deletes everything. So can private browsing, or the browser running short of space.</li><li>An unsaved test is lost when the page closes.</li><li>Fieldnote sends no field data over the network. Data is not encrypted by Fieldnote, so anyone who can use this browser profile can read it.</li></ul>
        ${environment.persisted === false ? button("Ask browser to protect storage", "persist-storage") : ""}</section>
      <section class="card"><h2>Location permission</h2><p>${PERMISSION[environment.locationPermission] || PERMISSION.unknown}</p><p class="hint">Opening this page checks the permission without asking for your location.</p>
        <h2>What this prototype does not have</h2><dl class="limits">
          <div><dt>Signatures</dt><dd>No signing key or signing service. Hashes cannot show who made a record.</dd></div>
          <div><dt>Trusted time</dt><dd>All times come from this device's clock.</dd></div>
          <div><dt>Backup</dt><dd>No sync or restore. An export is a copy to read, and cannot be loaded back in.</dd></div>
          <div><dt>Independent audit</dt><dd>No server keeps its own copy of the log. Whoever controls this device controls the records.</dd></div>
          <div><dt>Evidence status</dt><dd>This is not a secure evidence store, and nothing here establishes legal admissibility.</dd></div></dl></section>
    </div>
    <section class="card"><h2>Export everything</h2><p>Saves all records and profiles to one JSON file. The file is not encrypted and includes operator identifiers and locations.</p>
      <label class="check-label"><input type="checkbox" id="export-images"> Include original images (much larger file)</label>
      <div class="button-row">${button("Export workspace", "export-workspace", { tone: "primary", disabled: !count })}</div>${count ? "" : '<p class="hint">There are no records to export.</p>'}</section>
    <section class="card danger-zone"><h2>Delete local data</h2><p>Deletion is permanent. Export first if you need a copy.</p>
      <div class="button-row">${button("Delete all records and images", "clear-records", { tone: "danger", disabled: !count })}${button("Reset kit profile settings", "reset-profiles", { tone: "danger" })}</div><p class="hint">Resetting profiles removes imported profiles and threshold overrides. Saved records keep the values they were made with.</p></section>`;
}
