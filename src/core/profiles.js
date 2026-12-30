export const DEMO_PROFILE = Object.freeze({
  id: "demo-color-card-v1",
  name: "Demo color card · synthetic",
  kitType: "Demonstration colorimetric kit",
  version: "demo-classifier/1.0",
  source: "Synthetic example calibration values created for this prototype; not supplied by a manufacturer.",
  referenceWhite: Object.freeze([235, 235, 235]),
  expected: Object.freeze({
    positive: Object.freeze([188, 76, 66]),
    negative: Object.freeze([70, 164, 106])
  }),
  thresholds: Object.freeze({
    maxDistance: 72,
    minSeparation: 19,
    minimumConfidence: 0.42
  })
});

export const DEFAULT_THRESHOLDS = Object.freeze({ ...DEMO_PROFILE.thresholds });
export const PROFILE_STORAGE_KEY = "fieldnote.profile.demo.v1";

export function validateThresholds(input) {
  const values = {
    maxDistance: Number(input?.maxDistance),
    minSeparation: Number(input?.minSeparation),
    minimumConfidence: Number(input?.minimumConfidence)
  };
  if (!Number.isFinite(values.maxDistance) || values.maxDistance < 15 || values.maxDistance > 150) {
    throw new RangeError("Maximum colour distance must be between 15 and 150 RGB units.");
  }
  if (!Number.isFinite(values.minSeparation) || values.minSeparation < 0 || values.minSeparation > 120) {
    throw new RangeError("Minimum class separation must be between 0 and 120 RGB units.");
  }
  if (!Number.isFinite(values.minimumConfidence) || values.minimumConfidence < 0 || values.minimumConfidence > 1) {
    throw new RangeError("Minimum confidence must be between 0 and 1.");
  }
  return values;
}

export function loadProfile(storage = globalThis.localStorage) {
  if (!storage) return { ...DEMO_PROFILE, thresholds: { ...DEFAULT_THRESHOLDS } };
  try {
    const saved = storage.getItem(PROFILE_STORAGE_KEY);
    if (!saved) return { ...DEMO_PROFILE, thresholds: { ...DEFAULT_THRESHOLDS } };
    const parsed = JSON.parse(saved);
    return { ...DEMO_PROFILE, thresholds: validateThresholds(parsed.thresholds) };
  } catch (error) {
    if (error instanceof RangeError) throw error;
    throw new Error(`Saved kit profile could not be read: ${error.message}`);
  }
}

export function saveProfileThresholds(thresholds, storage = globalThis.localStorage) {
  if (!storage) throw new Error("Local profile settings are not available in this browser.");
  const validated = validateThresholds(thresholds);
  try {
    storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({ thresholds: validated }));
  } catch (error) {
    throw new Error(`Profile settings could not be saved: ${error.message}`);
  }
  return { ...DEMO_PROFILE, thresholds: validated };
}
