import { VALIDATION_STATUSES } from "./core/profiles.js";
import { isTraining } from "./core/records.js";
import { routeHref } from "./core/routes.js";

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

export function formatDate(value, includeTime = true) {
  const date = new Date(value ?? NaN);
  if (Number.isNaN(date.getTime())) return "Unavailable";
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric", month: "short", day: "2-digit",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit" } : {})
  }).format(date);
}

export const capitalize = text => text[0].toUpperCase() + text.slice(1);
export const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
export const formatRgb = rgb => (Array.isArray(rgb) ? rgb.map(value => Math.round(value)).join(", ") : "Unavailable");
export const shortHash = hash => (hash ? `${escapeHtml(hash.slice(0, 10))}…${escapeHtml(hash.slice(-6))}` : "Unavailable");

const ICONS = {
  overview: '<path d="M4 13h6V4H4zM14 20h6V10h-6zM4 20h6v-3H4zM14 6h6V4h-6z"/>',
  "new-test": '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  "test-log": '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  record: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
  "capture-guide": '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><circle cx="12" cy="12" r="2.5"/>',
  profiles: '<path d="M5 4h4v16H5zM10 4h4v16h-4zM15 4h4v16h-4z"/>',
  quality: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5M8 10.5h5"/>',
  integrity: '<path d="M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  insights: '<path d="M4 20h16M7 16v-5M12 16V6M17 16v-8"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>'
};

export function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name] || ""}</svg>`;
}

const SHAPES = { positive: "▲", negative: "●", inconclusive: "◆" };

export function outcomeBadge(outcome) {
  const safe = Object.hasOwn(SHAPES, outcome) ? outcome : "inconclusive";
  return `<span class="badge badge-${safe}"><i aria-hidden="true">${SHAPES[safe]}</i>${capitalize(safe)}</span>`;
}

export function integrityBadge(state) {
  if (state === "verified") return '<span class="badge badge-ok"><i aria-hidden="true">✓</i>Verified locally</span>';
  if (state === "broken") return '<span class="badge badge-bad"><i aria-hidden="true">✕</i>Broken</span>';
  if (state === "empty") return '<span class="badge badge-plain">No chain yet</span>';
  return '<span class="badge badge-plain"><i aria-hidden="true">?</i>Not verifiable</span>';
}

export function statusBadge(status) {
  const known = VALIDATION_STATUSES[status] || VALIDATION_STATUSES.unverified;
  return `<span class="badge badge-caution">${escapeHtml(known.label)}</span>`;
}

export const trainingBadge = record => (isTraining(record) ? '<span class="badge badge-training">Training example</span>' : "");

export function pageHeading(title, subtitle, actions = "") {
  return `<header class="page-heading"><div><h1>${title}</h1><p class="lede">${subtitle}</p></div>${actions ? `<div class="heading-actions">${actions}</div>` : ""}</header>`;
}

export function notice(tone, title, body, actions = "") {
  return `<div class="notice notice-${tone}"${tone === "bad" ? ' role="alert"' : ""}><div><strong>${title}</strong>${body ? `<div>${body}</div>` : ""}</div>${actions ? `<div class="notice-actions">${actions}</div>` : ""}</div>`;
}

export function emptyState(title, body, actions = "") {
  return `<div class="empty-state"><div class="card-strip" aria-hidden="true"><i></i><i></i><i></i><i></i></div><strong>${title}</strong><p>${body}</p>${actions ? `<div class="button-row">${actions}</div>` : ""}</div>`;
}

export function button(label, action, { tone = "secondary", small = false, disabled = false, data = {} } = {}) {
  const attributes = Object.entries(data).map(([key, value]) => ` data-${key}="${escapeHtml(value)}"`).join("");
  return `<button type="button" class="button button-${tone}${small ? " button-small" : ""}" data-action="${action}"${attributes}${disabled ? " disabled" : ""}>${label}</button>`;
}

export function linkButton(label, href, tone = "secondary", small = false) {
  return `<a class="button button-${tone}${small ? " button-small" : ""}" href="${escapeHtml(href)}">${label}</a>`;
}

export function facts(rows) {
  return `<dl class="facts">${rows.map(([label, value, wide]) => `<div${wide ? ' class="wide"' : ""}><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>`;
}

export function swatch(rgb, label) {
  const valid = Array.isArray(rgb) && rgb.length === 3 && rgb.every(Number.isFinite);
  return `<div class="swatch"><span class="swatch-colour"${valid ? ` style="background:rgb(${rgb.map(Math.round).join(",")})"` : ""}></span><span>${label}</span><code>${valid ? formatRgb(rgb) : "Unavailable"}</code></div>`;
}

export function options(entries, selected) {
  return entries.map(([value, label]) => `<option value="${escapeHtml(value)}"${value === selected ? " selected" : ""}>${escapeHtml(label)}</option>`).join("");
}

export function recordNotFound(backHref = "#test-log") {
  return emptyState("Record not found", "This record is not in this browser's local storage. It may have been deleted, or saved in another browser or device.", linkButton("Open test log", backHref, "primary"));
}

export function imageStatusText(status) {
  return {
    verified: "Stored image matches its recorded hash.",
    broken: "Stored image is missing or no longer matches its recorded hash. Do not rely on this record.",
    "not verifiable": "Image hash could not be checked because Web Crypto is unavailable."
  }[status] || "Checking the stored image…";
}

export function recordPicker(records, routeName, selectedId, label, emptyLabel) {
  return `<div class="field"><label for="record-picker">${label}</label><select id="record-picker" data-picker="${routeName}">${options([["", emptyLabel],
    ...records.map(record => [record.id, `${record.sequence} · ${formatDate(record.capture?.capturedAt)} · ${record.id.slice(0, 11)}${isTraining(record) ? " · training" : ""}`])], selectedId || "")}</select></div>`;
}

export const recordLinks = id => ({ detail: routeHref("record", id), quality: routeHref("quality", id), integrity: routeHref("integrity", id) });
