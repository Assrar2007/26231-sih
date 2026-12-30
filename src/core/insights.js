import { INCONCLUSIVE_REASONS } from "./classifier.js";
import { QUALITY_ISSUES } from "./image.js";
import { isTraining } from "./records.js";

export const OUTCOMES = Object.freeze(["positive", "negative", "inconclusive"]);
/** Display conventions only. Neither number is a statistical power calculation. */
export const MIN_RATE_RECORDS = 5;
export const SMALL_SAMPLE = 30;

const outcomeOf = record => (OUTCOMES.includes(record.review?.finalOutcome) ? record.review.finalOutcome : "inconclusive");

/** Reasons a saved record deserves a second look. Records are sealed, so this is a prompt, not a workflow state. */
export function attentionReasons(record, integrityState = "not verifiable") {
  const reasons = [];
  if (integrityState === "broken") reasons.push("Integrity check failed");
  if (isTraining(record)) return reasons;
  if (outcomeOf(record) === "inconclusive") reasons.push("Reviewed as inconclusive");
  if (record.analysis?.calibrationStatus !== "calibrated") reasons.push("Calibration failed");
  if (record.analysis?.qualityIssues?.length) reasons.push("Image quality issue");
  if (record.review?.changed) reasons.push("Operator changed the suggestion");
  return reasons;
}

export function summarize(records, integrityStates = new Map()) {
  const field = records.filter(record => !isTraining(record));
  return {
    total: field.length,
    training: records.length - field.length,
    byOutcome: countOutcomes(field),
    needsReview: field.filter(record => attentionReasons(record, integrityStates.get(record.id)).length).length
  };
}

function countOutcomes(records) {
  const counts = { positive: 0, negative: 0, inconclusive: 0 };
  for (const record of records) counts[outcomeOf(record)] += 1;
  return counts;
}

function tally(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
  return [...counts].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function rate(count, total) {
  return { count, total, enough: total >= MIN_RATE_RECORDS, percent: total ? Math.round(count / total * 100) : null };
}

export function inconclusiveReason(record) {
  if (outcomeOf(record) !== "inconclusive") return null;
  if (record.review?.changed) return "Operator changed the outcome to inconclusive";
  const code = record.analysis?.reasonCode;
  if (INCONCLUSIVE_REASONS[code]) return INCONCLUSIVE_REASONS[code];
  // Records saved before reason codes existed only have the explanation text.
  const text = String(record.analysis?.explanation || "");
  if (record.analysis?.qualityIssues?.length || /image validation failed/i.test(text)) return INCONCLUSIVE_REASONS["quality-failed"];
  if (/too close/i.test(text)) return INCONCLUSIVE_REASONS["class-overlap"];
  if (/outside/i.test(text)) return INCONCLUSIVE_REASONS["out-of-range"];
  if (/below/i.test(text)) return INCONCLUSIVE_REASONS["below-minimum"];
  if (/calibrat/i.test(text)) return INCONCLUSIVE_REASONS["calibration-failed"];
  return "Reason not recorded";
}

function dayKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Counts per local calendar period, including empty periods so gaps stay visible. */
export function trend(records) {
  const dated = records
    .map(record => ({ record, date: new Date(record.capture?.capturedAt ?? NaN) }))
    .filter(item => !Number.isNaN(item.date.getTime()))
    .sort((a, b) => a.date - b.date);
  const undated = records.length - dated.length;
  if (!dated.length) return { unit: "day", buckets: [], undated, distinctDays: 0 };
  const distinctDays = new Set(dated.map(item => dayKey(item.date))).size;
  const spanDays = (dated.at(-1).date - dated[0].date) / 86400000;
  const unit = spanDays <= 31 ? "day" : spanDays <= 182 ? "week" : "month";
  const start = date => {
    const value = new Date(date.getFullYear(), date.getMonth(), unit === "month" ? 1 : date.getDate());
    if (unit === "week") value.setDate(value.getDate() - (value.getDay() + 6) % 7);
    return value;
  };
  const buckets = new Map();
  const last = start(dated.at(-1).date);
  // The cap protects the page from a wildly wrong device clock.
  for (let cursor = start(dated[0].date); cursor <= last && buckets.size < 240;) {
    buckets.set(dayKey(cursor), { key: dayKey(cursor), total: 0, positive: 0, negative: 0, inconclusive: 0 });
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + (unit === "month" ? 1 : 0),
      cursor.getDate() + (unit === "day" ? 1 : unit === "week" ? 7 : 0));
  }
  let outside = 0;
  for (const { record, date } of dated) {
    const bucket = buckets.get(dayKey(start(date)));
    if (!bucket) { outside += 1; continue; }
    bucket.total += 1;
    bucket[outcomeOf(record)] += 1;
  }
  return { unit, buckets: [...buckets.values()], undated: undated + outside, distinctDays };
}

/** Aggregates only. The result never contains record IDs, operators, locations or hashes. */
export function buildInsights(records) {
  const field = records.filter(record => !isTraining(record));
  const outcomes = countOutcomes(field);
  const corrected = field.filter(record => record.review?.changed).length;
  const issueTexts = field.flatMap(record => record.analysis?.qualityIssues || []);
  const labelFor = text => QUALITY_ISSUES.find(issue => issue.message === text)?.label || "Other image problem";
  const withIssues = field.filter(record => record.analysis?.qualityIssues?.length).length;
  const uncalibrated = field.filter(record => record.analysis?.calibrationStatus !== "calibrated").length;
  return {
    total: field.length,
    training: records.length - field.length,
    sample: !field.length ? "none" : field.length < MIN_RATE_RECORDS ? "insufficient" : field.length < SMALL_SAMPLE ? "small" : "descriptive",
    outcomes,
    kits: tally(field.map(record => record.kit?.name || "Unknown profile")),
    review: { retained: field.length - corrected, corrected },
    quality: { passed: field.length - withIssues, withIssues, uncalibrated },
    inconclusiveRate: rate(outcomes.inconclusive, field.length),
    correctionRate: rate(corrected, field.length),
    qualityIssues: tally(issueTexts.map(labelFor)),
    inconclusiveReasons: tally(field.map(inconclusiveReason).filter(Boolean)),
    trend: trend(field)
  };
}
