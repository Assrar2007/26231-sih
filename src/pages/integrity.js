import { CHAIN_CAN_SHOW, CHAIN_CANNOT_SHOW } from "../core/integrity.js";
import { routeHref } from "../core/routes.js";
import { button, emptyState, escapeHtml, facts, formatDate, integrityBadge, linkButton, notice, pageHeading, plural, recordLinks, recordNotFound, shortHash } from "../ui.js";

const TITLES = { empty: "No records to check", verified: "Every link checks out", broken: "The chain is broken", unavailable: "The chain cannot be checked here" };
const TEXT = {
  empty: "The chain starts with your first saved record.",
  verified: "Each record matches its own hash and points to the record before it.",
  broken: "At least one record is changed, missing or unreadable. Fieldnote will not add new records to a broken chain. Export what you have, then decide whether to clear this workspace.",
  unavailable: "SHA-256 needs a secure page. Open Fieldnote at http://localhost or over HTTPS."
};
const imageLabel = status => ({ verified: '<span class="check check-pass">✓ Match</span>', broken: '<span class="check check-fail">✕ Mismatch or missing</span>', "not verifiable": "Not verifiable" }[status] || "Not checked");
const hash = value => (value ? `<code class="hash">${escapeHtml(value)}</code>` : "None");

function entryDetail(entry, imageStatus) {
  return `<section class="card"><div class="card-head"><h2>Record ${escapeHtml(entry.sequence)}</h2>${integrityBadge(entry.state)}</div>
    ${entry.problems.length ? `<ul class="problem-list">${entry.problems.map(problem => `<li>${escapeHtml(problem.message)}</li>`).join("")}</ul>` : entry.state === "broken" ? '<p class="inline-warning">This record matches its own hash, but an earlier record in the chain does not check out.</p>' : ""}
    ${facts([
      ["Record ID", `<code>${escapeHtml(entry.id)}</code>`, true],
      ["Stored record hash", hash(entry.recordHash), true],
      ["Recalculated now", entry.computedHash ? hash(entry.computedHash) : "Not calculated", true],
      ["Stored previous-record hash", entry.previousHash ? hash(entry.previousHash) : "None (first record)", true],
      ["Hash of the record before it", entry.expectedPreviousHash ? hash(entry.expectedPreviousHash) : "None (no earlier record)", true],
      ["Stored image hash", hash(entry.imageHash), true],
      ["Stored image check", imageLabel(imageStatus)],
      ["Digital signature", "Unavailable. A hash is not a signature."]
    ])}<div class="button-row">${linkButton("Open record", recordLinks(entry.id).detail)}${linkButton("Back to full chain", "#integrity")}</div></section>`;
}

export function renderIntegrity({ report, imageStates, detail, checking }, id) {
  const entry = id ? report.entries.find(item => item.id === id) : null;
  const imagesChecked = report.entries.filter(item => imageStates.has(item.id)).length;
  return `${pageHeading("Integrity & audit", "Check whether saved records still match their hashes.", button(checking ? "Checking…" : "Check again", "verify-chain", { tone: "primary", disabled: checking }))}
    ${id ? (entry ? entryDetail(entry, detail.id === id && detail.imageStatus ? detail.imageStatus : imageStates.get(id)) : `<section class="card">${recordNotFound("#integrity")}</section>`) : ""}
    <section class="chain-status chain-${report.status}"><div><h2>${TITLES[report.status]}</h2><p>${TEXT[report.status]}</p></div>
      ${facts([
        ["Records", report.recordCount], ["Last checked", report.verifiedAt ? escapeHtml(formatDate(report.verifiedAt)) : "Not available"],
        ["Verified / broken", `${report.counts.verified} / ${report.counts.broken}`], ["Problems found", report.issues.length],
        ["Chain head (newest record hash)", hash(report.chainHead), true]
      ])}</section>
    ${report.issues.length ? notice("bad", plural(report.issues.length, "problem"), `<ul>${report.issues.map(issue => `<li>${issue.sequence == null ? escapeHtml(issue.id) : `<a href="${routeHref("integrity", issue.id)}">Record ${escapeHtml(issue.sequence)}</a>`}: ${escapeHtml(issue.message)}</li>`).join("")}</ul>`) : ""}
    ${report.entries.length ? `<section class="card"><div class="card-head"><h2>Chain</h2><span class="muted">${imagesChecked ? `${imagesChecked} of ${plural(report.recordCount, "image")} checked` : "Images not checked yet"}</span></div>
      <div class="button-row">${button("Check all stored images", "verify-images", { disabled: checking })}${button("Export integrity metadata", "export-integrity")}${button("Print audit summary", "print-audit")}</div>
      <ol class="chain">${[...report.entries].reverse().map(item => `<li class="link-${item.state === "verified" ? "ok" : item.state === "broken" ? "bad" : "none"}"><a href="${routeHref("integrity", item.id)}"${item.id === id ? ' aria-current="true"' : ""}><strong>Record ${escapeHtml(item.sequence)}</strong><code>${shortHash(item.recordHash)}</code><span>Image: ${imageLabel(imageStates.get(item.id))}</span>${integrityBadge(item.state)}</a></li>`).join("")}</ol>
      <p class="hint">The metadata export has hashes and check results only. It leaves out operators, locations, outcomes and images.</p></section>` : `<section class="card">${emptyState("Nothing to audit yet", "Hashes, links and exports appear here after the first record is saved.", linkButton("Start new test", "#new-test", "primary"))}</section>`}
    <div class="two-column"><section class="card"><h2>What this check can show</h2><ul class="plain-list">${CHAIN_CAN_SHOW.map(item => `<li>${item}</li>`).join("")}</ul></section>
      <section class="card"><h2>What it cannot show</h2><ul class="plain-list">${CHAIN_CANNOT_SHOW.map(item => `<li>${item}</li>`).join("")}</ul></section></div>`;
}
