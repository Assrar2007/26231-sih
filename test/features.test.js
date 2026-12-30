import test from "node:test";
import assert from "node:assert/strict";

import { calibrationSteps, classifyReaction } from "../src/core/classifier.js";
import { integrityExport, recordExport, safeFilename, toSafeJson } from "../src/core/exports.js";
import { measureImage } from "../src/core/image.js";
import { attentionReasons, buildInsights, inconclusiveReason, summarize, trend } from "../src/core/insights.js";
import { buildIntegrityReport } from "../src/core/integrity.js";
import {
  DEMO_PROFILE, demoProfile, effectiveStatus, importProfile, loadProfiles, parseProfileFile, profileExport,
  removeProfile, saveProfileThresholds, setActiveProfile, validateProfile
} from "../src/core/profiles.js";
import { createRecordDraft, recordFault, sealRecord, verifyRecordChain } from "../src/core/records.js";
import { logHref, parseHash, routeHref, ROUTES } from "../src/core/routes.js";
import { activeFilterCount, EMPTY_FILTERS, filterRecords, sortRecords } from "../src/core/search.js";
import { nudgeRegion, setRegion, freshSession } from "../src/capture.js";
import { renderInsights } from "../src/pages/insights.js";
import { renderIntegrity } from "../src/pages/integrity.js";
import { renderOverview } from "../src/pages/overview.js";
import { renderRecord } from "../src/pages/record.js";
import { renderTestLog } from "../src/pages/record-log.js";
import { recordReport } from "../src/report.js";

const analysis = (outcome, extra = {}) => ({
  result: { classification: outcome, confidence: .8, distance: 9, calibratedRgb: [180, 70, 60], explanation: "Fixture", reasonCode: outcome === "inconclusive" ? "out-of-range" : null },
  regions: { referenceRgb: [235, 235, 235], reactionRgb: [180, 70, 60] },
  calibrationStatus: "calibrated", quality: { supported: true, width: undefined }, issues: [], ...extra
});

/** Builds a sealed chain. Fixture values only; nothing here is shipped in the app. */
async function chain(specs) {
  const records = [];
  for (const [index, spec] of specs.entries()) {
    const suggested = spec.suggested || "positive";
    records.push(await sealRecord(createRecordDraft({
      id: `FT-${index + 1}`, sequence: index + 1, previousHash: records.at(-1)?.integrity.recordHash || null,
      operatorId: spec.operator || "SECRET-OPERATOR", profile: spec.profile || demoProfile(), capturedAt: spec.at || "2026-10-01T10:00:00", createdAt: "2026-10-01T10:00:00.000Z",
      location: { status: "manual", value: "SECRET-PLACE" }, file: { type: "image/png", size: 10 },
      regions: { reference: { x: 0, y: 0, width: .1, height: .1 }, reaction: null }, analysis: analysis(suggested, spec.analysis),
      review: { finalOutcome: spec.final || suggested, reason: spec.reason || "" }, imageHash: "ab".repeat(32), recordType: spec.type
    })));
  }
  return records;
}

async function viewState(records) {
  const report = await buildIntegrityReport(records);
  return {
    records, report, integrityStates: new Map(report.entries.map(entry => [entry.id, entry.state])), imageStates: new Map(),
    malformed: [], profile: demoProfile(), draft: freshSession(), filters: { ...EMPTY_FILTERS }, sort: "newest", detail: { id: null, imageUrl: null, imageStatus: null }
  };
}

function memoryStorage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}

const importable = overrides => ({ ...profileExport(demoProfile()).profile, id: "lab-kit", validationStatus: "unverified", ...overrides });

test("routes: all ten destinations parse, ids round-trip, bad hashes fall back", () => {
  assert.equal(Object.keys(ROUTES).length, 10);
  for (const name of Object.keys(ROUTES)) assert.equal(parseHash(routeHref(name)).name, name);
  assert.equal(parseHash(routeHref("record", "FT/a b?c")).id, "FT/a b?c");
  assert.deepEqual([parseHash("").name, parseHash("").known], ["overview", true]);
  for (const hash of ["#nope", "#record/%zz", "#settings/extra", "#constructor", "#__proto__"]) assert.equal(parseHash(hash).known, false, hash);
});

test("routes: log links carry only known filters", () => {
  assert.deepEqual(parseHash(logHref({ result: "positive", evil: "1" })).filters, { result: "positive" });
});

test("aggregates count reviewed outcomes and leave training examples out", async () => {
  const records = await chain([
    { suggested: "positive" }, { suggested: "positive", final: "negative", reason: "r" }, { suggested: "inconclusive" }, { type: "training" }
  ]);
  const summary = summarize(records, await verifyRecordChain(records));
  assert.deepEqual(summary, { total: 3, training: 1, byOutcome: { positive: 1, negative: 1, inconclusive: 1 }, needsReview: 2 });
  const data = buildInsights(records);
  assert.deepEqual([data.total, data.training, data.review.corrected], [3, 1, 1]);
  assert.deepEqual(data.correctionRate, { count: 1, total: 3, enough: false, percent: 33 });
  assert.equal(data.sample, "insufficient");
  assert.deepEqual(data.inconclusiveReasons, [{ label: "Colour too far from both profile colours", count: 1 }]);
});

test("a broken record is flagged for review, and old records still get a reason", async () => {
  const [record] = await chain([{}]);
  assert.deepEqual(attentionReasons(record, "verified"), []);
  assert.deepEqual(attentionReasons(record, "broken"), ["Integrity check failed"]);
  assert.match(inconclusiveReason({ review: { finalOutcome: "inconclusive" }, analysis: { explanation: "The colour is too close to both demo references" } }), /too close/i);
});

test("trend keeps empty days, counts undated records, and survives a wrong clock", () => {
  const at = value => ({ capture: { capturedAt: value }, review: { finalOutcome: "positive" } });
  const result = trend([at("2026-10-01T10:00:00"), at("2026-10-04T10:00:00"), at("not a date"), at(null)]);
  assert.deepEqual(result.buckets.map(bucket => bucket.total), [1, 0, 0, 1]);
  assert.deepEqual([result.undated, result.distinctDays, result.unit], [2, 2, "day"]);
  const wild = trend([at("1970-01-01T00:00:00"), at("2026-10-04T10:00:00")]);
  assert.ok(wild.buckets.length <= 240);
  assert.equal(wild.undated + wild.buckets.reduce((sum, bucket) => sum + bucket.total, 0), 2);
});

test("filters cover calibration, record type, exact kit and flagged records; sort does not mutate", async () => {
  const records = await chain([
    { at: "2026-10-02T10:00:00", operator: "B" }, { at: "2026-10-03T10:00:00", operator: "A", suggested: "inconclusive", analysis: { calibrationStatus: "failed" } }, { type: "training", operator: "TRAINING" }
  ]);
  const states = await verifyRecordChain(records);
  const ids = filters => filterRecords(records, filters, states).map(record => record.id);
  assert.deepEqual(ids({ calibration: "failed" }), ["FT-2"]);
  assert.deepEqual(ids({ recordType: "training" }), ["FT-3"]);
  assert.deepEqual(ids({ attention: "yes" }), ["FT-2"]);
  assert.deepEqual(ids({ kit: "demo" }), []);
  assert.equal(ids({ kit: DEMO_PROFILE.id }).length, 3);
  assert.deepEqual(ids({ ...EMPTY_FILTERS }), ["FT-1", "FT-2", "FT-3"]);
  assert.equal(activeFilterCount({ ...EMPTY_FILTERS, query: " ", kit: "x" }), 1);
  assert.deepEqual(sortRecords(records, "newest").map(record => record.id), ["FT-2", "FT-1", "FT-3"]);
  assert.deepEqual(sortRecords(records, "operator").map(record => record.operatorId), ["A", "B", "TRAINING"]);
  assert.equal(records[0].id, "FT-1");
});

test("profile import accepts a clean file and rejects unsafe or incomplete ones", () => {
  assert.equal(parseProfileFile(JSON.stringify({ schema: "fieldnote.kit-profile", schemaVersion: 1, profile: importable() })).id, "lab-kit");
  assert.throws(() => parseProfileFile("{"), /not valid JSON/);
  assert.throws(() => parseProfileFile("{}"), /schema/);
  assert.throws(() => parseProfileFile(" ".repeat(70000)), /64 KB/);
  for (const [change, message] of [
    [{ id: DEMO_PROFILE.id }, /built-in demo/], [{ id: "<img>" }, /Profile ID/], [{ name: "" }, /Name is required/], [{ validationStatus: "validated" }, /Validation status/],
    [{ expected: { positive: [1, 2, 300], negative: [1, 2, 3] } }, /Positive colour/], [{ expected: { positive: [1, 2, 3], negative: [1, 2, 3] } }, /different/],
    [{ thresholds: { maxDistance: 999, minSeparation: 1, minimumConfidence: .5 } }, /between 15 and 150/], [{ surprise: 1 }, /Unknown fields/]
  ]) assert.throws(() => validateProfile(importable(change)), message);
});

test("manufacturer validation needs full provenance and is lost when thresholds are edited", () => {
  assert.throws(() => validateProfile(importable({ validationStatus: "manufacturer-validated", provenance: null })), /issuer is required.*reviewer is required/);
  const provenance = { issuer: "Fixture", documentReference: "Fixture", documentDate: "2026-01-01", reviewedBy: "Fixture" };
  assert.throws(() => validateProfile(importable({ validationStatus: "manufacturer-validated", provenance: { ...provenance, documentDate: "soon" } })), /YYYY-MM-DD/);
  const storage = memoryStorage();
  const claimed = importProfile(importable({ validationStatus: "manufacturer-validated", provenance }), storage);
  assert.equal(effectiveStatus(claimed), "manufacturer-validated");
  const edited = saveProfileThresholds({ ...claimed.thresholds, maxDistance: 100 }, storage, claimed.id);
  assert.equal(effectiveStatus(edited), "local-override");
  assert.equal(profileExport(edited).profile.validationStatus, "unverified");
});

test("profile storage: select, override, remove, and refuse damaged settings", () => {
  const storage = memoryStorage();
  importProfile(importable(), storage);
  assert.throws(() => importProfile(importable(), storage), /already exists/);
  setActiveProfile("lab-kit", storage);
  assert.equal(loadProfiles(storage).active.id, "lab-kit");
  removeProfile("lab-kit", storage);
  assert.equal(loadProfiles(storage).active.id, DEMO_PROFILE.id);
  saveProfileThresholds({ ...DEMO_PROFILE.thresholds, minSeparation: 30 }, storage);
  assert.equal(effectiveStatus(loadProfiles(storage).active), "local-override");
  storage.setItem("fieldnote.profiles.imported.v1", '[{"profile":{}}]');
  assert.throws(() => loadProfiles(storage), /could not be read/);
});

test("integrity report names edits, gaps, damaged entries and unavailable crypto", async () => {
  const records = await chain([{}, {}, {}, {}]);
  const intact = await buildIntegrityReport(records, { now: () => new Date("2026-10-05T00:00:00Z") });
  assert.deepEqual([intact.status, intact.recordCount, intact.verifiedAt], ["verified", 4, "2026-10-05T00:00:00.000Z"]);
  assert.equal(intact.chainHead, records[3].integrity.recordHash);

  const edited = structuredClone(records);
  edited[1].review.finalOutcome = "negative";
  const report = await buildIntegrityReport(edited);
  assert.deepEqual(report.issues.map(issue => [issue.type, issue.sequence]), [["content", 2]]);
  assert.deepEqual(report.entries.map(entry => entry.state), ["verified", "broken", "broken", "broken"]);

  const gap = await buildIntegrityReport([records[0], records[2], records[3]]);
  assert.deepEqual(gap.issues.map(issue => issue.type), ["missing", "link"]);
  assert.equal((await buildIntegrityReport(records, { malformed: [{ key: "x", reason: "y" }] })).status, "broken");
  assert.equal((await buildIntegrityReport(records, { cryptoProvider: {} })).status, "unavailable");
  assert.equal((await buildIntegrityReport([])).status, "empty");
  // Documented limit: removing the newest records leaves a chain that still verifies.
  assert.equal((await buildIntegrityReport(records.slice(0, 2))).status, "verified");
});

test("hashes can be recomputed from an exported copy, and older records without new fields verify", async () => {
  const records = await chain([{}, {}]);
  assert.equal((await buildIntegrityReport(JSON.parse(toSafeJson(records)))).status, "verified");
  const legacy = await sealRecord({ id: "FT-OLD", sequence: 1, integrity: { previousHash: null, recordHash: null } });
  assert.equal((await verifyRecordChain([legacy])).get("FT-OLD"), "verified");
  assert.equal(recordFault(records[0]), null);
  assert.match(recordFault({ id: "x", sequence: 1 }), /capture/);
});

test("records keep the profile values and override label they were made with", async () => {
  const [record] = await chain([{ profile: saveProfileThresholds({ ...DEMO_PROFILE.thresholds, maxDistance: 100 }, memoryStorage()) }]);
  assert.equal(record.kit.comparison.thresholds.maxDistance, 100);
  assert.deepEqual([record.kit.validationStatus, record.kit.thresholdOverride], ["local-override", true]);
});

function pixels(paint) {
  const width = 240, height = 240, data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) data.set([...paint(x, y), 255], (y * width + x) * 4);
  return { data, width, height };
}

test("image measurement classifies a clear image and names each failed check", () => {
  const regions = { reference: { x: .05, y: .05, width: .3, height: .3 }, reaction: { x: .6, y: .05, width: .3, height: .3 } };
  const scene = scale => (x, y) => (y > 120 ? ((x + y) % 2 ? [90, 90, 90] : [150, 150, 150]) : x < 120 ? [235, 235, 235] : [188, 76, 66]).map(value => value * scale);
  const clear = measureImage(pixels(scene(1)), regions);
  assert.equal(clear.result.classification, "positive");
  const dark = measureImage(pixels(scene(.08)), regions);
  assert.deepEqual([dark.result.classification, dark.result.reasonCode, dark.calibrationStatus], ["inconclusive", "calibration-failed", "failed"]);
  assert.match(dark.issues.join(), /Low light.*too dark/);
  const blurred = measureImage(pixels(() => [128, 128, 128]), regions);
  assert.equal(blurred.result.reasonCode, "quality-failed");
  assert.match(blurred.result.explanation, /blur/);
});

test("calibration steps match the classifier's calibrated colour", () => {
  const input = { referenceRgb: [200, 220, 230], reactionRgb: [160, 72, 60] };
  const steps = calibrationSteps({ ...input, referenceWhite: DEMO_PROFILE.referenceWhite });
  assert.deepEqual(steps.map(step => Math.round(step.calibrated)), classifyReaction(input).calibratedRgb);
  assert.equal(calibrationSteps({ referenceRgb: [0, 1, 1], reactionRgb: [1, 1, 1], referenceWhite: [235, 235, 235] }), null);
});

test("changing a region discards the old suggestion, and the keyboard keeps boxes inside the image", () => {
  const session = Object.assign(freshSession(), { analysis: {}, reviewChoice: "positive" });
  assert.equal(setRegion(session, { x: 0, y: 0, width: .001, height: .5 }), false);
  assert.ok(session.analysis);
  assert.equal(setRegion(session, { x: 0, y: 0, width: .2, height: .2 }), true);
  assert.deepEqual([session.analysis, session.reviewChoice, session.regionMode], [null, null, "reaction"]);
  for (let index = 0; index < 100; index += 1) nudgeRegion(session, "ArrowRight", index % 2 === 0);
  const { x, width } = session.regions.reaction;
  assert.ok(x + width <= 1.000001);
});

test("empty pages say so and show no figures", async () => {
  const state = await viewState([]);
  assert.match(renderOverview(state), /No field tests saved yet/);
  assert.match(renderInsights(state), /Not enough data/);
  assert.doesNotMatch(renderInsights(state), /%<\/strong>/);
  assert.match(renderIntegrity(state), /Nothing to audit yet/);
  assert.match(renderTestLog(state), /No records yet/);
});

test("overview and insights never show operators, locations or hashes", async () => {
  const state = await viewState(await chain(Array.from({ length: 6 }, (_, index) => ({ at: `2026-10-0${index + 1}T10:00:00` }))));
  for (const html of [renderOverview(state), renderInsights(state)]) assert.doesNotMatch(html, /SECRET|abababab/);
  assert.doesNotMatch(renderInsights(state), /FT-\d/);
  assert.match(renderInsights(state), /0 of 6 field tests/);
  assert.doesNotMatch(JSON.stringify(integrityExport(state.report, { exportedAt: "" })), /SECRET/);
});

test("stored text cannot inject HTML into pages, reports or JSON exports", async () => {
  const attack = '<img src=x onerror=alert(1)></script>';
  const [record] = await chain([{ operator: attack, final: "negative", reason: attack }]);
  record.kit.name = attack;
  const state = await viewState([record]);
  const outputs = [renderRecord(state, record.id), renderTestLog(state), renderOverview(state), renderInsights(state),
    recordReport(record, { printedAt: "2026-10-01" }), toSafeJson(recordExport(record, { exportedAt: "" }))];
  for (const html of outputs) assert.doesNotMatch(html, /<img src=x|<\/script>/);
  assert.match(outputs[4], /PRESUMPTIVE RESULT ONLY/);
  assert.equal(safeFilename("../../a b<c>", "json"), "a-b-c-.json");
});

test("training examples are labelled in reports and exports", async () => {
  const [record] = await chain([{ type: "training" }]);
  assert.match(recordReport(record, { printedAt: "2026-10-01" }), /NOT A FIELD TEST/);
  assert.match(recordExport(record, { exportedAt: "" }).documentType, /TRAINING EXAMPLE/);
});
