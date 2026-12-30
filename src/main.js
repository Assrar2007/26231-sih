import { analyzeSession, drawSession, freshSession, loadImage, nudgeRegion, setRegion } from "./capture.js";
import { integrityExport, profileExportName, recordExport, safeFilename, toSafeJson, workspaceExport } from "./core/exports.js";
import { buildIntegrityReport } from "./core/integrity.js";
import {
  clearProfileSettings, demoProfile, importProfile, loadProfiles, MAX_PROFILE_BYTES, parseProfileFile, profileExport,
  removeProfile, saveProfileThresholds, setActiveProfile
} from "./core/profiles.js";
import { createRecordDraft, hashImage, isTraining, RECORD_TYPES, sealRecord } from "./core/records.js";
import { parseHash, routeHref, ROUTES } from "./core/routes.js";
import { EMPTY_FILTERS } from "./core/search.js";
import { clearRecords, getImageBlob, readWorkspace, saveRecordWithImage } from "./core/store.js";
import { renderCaptureGuide } from "./pages/capture-guide.js";
import { renderInsights } from "./pages/insights.js";
import { renderIntegrity } from "./pages/integrity.js";
import { renderNewTest } from "./pages/create-record.js";
import { renderOverview } from "./pages/overview.js";
import { renderProfiles } from "./pages/profiles.js";
import { renderQuality } from "./pages/quality.js";
import { renderRecord, renderRecordIndex } from "./pages/record.js";
import { renderSettings } from "./pages/settings.js";
import { renderLogResults, renderTestLog } from "./pages/record-log.js";
import { createPracticeImage, EXAMPLE_REGIONS } from "./practice.js";
import { auditReport, recordReport } from "./report.js";
import { button, emptyState, escapeHtml, icon, notice, pageHeading, plural } from "./ui.js";

const $ = selector => document.querySelector(selector);
const app = $("#app");
const now = () => new Date().toISOString();

const state = {
  records: [], malformed: [], report: null, integrityStates: new Map(), imageStates: new Map(),
  loading: true, storageError: null, checking: false,
  profiles: [demoProfile()], profile: demoProfile(), profileError: null, importProblems: [], inspectProfileId: null,
  draft: freshSession(), practice: freshSession(),
  filters: { ...EMPTY_FILTERS }, sort: "newest",
  detail: { id: null, imageUrl: null, imageStatus: null },
  environment: { locationPermission: "unknown", usage: null, persisted: null }
};
const sessionFor = key => (key === "practice" ? state.practice : state.draft);

// ---------- Rendering ----------

const NEEDS_RECORDS = new Set(["overview", "test-log", "record", "integrity", "insights"]);
const PAGES = {
  overview: () => renderOverview(state),
  "new-test": () => renderNewTest(state),
  "test-log": () => renderTestLog(state),
  record: id => (id ? renderRecord(state, id) : renderRecordIndex(state)),
  profiles: () => renderProfiles(state),
  "capture-guide": () => renderCaptureGuide(state),
  quality: id => renderQuality(state, id),
  integrity: id => renderIntegrity(state, id),
  insights: () => renderInsights(state),
  settings: () => renderSettings(state)
};

let shownRoute = null;

function pageHtml(route) {
  const title = escapeHtml(ROUTES[route.name].title);
  if (state.loading && route.name !== "capture-guide") return `${pageHeading(title, "")}<p class="muted" role="status">Loading records and checking the chain…</p>`;
  if (state.storageError && NEEDS_RECORDS.has(route.name)) {
    return `${pageHeading(title, "")}<section class="card">${emptyState("Saved records could not be opened", escapeHtml(state.storageError), button("Try again", "reload-records", { tone: "primary" }))}</section>`;
  }
  const banner = state.malformed.length && NEEDS_RECORDS.has(route.name) && route.name !== "integrity"
    ? notice("bad", `${plural(state.malformed.length, "stored entry").replace("entrys", "entries")} could not be read`, "Damaged entries are left out of the lists and counts below. New records are blocked.", '<a class="button button-secondary button-small" href="#integrity">See details</a>') : "";
  return banner + PAGES[route.name](route.id);
}

function focusSelector(element) {
  if (!element || !app.contains(element)) return null;
  if (element.id) return `#${CSS.escape(element.id)}`;
  if (element.name) return `[name="${CSS.escape(element.name)}"]${element.type === "radio" ? `[value="${CSS.escape(element.value)}"]` : ""}`;
  if (!element.dataset.action) return null;
  return Object.entries(element.dataset).map(([key, value]) => `[data-${key}="${CSS.escape(value)}"]`).join("");
}

function render() {
  const route = parseHash(location.hash);
  if (!route.known) {
    history.replaceState(null, "", "#overview");
    toast("That page does not exist. Showing Overview.", "error");
  }
  const routeKey = `${route.name}/${route.id || ""}`;
  const moved = routeKey !== shownRoute;
  const focused = moved ? null : focusSelector(document.activeElement);
  const openDetails = moved ? [] : [...app.querySelectorAll("details")].map(element => element.open);

  if (["record", "quality", "integrity"].includes(route.name) && route.id) prepareDetail(route.id);
  app.innerHTML = pageHtml(route);

  document.title = `${ROUTES[route.name].title} | Fieldnote`;
  $("#page-title").textContent = ROUTES[route.name].title;
  document.querySelectorAll("[data-route]").forEach(link => {
    if (link.dataset.route === route.name) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  const inTabs = Boolean($(`.tab-bar [data-route="${route.name}"]`));
  $("#menu-button").classList.toggle("contains-current", !inTabs);

  app.querySelectorAll("[data-canvas]").forEach(canvas => drawSession(canvas, sessionFor(canvas.dataset.canvas)));
  const still = $("[data-canvas-static]");
  if (still) drawSession(still, state.draft);

  if (moved) {
    // The first render keeps the browser's own focus and scroll position.
    if (shownRoute !== null) {
      closeMenu();
      window.scrollTo(0, 0);
      app.focus({ preventScroll: true });
    }
    shownRoute = routeKey;
    if (route.name === "settings") void readEnvironment();
  } else {
    app.querySelectorAll("details").forEach((element, index) => { if (openDetails[index]) element.open = true; });
    if (focused) $(focused)?.focus({ preventScroll: true });
  }
}

function toast(message, type = "success") {
  const element = document.createElement("div");
  element.className = `toast ${type === "error" ? "toast-error" : ""}`;
  element.textContent = message;
  // Only the latest message is shown, so toasts never pile up over the page.
  $("#toast-region").replaceChildren(element);
  setTimeout(() => element.remove(), type === "error" ? 8000 : 4500);
}

function confirmAction({ title, message, confirmLabel, phrase = null, danger = false }) {
  const dialog = $("#confirm-dialog");
  const submit = $("#confirm-submit");
  const input = $("#confirm-phrase");
  $("#confirm-title").textContent = title;
  $("#confirm-message").textContent = message;
  submit.textContent = confirmLabel;
  submit.className = `button ${danger ? "button-danger-solid" : "button-primary"}`;
  $("#confirm-phrase-field").hidden = !phrase;
  $("#confirm-phrase-text").textContent = phrase || "";
  input.value = "";
  const check = () => { submit.disabled = Boolean(phrase) && input.value.trim() !== phrase; };
  check();
  input.oninput = check;
  // A dialog keeps its last returnValue, so Escape would otherwise repeat an earlier "confirm".
  dialog.returnValue = "";
  return new Promise(resolve => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "confirm"), { once: true });
    dialog.showModal();
  });
}

// ---------- Records and integrity ----------

async function refreshRecords() {
  try {
    const { records, malformed } = await readWorkspace();
    const report = await buildIntegrityReport(records, { malformed });
    Object.assign(state, {
      records, malformed, report, storageError: null,
      integrityStates: new Map(report.entries.map(entry => [entry.id, entry.state]))
    });
  } catch (error) {
    state.storageError = error.message || "Local records could not be loaded.";
  }
  state.loading = false;
}

async function checkImage(record) {
  if (!globalThis.crypto?.subtle) return { status: "not verifiable", blob: await getImageBlob(record.id) };
  const blob = await getImageBlob(record.id);
  if (!blob) return { status: "broken", blob: null };
  return { status: await hashImage(blob) === record.capture?.image?.sha256 ? "verified" : "broken", blob };
}

/** Loads the image for the record being shown. Record, Quality and Integrity share it. */
function prepareDetail(id) {
  if (state.detail.id === id) return;
  const record = state.records.find(item => item.id === id);
  if (!record) return;
  if (state.detail.imageUrl) URL.revokeObjectURL(state.detail.imageUrl);
  const detail = { id, imageUrl: null, imageStatus: null };
  state.detail = detail;
  checkImage(record).then(({ status, blob }) => {
    detail.imageStatus = status;
    if (state.detail === detail && blob) detail.imageUrl = URL.createObjectURL(blob);
    state.imageStates.set(id, status);
  }).catch(error => {
    detail.imageStatus = "broken";
    toast(`The stored image could not be read: ${error.message}`, "error");
  }).finally(() => { if (state.detail === detail) render(); });
}

function newRecordId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return `FT-${crypto.randomUUID?.().toUpperCase() || Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

/** The lock stops two open tabs from both writing the same sequence number. */
const withWriteLock = work => (navigator.locks ? navigator.locks.request("fieldnote-write", work) : work());

async function persist(session, { recordType, operatorId, location: place, review }) {
  return withWriteLock(async () => {
    const { records, malformed } = await readWorkspace();
    const report = await buildIntegrityReport(records, { malformed });
    if (report.status === "unavailable" || !globalThis.crypto?.subtle) throw new Error("This page cannot calculate SHA-256 hashes, so the record was not saved. Open Fieldnote at http://localhost or over HTTPS.");
    if (report.status === "broken") throw new Error("The saved record chain failed its check, so no new record was added. See Integrity & audit.");
    const id = newRecordId();
    const record = await sealRecord(createRecordDraft({
      id, recordType, sequence: (report.headSequence || 0) + 1, previousHash: report.chainHead,
      operatorId, profile: state.profile, capturedAt: session.capturedAt, location: place, file: session.file,
      regions: session.regions, analysis: session.analysis, review, imageHash: await hashImage(session.file), createdAt: now()
    }));
    await saveRecordWithImage(record, session.file);
    return id;
  });
}

function fail(session, message) {
  session.error = message;
  render();
}

async function saveDraft() {
  const draft = state.draft;
  const operatorId = draft.operatorId.trim();
  if (!operatorId) return fail(draft, "Enter an operator identifier on the first step before saving.");
  if (!draft.file || !draft.analysis) return fail(draft, "Mark the regions and run the analysis before saving.");
  if (draft.reviewChoice !== draft.analysis.result.classification && !draft.reviewReason.trim()) {
    fail(draft, "Enter a reason for changing the suggested outcome.");
    return $("#review-reason")?.focus();
  }
  if (draft.location.status === "pending") return fail(draft, "Wait for the location request to finish, or answer the browser prompt.");
  if (draft.location.status === "manual" && !draft.location.value.trim()) return fail(draft, "Enter a location description, or remove the location.");
  const accepted = await confirmAction({
    title: "Save this record?",
    message: `Presumptive ${draft.reviewChoice}, operator ${operatorId}. The record is sealed when saved and cannot be edited.`,
    confirmLabel: "Save record"
  });
  if (!accepted || draft !== state.draft || !draft.analysis) return;
  try {
    const id = await persist(draft, {
      recordType: RECORD_TYPES.field, operatorId,
      location: { status: draft.location.status, value: draft.location.value.trim() || null },
      review: { finalOutcome: draft.reviewChoice, reason: draft.reviewReason.trim() }
    });
    state.draft = freshSession();
    await openSaved(id, "Record saved in this browser.");
  } catch (error) {
    fail(draft, error.message || "The record could not be saved.");
  }
}

async function saveTraining() {
  const practice = state.practice;
  if (!practice.analysis) return;
  const accepted = await confirmAction({
    title: "Save as a training example?",
    message: "It joins the test log and the record chain with a permanent training label. It is never counted as a field test, and single records cannot be deleted.",
    confirmLabel: "Save training example"
  });
  if (!accepted || !practice.analysis) return;
  try {
    const id = await persist(practice, {
      recordType: RECORD_TYPES.training, operatorId: "TRAINING", location: { status: "unavailable", value: null },
      review: { finalOutcome: practice.analysis.result.classification, reason: "" }
    });
    state.practice = freshSession();
    await openSaved(id, "Training example saved.");
  } catch (error) {
    fail(practice, error.message || "The training example could not be saved.");
  }
}

async function openSaved(id, message) {
  await refreshRecords();
  location.hash = routeHref("record", id);
  toast(message);
}

// ---------- Profiles ----------

function reloadProfiles() {
  try {
    const { profiles, active } = loadProfiles();
    Object.assign(state, { profiles, profile: active, profileError: null });
  } catch (error) {
    // Records stay readable, but analysis is blocked until the damaged settings are reset.
    Object.assign(state, { profiles: [demoProfile()], profile: demoProfile(), profileError: error.message });
  }
  // A suggestion made with other values must not be saved against this profile.
  for (const session of [state.draft, state.practice]) {
    if (!session.analysis) continue;
    session.analysis = null;
    session.reviewChoice = null;
    session.stage = Math.min(session.stage, 2);
  }
}

function changeProfiles(work, message) {
  try {
    work();
    reloadProfiles();
    render();
    toast(message);
  } catch (error) {
    toast(error.message, "error");
  }
}

async function acceptProfileFile(file) {
  if (!file) return;
  try {
    if (file.size > MAX_PROFILE_BYTES) throw new Error("The file is larger than 64 KB.");
    const profile = importProfile(parseProfileFile(await file.text()));
    state.importProblems = [];
    state.inspectProfileId = profile.id;
    reloadProfiles();
    toast("Profile imported. Check its values before using it.");
  } catch (error) {
    state.importProblems = error.problems || [error.message];
  }
  render();
}

// ---------- Exports and printing ----------

function download(payload, name) {
  try {
    const url = URL.createObjectURL(new Blob([toSafeJson(payload)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = safeFilename(name, "json");
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast("Export created. Check your browser's downloads.");
  } catch (error) {
    toast(`The export failed: ${error.message}`, "error");
  }
}

async function printHtml(html) {
  const root = $("#print-root");
  root.innerHTML = html;
  await Promise.all([...root.querySelectorAll("img")].map(image => image.decode().catch(() => {})));
  try { window.print(); } catch (error) { toast(`Printing failed: ${error.message}`, "error"); }
}

const asDataUrl = blob => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

async function exportWorkspace() {
  try {
    let images = null;
    if ($("#export-images")?.checked) {
      images = {};
      for (const record of state.records) {
        const blob = await getImageBlob(record.id);
        images[record.id] = blob ? await asDataUrl(blob) : null;
      }
    }
    download(workspaceExport({
      records: state.records, malformed: state.malformed, report: state.report,
      profiles: state.profiles.map(profile => profileExport(profile).profile), exportedAt: now(), images
    }), `fieldnote-workspace-${now().slice(0, 10)}`);
  } catch (error) {
    toast(`The export failed: ${error.message}`, "error");
  }
}

// ---------- Location and environment ----------

function requestLocation() {
  const draft = state.draft;
  if (!navigator.geolocation) return toast("This browser does not support device location. You can enter a description.", "error");
  const pending = { status: "pending", value: "" };
  draft.location = pending;
  render();
  const settle = value => {
    // The operator may have picked another option while the prompt was open.
    if (draft.location !== pending) return;
    draft.location = value;
    render();
  };
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => settle({ status: "consented", value: `${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)} (±${Math.round(coords.accuracy)} m)` }),
    error => {
      const denied = error.code === error.PERMISSION_DENIED;
      settle({ status: denied ? "denied" : "unavailable", value: "" });
      if (!denied) toast("Your location could not be found. You can enter a description.", "error");
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
  );
}

async function readEnvironment() {
  const attempt = async work => { try { return await work(); } catch { return null; } };
  const [permission, estimate, persisted] = await Promise.all([
    attempt(() => navigator.permissions?.query({ name: "geolocation" })),
    attempt(() => navigator.storage?.estimate()),
    attempt(() => navigator.storage?.persisted())
  ]);
  state.environment = { locationPermission: permission?.state || "unknown", usage: estimate?.usage ?? null, persisted: persisted ?? null };
  if (parseHash(location.hash).name === "settings") render();
}

// ---------- Actions ----------

function goToStep(stage) {
  const draft = state.draft;
  if (stage === 2) {
    if (!draft.operatorId.trim()) {
      fail(draft, "Enter an operator identifier to continue.");
      return $("#operator-id")?.focus();
    }
    if (!draft.file) return fail(draft, "Take or choose a test image to continue.");
  }
  if (stage === 3 && !draft.analysis) return;
  draft.stage = stage;
  draft.error = "";
  render();
  app.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

async function runAnalysis(session) {
  if (session.analyzing) return;
  if (state.profileError) return fail(session, "Saved profile settings are damaged. Reset them on the Kit profiles page before running an analysis.");
  if (!session.regions.reference || !session.regions.reaction) return fail(session, "Mark both the reference patch and the reaction area.");
  session.analyzing = true;
  session.error = "";
  render();
  await analyzeSession(session, state.profile);
  session.analyzing = false;
  render();
}

let latestPractice = null;

const actions = {
  camera: () => $("#image-camera")?.click(),
  browse: () => $("#image-file")?.click(),
  "step-details": () => goToStep(1),
  "step-mark": () => goToStep(2),
  "step-review": () => goToStep(3),
  "open-review": () => {
    // Details may be missing when the image was added on the Quality page.
    state.draft.stage = state.draft.operatorId.trim() ? 3 : 1;
    state.draft.error = state.draft.stage === 1 ? "Enter an operator identifier to continue." : "";
    location.hash = "#new-test";
  },
  "save-record": saveDraft,
  "discard-draft": async () => {
    if (!await confirmAction({ title: "Discard this test?", message: "The image, regions and entries are removed. This cannot be undone.", confirmLabel: "Discard test", danger: true })) return;
    state.draft = freshSession();
    render();
  },
  "region-mode": ({ session, mode }) => { sessionFor(session).regionMode = mode; render(); },
  "clear-regions": ({ session }) => {
    const target = sessionFor(session);
    Object.assign(target, { regions: { reference: null, reaction: null }, regionMode: "reference", analysis: null, reviewChoice: null, error: "" });
    render();
  },
  analyze: ({ session }) => runAnalysis(sessionFor(session)),
  "request-location": requestLocation,
  "manual-location": () => { state.draft.location = { status: "manual", value: "" }; render(); $("#manual-location")?.focus(); },
  "clear-location": () => { state.draft.location = { status: "unavailable", value: "" }; render(); },

  "practice-start": async ({ scenario }) => {
    const practice = freshSession();
    practice.scenario = scenario;
    latestPractice = practice;
    try { await loadImage(practice, await createPracticeImage(scenario)); } catch (error) { practice.error = escapeHtml(error.message); }
    // Ignore a slow image if another situation was picked meanwhile.
    if (latestPractice !== practice) return;
    state.practice = practice;
    render();
  },
  "practice-regions": () => { state.practice.regions = structuredClone(EXAMPLE_REGIONS); render(); },
  "practice-end": () => { state.practice = freshSession(); render(); },
  "save-training": saveTraining,

  "clear-filters": () => {
    state.filters = { ...EMPTY_FILTERS };
    history.replaceState(null, "", "#test-log");
    render();
  },
  "export-record": ({ id }) => {
    const record = state.records.find(item => item.id === id);
    if (record) download(recordExport(record, { chainState: state.integrityStates.get(id), imageState: state.detail.imageStatus, exportedAt: now() }), `${id}${isTraining(record) ? "-training" : "-presumptive"}`);
  },
  "print-record": ({ id }) => {
    const record = state.records.find(item => item.id === id);
    if (record) return printHtml(recordReport(record, { chainState: state.integrityStates.get(id), imageState: state.detail.imageStatus, imageUrl: state.detail.imageUrl, printedAt: now() }));
  },

  "inspect-profile": ({ id }) => { state.inspectProfileId = id; render(); },
  "use-profile": ({ id }) => changeProfiles(() => setActiveProfile(id), "Profile in use for new tests."),
  "import-profile": () => $("#profile-file")?.click(),
  "dismiss-import": () => { state.importProblems = []; render(); },
  "export-profile": ({ id }) => {
    const profile = state.profiles.find(item => item.id === id);
    if (profile) download(profileExport(profile), profileExportName(profile));
  },
  "remove-profile": async ({ id }) => {
    if (!await confirmAction({ title: "Remove this profile?", message: "Saved records keep the values they were made with.", confirmLabel: "Remove profile", danger: true })) return;
    state.inspectProfileId = null;
    changeProfiles(() => removeProfile(id), "Profile removed.");
  },
  "restore-thresholds": ({ id }) => {
    const profile = state.profiles.find(item => item.id === id);
    changeProfiles(() => saveProfileThresholds(profile.defaultThresholds, localStorage, id), "Supplied thresholds restored.");
  },
  "reset-profiles": async () => {
    if (!await confirmAction({ title: "Reset kit profile settings?", message: "This removes imported profiles and threshold overrides, and returns to the synthetic demo.", confirmLabel: "Reset profiles", danger: true })) return;
    state.inspectProfileId = null;
    changeProfiles(() => clearProfileSettings(), "Kit profile settings reset.");
  },

  "verify-chain": async () => {
    state.checking = true;
    render();
    await refreshRecords();
    state.checking = false;
    render();
    if (["verified", "empty"].includes(state.report?.status)) toast(state.records.length ? "Chain checked again. Every link matches." : "There are no records to check.");
    else toast("Chain checked again. See the result below.", "error");
  },
  "verify-images": async () => {
    state.checking = true;
    render();
    try {
      for (const record of state.records) state.imageStates.set(record.id, (await checkImage(record)).status);
      const bad = state.records.filter(record => state.imageStates.get(record.id) === "broken").length;
      toast(bad ? `${plural(bad, "image")} missing or changed.` : "All stored images checked.", bad ? "error" : "success");
    } catch (error) {
      toast(`Images could not be checked: ${error.message}`, "error");
    }
    state.checking = false;
    render();
  },
  "export-integrity": () => download(integrityExport(state.report, { imageStates: state.imageStates, exportedAt: now() }), `fieldnote-integrity-${now().slice(0, 10)}`),
  "print-audit": () => printHtml(auditReport(state.report, { imageStates: state.imageStates, printedAt: now() })),
  "reload-records": async () => { state.loading = true; render(); await refreshRecords(); render(); },

  "export-workspace": exportWorkspace,
  "persist-storage": async () => {
    const granted = await navigator.storage?.persist?.().catch(() => false);
    toast(granted ? "The browser will not clear this site's data automatically." : "The browser declined. Export copies of anything you need.", granted ? "success" : "error");
    await readEnvironment();
  },
  "clear-records": async () => {
    const accepted = await confirmAction({
      title: "Delete all records?",
      message: `This permanently deletes ${plural(state.records.length + state.malformed.length, "record")} and every stored image from this browser. There is no undo and no backup.`,
      confirmLabel: "Delete everything", phrase: "DELETE", danger: true
    });
    if (!accepted) return;
    try {
      await withWriteLock(clearRecords);
      if (state.detail.imageUrl) URL.revokeObjectURL(state.detail.imageUrl);
      state.detail = { id: null, imageUrl: null, imageStatus: null };
      state.imageStates.clear();
      await refreshRecords();
      render();
      toast("All records and images deleted.");
    } catch (error) {
      toast(`Records could not be deleted: ${error.message}`, "error");
    }
  }
};

// ---------- Events ----------

app.addEventListener("click", event => {
  const target = event.target.closest("[data-action]");
  if (target && !target.disabled) void actions[target.dataset.action]?.({ ...target.dataset });
});

function updateFilter(target) {
  if (target.matches("[data-sort]")) state.sort = target.value;
  else state.filters[target.dataset.filter] = target.value;
  // A filtered link in the address bar would no longer describe what is shown.
  if (location.hash.includes("?")) history.replaceState(null, "", "#test-log");
  $("#log-results").innerHTML = renderLogResults(state);
}

app.addEventListener("input", event => {
  const { target } = event;
  const { draft } = state;
  if (target.matches("[data-filter], [data-sort]")) updateFilter(target);
  else if (target.dataset.field === "operatorId") draft.operatorId = target.value;
  else if (target.dataset.field === "reviewReason") draft.reviewReason = target.value;
  else if (target.dataset.field === "manualLocation") draft.location.value = target.value;
});

app.addEventListener("change", async event => {
  const { target } = event;
  if (target.matches("[data-image-input]")) {
    const { draft } = state;
    const file = target.files?.[0];
    if (!file) return;
    target.value = "";
    await loadImage(draft, file);
    render();
  } else if (target.id === "profile-file") {
    const file = target.files?.[0];
    target.value = "";
    await acceptProfileFile(file);
  } else if (target.name === "final-outcome") {
    state.draft.reviewChoice = target.value;
    state.draft.error = "";
    render();
  } else if (target.matches("[data-profile-select]")) {
    changeProfiles(() => setActiveProfile(target.value), "Profile in use for new tests.");
  } else if (target.matches("[data-picker]")) {
    location.hash = routeHref(target.dataset.picker, target.value || null);
  }
});

app.addEventListener("submit", event => {
  event.preventDefault();
  if (event.target.id !== "threshold-form") return;
  const data = new FormData(event.target);
  // Number("") is 0, so blanks have to be caught before range checks.
  const number = name => (String(data.get(name)).trim() === "" ? NaN : Number(data.get(name)));
  try {
    saveProfileThresholds({
      maxDistance: number("maxDistance"), minSeparation: number("minSeparation"), minimumConfidence: number("minimumConfidence")
    }, localStorage, event.target.dataset.id);
    reloadProfiles();
    render();
    toast("Thresholds saved in this browser.");
  } catch (error) {
    const message = $("#threshold-error");
    message.textContent = error.message;
    message.hidden = false;
  }
});

// Drawing is delegated because every render replaces the canvas element.
let drag = null;
const pointIn = (canvas, event) => {
  const bounds = canvas.getBoundingClientRect();
  const clamp = value => Math.max(0, Math.min(1, value));
  return { x: clamp((event.clientX - bounds.left) / bounds.width), y: clamp((event.clientY - bounds.top) / bounds.height) };
};
const boxBetween = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) });

app.addEventListener("pointerdown", event => {
  const canvas = event.target.closest("[data-canvas]");
  if (!canvas || event.button !== 0 || sessionFor(canvas.dataset.canvas).analyzing) return;
  canvas.setPointerCapture(event.pointerId);
  drag = { canvas, session: sessionFor(canvas.dataset.canvas), start: pointIn(canvas, event) };
});
app.addEventListener("pointermove", event => {
  if (drag) drawSession(drag.canvas, drag.session, boxBetween(drag.start, pointIn(drag.canvas, event)));
});
app.addEventListener("pointerup", event => {
  if (!drag) return;
  const { canvas, session, start } = drag;
  drag = null;
  if (setRegion(session, boxBetween(start, pointIn(canvas, event)))) render();
  else {
    drawSession(canvas, session);
    toast("That box is too small. Drag across more of the colour.", "error");
  }
});
app.addEventListener("pointercancel", () => {
  if (drag) drawSession(drag.canvas, drag.session);
  drag = null;
});
app.addEventListener("keydown", event => {
  const canvas = event.target.closest("[data-canvas]");
  if (!canvas || !event.key.startsWith("Arrow") || sessionFor(canvas.dataset.canvas).analyzing) return;
  event.preventDefault();
  nudgeRegion(sessionFor(canvas.dataset.canvas), event.key, event.shiftKey);
  render();
});

// ---------- Navigation shell ----------

const menuButton = $("#menu-button");
const setMenu = open => {
  document.body.classList.toggle("menu-open", open);
  menuButton.setAttribute("aria-expanded", String(open));
};
function closeMenu() { setMenu(false); }
menuButton.addEventListener("click", () => {
  const open = !document.body.classList.contains("menu-open");
  setMenu(open);
  if (open) $(".sidebar .nav-link")?.focus();
});
$("#menu-close").addEventListener("click", () => { closeMenu(); menuButton.focus(); });
$("#scrim").addEventListener("click", closeMenu);
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && document.body.classList.contains("menu-open")) { closeMenu(); menuButton.focus(); }
});
$(".sidebar").addEventListener("click", event => { if (event.target.closest("a")) closeMenu(); });
$(".skip-link").addEventListener("click", event => {
  // Following the link would replace the page hash and change the route.
  event.preventDefault();
  app.focus();
});
document.querySelectorAll("[data-icon]").forEach(element => { element.innerHTML = icon(element.dataset.icon); });

function onNavigate() {
  const { filters } = parseHash(location.hash);
  if (filters) state.filters = { ...EMPTY_FILTERS, ...filters };
  render();
}
window.addEventListener("hashchange", onNavigate);
window.addEventListener("afterprint", () => { $("#print-root").innerHTML = ""; });
window.addEventListener("beforeunload", event => { if (state.draft.file) event.preventDefault(); });

reloadProfiles();
onNavigate();
await refreshRecords();
render();
