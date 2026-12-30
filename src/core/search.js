import { attentionReasons } from "./insights.js";
import { isTraining } from "./records.js";

export const EMPTY_FILTERS = Object.freeze({
  query: "", operator: "", kit: "", result: "", dateFrom: "", dateTo: "",
  reviewStatus: "", calibration: "", integrity: "", recordType: "", attention: ""
});

export const SORTS = Object.freeze({
  newest: "Newest capture first", oldest: "Oldest capture first",
  operator: "Operator identifier A to Z", result: "Reviewed outcome", kit: "Kit profile A to Z"
});

export function activeFilterCount(filters) {
  return Object.keys(EMPTY_FILTERS).filter(key => String(filters[key] ?? "").trim()).length;
}

export function sortRecords(records, sort = "newest") {
  const time = record => new Date(record.capture?.capturedAt || 0).getTime() || 0;
  const newest = (a, b) => time(b) - time(a) || Number(b.sequence) - Number(a.sequence);
  const text = read => (a, b) => String(read(a) ?? "").localeCompare(String(read(b) ?? "")) || newest(a, b);
  const compare = {
    newest,
    oldest: (a, b) => -newest(a, b),
    operator: text(record => record.operatorId),
    result: text(record => record.review?.finalOutcome),
    kit: text(record => record.kit?.name)
  }[sort] || newest;
  return [...records].sort(compare);
}

function includes(value, term) {
  return String(value ?? "").toLocaleLowerCase().includes(term);
}

function sameLocalDate(value, target, mode) {
  if (!value || !target) return true;
  const date = new Date(value);
  const chosen = new Date(`${target}T00:00:00`);
  if (Number.isNaN(date.getTime()) || Number.isNaN(chosen.getTime())) return false;
  if (mode === "from") return date >= chosen;
  const end = new Date(chosen);
  end.setDate(end.getDate() + 1);
  return date < end;
}

export function filterRecords(records, filters = {}, integrityStates = new Map()) {
  const term = String(filters.query ?? "").trim().toLocaleLowerCase();
  return records.filter(record => {
    const state = integrityStates.get(record.id) || "not verifiable";
    if (term && ![record.id, record.operatorId, record.kit?.name, record.kit?.type, record.analysis?.suggestedOutcome, record.review?.finalOutcome]
      .some(value => includes(value, term))) return false;
    if (filters.operator && !includes(record.operatorId, String(filters.operator).trim().toLocaleLowerCase())) return false;
    if (filters.kit && record.kit?.profileId !== filters.kit) return false;
    if (filters.calibration && (record.analysis?.calibrationStatus || "failed") !== filters.calibration) return false;
    if (filters.recordType && (isTraining(record) ? "training" : "field") !== filters.recordType) return false;
    if (filters.attention === "yes" && !attentionReasons(record, state).length) return false;
    if (filters.result && record.review?.finalOutcome !== filters.result) return false;
    if (filters.reviewStatus === "corrected" && !record.review?.changed) return false;
    if (filters.reviewStatus === "unchanged" && record.review?.changed) return false;
    if (filters.integrity && state !== filters.integrity) return false;
    if (!sameLocalDate(record.capture?.capturedAt, filters.dateFrom, "from")) return false;
    if (!sameLocalDate(record.capture?.capturedAt, filters.dateTo, "to")) return false;
    return true;
  });
}
