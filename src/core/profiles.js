export const DEMO_PROFILE = Object.freeze({
  id: "demo-color-card-v1",
  name: "Demo color card · synthetic",
  kitType: "Demonstration colorimetric kit",
  version: "demo-classifier/1.0",
  source: "Synthetic example calibration values created for this prototype; not supplied by a manufacturer.",
  validationStatus: "synthetic-demo",
  provenance: null,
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
export const IMPORTED_STORAGE_KEY = "fieldnote.profiles.imported.v1";
export const ACTIVE_STORAGE_KEY = "fieldnote.profiles.active.v1";
export const PROFILE_KEYS = Object.freeze([PROFILE_STORAGE_KEY, IMPORTED_STORAGE_KEY, ACTIVE_STORAGE_KEY]);
export const PROFILE_SCHEMA = "fieldnote.kit-profile";
export const MAX_PROFILE_BYTES = 64 * 1024;

export const VALIDATION_STATUSES = Object.freeze({
  "synthetic-demo": { label: "Synthetic demo", note: "Invented values for demonstrating the software. Not for field use." },
  unverified: { label: "Unverified", note: "No validation evidence is recorded for this profile." },
  "manufacturer-validated": {
    label: "Manufacturer validation claimed",
    note: "The imported file claims manufacturer validation and names a source document. Fieldnote has not checked that claim."
  },
  "local-override": { label: "Unverified local override", note: "Thresholds were edited on this device, so any validation claim no longer applies." }
});

/** Edited thresholds always outrank whatever status the profile was supplied with. */
export function effectiveStatus(profile) {
  if (profile.overridden) return "local-override";
  return Object.hasOwn(VALIDATION_STATUSES, profile.validationStatus) ? profile.validationStatus : "unverified";
}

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

const sameThresholds = (a, b) => Object.keys(DEFAULT_THRESHOLDS).every(key => a[key] === b[key]);

function resolve(profile, override = null) {
  const thresholds = { ...(override || profile.thresholds) };
  return {
    ...profile, thresholds, defaultThresholds: { ...profile.thresholds },
    overridden: !sameThresholds(thresholds, profile.thresholds)
  };
}

export const demoProfile = () => resolve(DEMO_PROFILE);

export class ProfileValidationError extends Error {
  constructor(problems) {
    super(`This profile was not imported. ${problems.join(" ")}`);
    this.name = "ProfileValidationError";
    this.problems = problems;
  }
}

const PROFILE_FIELDS = ["id", "name", "kitType", "version", "source", "validationStatus", "provenance", "referenceWhite", "expected", "thresholds"];
const PROVENANCE_FIELDS = { issuer: "issuer", documentReference: "document reference", documentDate: "document date", reviewedBy: "reviewer" };
const isObject = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** Returns a clean copy containing only known fields, or throws with every problem found. */
export function validateProfile(input) {
  if (!isObject(input)) throw new ProfileValidationError(["The profile section is missing."]);
  const problems = [];
  const text = (source, key, label, max) => {
    const value = typeof source?.[key] === "string" ? source[key].trim() : "";
    if (!value) problems.push(`${label} is required.`);
    else if (value.length > max) problems.push(`${label} must be ${max} characters or fewer.`);
    return value;
  };
  const rgb = (value, label, minimum = 0) => {
    const valid = Array.isArray(value) && value.length === 3 && value.every(channel =>
      typeof channel === "number" && Number.isFinite(channel) && channel >= minimum && channel <= 255);
    if (!valid) problems.push(`${label} must be three numbers from ${minimum} to 255.`);
    return valid ? [...value] : null;
  };
  const unknown = Object.keys(input).filter(key => !PROFILE_FIELDS.includes(key));
  if (unknown.length) problems.push(`Unknown fields: ${unknown.slice(0, 5).join(", ")}.`);
  const profile = {
    id: text(input, "id", "Profile ID", 64),
    name: text(input, "name", "Name", 100),
    kitType: text(input, "kitType", "Kit type", 100),
    version: text(input, "version", "Version", 60),
    source: text(input, "source", "Source", 500)
  };
  if (profile.id && !/^[a-z0-9][a-z0-9._-]*$/i.test(profile.id)) {
    problems.push("Profile ID may only use letters, numbers, dots, dashes and underscores.");
  }
  if (profile.id === DEMO_PROFILE.id) problems.push("That profile ID belongs to the built-in demo. Give the file a different ID.");

  profile.validationStatus = input.validationStatus;
  if (!["synthetic-demo", "unverified", "manufacturer-validated"].includes(profile.validationStatus)) {
    problems.push('Validation status must be "synthetic-demo", "unverified" or "manufacturer-validated".');
  }
  profile.provenance = null;
  if (isObject(input.provenance) || profile.validationStatus === "manufacturer-validated") {
    profile.provenance = {};
    for (const [key, label] of Object.entries(PROVENANCE_FIELDS)) {
      profile.provenance[key] = text(input.provenance, key, `Provenance ${label}`, 200);
    }
    const date = profile.provenance.documentDate;
    if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)))) {
      problems.push("Provenance document date must be written as YYYY-MM-DD.");
    }
  } else if (input.provenance != null) {
    problems.push("Provenance must be an object or null.");
  }

  profile.referenceWhite = rgb(input.referenceWhite, "Reference patch colour", 28);
  profile.expected = {
    positive: rgb(input.expected?.positive, "Positive colour"),
    negative: rgb(input.expected?.negative, "Negative colour")
  };
  const { positive, negative } = profile.expected;
  if (positive && negative && positive.every((value, index) => value === negative[index])) {
    problems.push("Positive and negative colours must be different.");
  }
  try {
    profile.thresholds = validateThresholds(input.thresholds);
  } catch (error) {
    problems.push(error.message);
  }
  if (problems.length) throw new ProfileValidationError(problems);
  return profile;
}

export function parseProfileFile(content) {
  if (new TextEncoder().encode(content).length > MAX_PROFILE_BYTES) throw new ProfileValidationError(["The file is larger than 64 KB."]);
  let parsed;
  try { parsed = JSON.parse(content); } catch { throw new ProfileValidationError(["The file is not valid JSON."]); }
  if (parsed?.schema !== PROFILE_SCHEMA || parsed.schemaVersion !== 1) {
    throw new ProfileValidationError([`The file must declare schema "${PROFILE_SCHEMA}" and schemaVersion 1.`]);
  }
  return validateProfile(parsed.profile);
}

/** Exports supplied thresholds, or the edited ones with every validation claim removed. */
export function profileExport(profile) {
  const { defaultThresholds, overridden, ...fields } = profile;
  return {
    schema: PROFILE_SCHEMA,
    schemaVersion: 1,
    profile: {
      ...fields,
      ...(overridden ? {
        id: `${profile.id}-local`.slice(0, 64),
        validationStatus: profile.validationStatus === "synthetic-demo" ? "synthetic-demo" : "unverified",
        source: `${profile.source} Thresholds edited locally; unverified.`.slice(-500)
      } : {})
    }
  };
}

function requireStorage(storage) {
  if (!storage) throw new Error("Local profile settings are not available in this browser.");
  return storage;
}

function write(storage, key, value) {
  try { requireStorage(storage).setItem(key, JSON.stringify(value)); } catch (error) {
    throw new Error(`Profile settings could not be saved: ${error.message}`);
  }
}

function readImported(storage) {
  const saved = JSON.parse(storage?.getItem(IMPORTED_STORAGE_KEY) || "[]");
  if (!Array.isArray(saved)) throw new Error("Imported profile list is damaged.");
  return saved.map(entry => ({
    profile: validateProfile(entry?.profile),
    override: entry.override ? validateThresholds(entry.override) : null
  }));
}

export function loadProfile(storage = globalThis.localStorage) {
  if (!storage) return demoProfile();
  try {
    const saved = storage.getItem(PROFILE_STORAGE_KEY);
    return saved ? resolve(DEMO_PROFILE, validateThresholds(JSON.parse(saved).thresholds)) : demoProfile();
  } catch (error) {
    if (error instanceof RangeError) throw error;
    throw new Error(`Saved kit profile could not be read: ${error.message}`);
  }
}

/** Returns every selectable profile and the active one. Damaged settings throw so they are never silently used. */
export function loadProfiles(storage = globalThis.localStorage) {
  let imported;
  let activeId;
  const demo = loadProfile(storage);
  try {
    imported = readImported(storage).map(entry => resolve(entry.profile, entry.override));
    activeId = JSON.parse(storage?.getItem(ACTIVE_STORAGE_KEY) || "null");
  } catch (error) {
    throw new Error(`Saved kit profiles could not be read: ${error.message}`);
  }
  const profiles = [demo, ...imported];
  return { profiles, active: profiles.find(profile => profile.id === activeId) || demo };
}

export function setActiveProfile(id, storage = globalThis.localStorage) {
  if (!loadProfiles(storage).profiles.some(profile => profile.id === id)) throw new Error("That profile is not available.");
  write(storage, ACTIVE_STORAGE_KEY, id);
}

export function importProfile(profile, storage = globalThis.localStorage) {
  const clean = validateProfile(profile);
  const existing = readImported(requireStorage(storage));
  if (existing.some(entry => entry.profile.id === clean.id)) {
    throw new ProfileValidationError([`A profile with ID "${clean.id}" already exists. Remove it first or change the ID.`]);
  }
  write(storage, IMPORTED_STORAGE_KEY, [...existing, { profile: clean, override: null }]);
  return resolve(clean);
}

export function removeProfile(id, storage = globalThis.localStorage) {
  write(storage, IMPORTED_STORAGE_KEY, readImported(requireStorage(storage)).filter(entry => entry.profile.id !== id));
}

export function saveProfileThresholds(thresholds, storage = globalThis.localStorage, id = DEMO_PROFILE.id) {
  requireStorage(storage);
  const validated = validateThresholds(thresholds);
  if (id === DEMO_PROFILE.id) {
    write(storage, PROFILE_STORAGE_KEY, { thresholds: validated });
    return resolve(DEMO_PROFILE, validated);
  }
  const entries = readImported(storage);
  const entry = entries.find(item => item.profile.id === id);
  if (!entry) throw new Error("That profile is not available.");
  entry.override = validated;
  write(storage, IMPORTED_STORAGE_KEY, entries);
  return resolve(entry.profile, validated);
}

export function clearProfileSettings(storage = globalThis.localStorage) {
  for (const key of PROFILE_KEYS) requireStorage(storage).removeItem(key);
}
