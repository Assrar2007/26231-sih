import test from "node:test";
import assert from "node:assert/strict";

import { classifyImageAnalysis, classifyReaction } from "../src/core/classifier.js";
import { inspectImage } from "../src/core/image.js";
import { DEMO_PROFILE, validateThresholds } from "../src/core/profiles.js";
import { canonicalize, sealRecord, sha256Hex, verifyRecordChain } from "../src/core/records.js";
import { filterRecords } from "../src/core/search.js";
import { getImageBlob, getRecord, listRecords, saveRecordWithImage } from "../src/core/store.js";

test("calibrates a shifted reference patch before classifying the reaction", () => {
  const result = classifyReaction({
    referenceRgb: [200, 220, 230],
    reactionRgb: [160, 72, 60]
  });
  assert.equal(result.classification, "positive");
  assert.ok(result.confidence > 0.9);
  assert.match(result.explanation, /synthetic baseline/);
});

test("accepts a clear profile match at the confidence boundary", () => {
  const result = classifyReaction({
    referenceRgb: [235, 235, 235],
    reactionRgb: [...DEMO_PROFILE.expected.positive],
    thresholds: { ...DEMO_PROFILE.thresholds, minimumConfidence: 1 }
  });
  assert.equal(result.classification, "positive");
  assert.equal(result.confidence, 1);
});

test("returns inconclusive when classes overlap or colour is outside the profile range", () => {
  const overlap = classifyReaction({
    referenceRgb: [235, 235, 235],
    reactionRgb: [129, 120, 86],
    thresholds: { maxDistance: 100, minSeparation: 10, minimumConfidence: 0.2 }
  });
  assert.equal(overlap.classification, "inconclusive");
  assert.match(overlap.explanation, /too close|overlap/i);

  const outside = classifyReaction({
    referenceRgb: [235, 235, 235],
    reactionRgb: [210, 210, 210]
  });
  assert.equal(outside.classification, "inconclusive");
  assert.match(outside.explanation, /outside/);
});

test("invalid inputs, failed calibration, and invalid profile thresholds are inconclusive", () => {
  assert.equal(classifyImageAnalysis({ imageValid: false }).classification, "inconclusive");
  assert.equal(classifyImageAnalysis({
    imageValid: true, calibrationValid: false,
    referenceRgb: [235, 235, 235], reactionRgb: [188, 76, 66]
  }).classification, "inconclusive");
  assert.equal(classifyReaction({
    referenceRgb: [0, 0, 0], reactionRgb: [188, 76, 66]
  }).classification, "inconclusive");
  assert.equal(classifyReaction({
    referenceRgb: [235, 235, 235], reactionRgb: [188, 76, 66],
    profile: { ...DEMO_PROFILE, id: "unsupported", expected: null }
  }).classification, "inconclusive");
  assert.throws(() => validateThresholds({ maxDistance: 151, minSeparation: 10, minimumConfidence: .4 }), RangeError);
});

test("unsupported, empty, and oversized image inputs fail safely", async () => {
  const unsupported = await inspectImage({ file: { type: "application/pdf", size: 100 } });
  assert.equal(unsupported.result.classification, "inconclusive");
  assert.match(unsupported.issues[0], /Unsupported image type/);

  const empty = await inspectImage({ file: { type: "image/png", size: 0 } });
  assert.equal(empty.result.classification, "inconclusive");
  assert.match(empty.issues[0], /empty/);

  const oversized = await inspectImage({ file: { type: "image/jpeg", size: 20 * 1024 * 1024 + 1 } });
  assert.equal(oversized.result.classification, "inconclusive");
  assert.match(oversized.issues[0], /20 MB/);
});

test("canonical record hashing is stable and detects changes", async () => {
  assert.equal(canonicalize({ b: 2, a: 1 }), canonicalize({ a: 1, b: 2 }));
  assert.equal(await sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  const base = {
    id: "FT-1", sequence: 1, operatorId: "demo-operator",
    integrity: { previousHash: null, recordHash: null }
  };
  const sealed = await sealRecord(base);
  assert.equal((await verifyRecordChain([sealed])).get("FT-1"), "verified");
  const altered = structuredClone(sealed);
  altered.operatorId = "changed";
  assert.equal((await verifyRecordChain([altered])).get("FT-1"), "broken");
});

test("hash-chain verification detects a missing earlier record", async () => {
  const first = await sealRecord({
    id: "FT-1", sequence: 1, integrity: { previousHash: null, recordHash: null }
  });
  const second = await sealRecord({
    id: "FT-2", sequence: 2, integrity: { previousHash: first.integrity.recordHash, recordHash: null }
  });
  assert.equal((await verifyRecordChain([first, second])).get("FT-2"), "verified");
  assert.equal((await verifyRecordChain([second])).get("FT-2"), "broken");
});

test("reports not verifiable rather than broken when Web Crypto is unavailable", async () => {
  const states = await verifyRecordChain([
    { id: "FT-1", sequence: 1, integrity: { previousHash: null, recordHash: "hash" } }
  ], null);
  assert.equal(states.get("FT-1"), "not verifiable");
});

test("search filters by text, reviewed outcome, review status, dates and integrity", () => {
  const records = [
    {
      id: "FT-A", operatorId: "A-17", kit: { name: "Demo card", profileId: "demo" },
      capture: { capturedAt: "2026-10-01T10:00:00.000Z" },
      review: { finalOutcome: "positive", changed: true, suggestedOutcome: "negative" }
    },
    {
      id: "FT-B", operatorId: "B-22", kit: { name: "Demo card", profileId: "demo" },
      capture: { capturedAt: "2026-10-04T10:00:00.000Z" },
      review: { finalOutcome: "inconclusive", changed: false, suggestedOutcome: "inconclusive" }
    }
  ];
  const states = new Map([["FT-A", "verified"], ["FT-B", "broken"]]);
  assert.deepEqual(filterRecords(records, {
    query: "a-17", result: "positive", reviewStatus: "corrected",
    dateFrom: "2026-10-01", dateTo: "2026-10-01", integrity: "verified"
  }, states).map(record => record.id), ["FT-A"]);
  assert.deepEqual(filterRecords(records, { integrity: "broken" }, states).map(record => record.id), ["FT-B"]);
  assert.deepEqual(filterRecords(records, { dateFrom: "2026-10-02" }, states).map(record => record.id), ["FT-B"]);
});

class FakeRequest {
  constructor(run) {
    queueMicrotask(() => {
      try {
        this.result = run();
        this.onsuccess?.({ target: this });
      } catch (error) {
        this.error = error;
        this.onerror?.({ target: this });
      }
    });
  }
}

class FakeTransaction {
  constructor(database) {
    this.database = database;
    setTimeout(() => this.oncomplete?.(), 0);
  }
  objectStore(name) {
    const items = this.database.stores.get(name);
    return {
      getAll: () => new FakeRequest(() => [...items.values()]),
      get: key => new FakeRequest(() => items.get(key)),
      add: value => new FakeRequest(() => {
        const key = value.id;
        if (items.has(key)) throw new Error("Duplicate key");
        items.set(key, value);
      }),
      put: value => new FakeRequest(() => items.set(value.id, value))
    };
  }
}

class FakeDatabase {
  constructor() {
    this.stores = new Map();
    this.objectStoreNames = { contains: name => this.stores.has(name) };
  }
  createObjectStore(name) { this.stores.set(name, new Map()); }
  transaction() { return new FakeTransaction(this); }
}

test("IndexedDB persistence stores and reopens record metadata and its separate image", async () => {
  const database = new FakeDatabase();
  globalThis.indexedDB = {
    open() {
      const request = {};
      setTimeout(() => {
        request.result = database;
        request.onupgradeneeded?.();
        request.onsuccess?.();
      }, 0);
      return request;
    }
  };
  const record = {
    id: "FT-PERSIST", sequence: 1,
    integrity: { previousHash: null, recordHash: "demo-hash" }
  };
  const image = new Blob(["image-bytes"], { type: "image/png" });
  await saveRecordWithImage(record, image);
  assert.equal((await listRecords()).length, 1);
  assert.equal((await getRecord(record.id)).id, record.id);
  assert.equal(await (await getImageBlob(record.id)).text(), "image-bytes");
});
