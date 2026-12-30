import { inspectImage, MAX_IMAGE_BYTES, SUPPORTED_IMAGE_TYPES } from "./core/image.js";
import { DEMO_PROFILE, DEFAULT_THRESHOLDS, loadProfile, saveProfileThresholds } from "./core/profiles.js";
import { createRecordDraft, hashImage, sealRecord, verifyRecordChain } from "./core/records.js";
import { filterRecords } from "./core/search.js";
import { getImageBlob, listRecords, saveRecordWithImage } from "./core/store.js";
import {
  escapeHtml, formatDate, renderError, renderOverview, renderProfiles, renderRecordDetail,
  renderTestLog, renderWorkflow
} from "./ui.js";

const app = document.querySelector("#app");
const pageTitle = document.querySelector("#page-title");
const state = {
  records: [],
  integrityStates: new Map(),
  profileLoadError: null,
  profile: { ...DEMO_PROFILE, thresholds: { ...DEFAULT_THRESHOLDS } },
  route: "overview",
  loading: true,
  bootstrapError: null,
  workflow: freshWorkflow(),
  filters: { query: "", operator: "", kit: "", result: "", dateFrom: "", dateTo: "", reviewStatus: "", integrity: "" },
  detail: { id: null, imageUrl: null, imageStatus: null },
  drawing: null
};

function freshWorkflow() {
  return {
    stage: 1, operatorId: "", profileId: DEMO_PROFILE.id, file: null, objectUrl: null,
    capturedAt: null, imageDimensions: null, regions: { reference: null, reaction: null },
    regionMode: "reference", analysis: null, reviewChoice: null, reviewReason: "",
    location: { status: "unavailable", value: "" }, error: "", analyzing: false
  };
}

function toast(message, type = "success") {
  const region = document.querySelector("#toast-region");
  const element = document.createElement("div");
  element.className = `toast ${type === "error" ? "error" : ""}`;
  element.textContent = message;
  region.append(element);
  window.setTimeout(() => element.remove(), 4200);
}

function currentRoute() {
  const fragment = decodeURIComponent(location.hash.slice(1) || "overview");
  if (fragment.startsWith("record/")) return { name: "record", id: fragment.slice("record/".length) };
  return { name: ["overview", "new-test", "test-log", "profiles"].includes(fragment) ? fragment : "overview", id: null };
}

function setRouteTitle(route) {
  const titles = { overview: "Overview", "new-test": "New test", "test-log": "Test log", profiles: "Kit profiles", record: "Record detail" };
  pageTitle.textContent = titles[route.name] || "Overview";
  document.querySelectorAll("[data-route]").forEach(link => {
    link.classList.toggle("active", link.dataset.route === route.name);
    if (link.dataset.route === route.name) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

function render() {
  const route = currentRoute();
  const previous = state.route;
  state.route = route.name;
  if (route.name === "new-test" && previous !== "new-test") {
    resetWorkflow();
  }
  setRouteTitle(route);
  if (state.bootstrapError) {
    app.innerHTML = renderError("Local workspace needs attention", state.bootstrapError, "Reload records");
    if (state.profileLoadError) {
      app.insertAdjacentHTML("beforeend", '<button class="button button-secondary button-small" style="display:block;margin:0 auto 25px" data-action="reset-profile" type="button">Reset saved demo profile</button>');
    }
    return;
  }
  if (state.loading) {
    app.innerHTML = '<div class="loading-state" role="status">Loading local records and checking the integrity chain…</div>';
    return;
  }
  if (route.name === "overview") {
    app.innerHTML = renderOverview(state.records, state.integrityStates);
  } else if (route.name === "new-test") {
    app.innerHTML = renderWorkflow(state.workflow);
    if (state.workflow.stage === 2 && state.workflow.file) drawPreview();
  } else if (route.name === "test-log") {
    const matches = filterRecords(state.records, state.filters, state.integrityStates);
    app.innerHTML = renderTestLog(state.records, state.integrityStates, state.filters, matches);
  } else if (route.name === "profiles") {
    app.innerHTML = renderProfiles(state.profile);
  } else {
    const record = state.records.find(item => item.id === route.id) || null;
    if (state.detail.id !== route.id) {
      clearDetailImage();
      state.detail = { id: route.id, imageUrl: null, imageStatus: null };
    }
    app.innerHTML = renderRecordDetail(record, state.integrityStates.get(route.id) || "not verifiable", state.detail);
    if (record && state.detail.imageStatus === null) loadDetailImage(record, route.id);
  }
}

function clearDetailImage() {
  if (state.detail.imageUrl) URL.revokeObjectURL(state.detail.imageUrl);
}

async function refreshRecords() {
  try {
    const records = await listRecords();
    state.records = records;
    state.integrityStates = await verifyRecordChain(records);
    state.loading = false;
    state.bootstrapError = state.profileLoadError
      ? `${state.profileLoadError} Use the explicit reset action to restore the synthetic defaults.`
      : null;
    render();
  } catch (error) {
    state.loading = false;
    state.bootstrapError = error.message || "Local records could not be loaded.";
    render();
  }
}

async function loadDetailImage(record, recordId) {
  let imageUrl = null;
  try {
    const blob = await getImageBlob(recordId);
    if (!blob) throw new Error("Original image is missing from local storage.");
    imageUrl = URL.createObjectURL(blob);
    const imageHash = await hashImage(blob);
    const hashOk = imageHash === record.capture?.image?.sha256;
    if (state.detail.id !== recordId) {
      URL.revokeObjectURL(imageUrl);
      return;
    }
    state.detail.imageStatus = hashOk ? "verified" : "broken";
    state.detail.imageUrl = imageUrl;
    render();
  } catch (error) {
    if (state.detail.id !== recordId) {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      return;
    }
    const hashUnavailable = !globalThis.crypto?.subtle;
    state.detail.imageStatus = hashUnavailable ? "not verifiable" : "broken";
    state.detail.imageUrl = imageUrl;
    render();
    toast(error.message || "Could not verify original image.", "error");
  }
}

function resetWorkflow() {
  const prior = state.workflow;
  if (prior?.objectUrl) URL.revokeObjectURL(prior.objectUrl);
  state.workflow = freshWorkflow();
}

function replaceWorkflowImage() {
  const workflow = state.workflow;
  if (workflow.objectUrl) URL.revokeObjectURL(workflow.objectUrl);
  workflow.file = null;
  workflow.objectUrl = null;
  workflow.capturedAt = null;
  workflow.imageDimensions = null;
  workflow.regions = { reference: null, reaction: null };
  workflow.analysis = null;
  workflow.reviewChoice = null;
  workflow.stage = 1;
  workflow.error = "";
}

function setWorkflowField(name, value) {
  const workflow = state.workflow;
  if (name === "operatorId") workflow.operatorId = value;
  if (name === "reviewReason") workflow.reviewReason = value;
  if (name === "manualLocation") workflow.location = { status: "manual", value };
}

async function acceptImage(file) {
  const workflow = state.workflow;
  workflow.error = "";
  if (!file) return;
  if (!SUPPORTED_IMAGE_TYPES.has(file.type)) {
    workflow.error = "Unsupported image type. Choose a JPEG, PNG or WebP image.";
    render();
    return;
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    workflow.error = file.size > MAX_IMAGE_BYTES ? "Image exceeds the 20 MB prototype limit." : "The selected image is empty.";
    render();
    return;
  }
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    workflow.error = "This browser could not decode the selected image. Choose another supported image.";
    render();
    return;
  }
  const dimensions = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  if (workflow.objectUrl) URL.revokeObjectURL(workflow.objectUrl);
  workflow.file = file;
  workflow.objectUrl = URL.createObjectURL(file);
  workflow.capturedAt = new Date().toISOString();
  workflow.imageDimensions = dimensions;
  workflow.regions = { reference: null, reaction: null };
  workflow.analysis = null;
  workflow.reviewChoice = null;
  workflow.stage = 1;
  workflow.error = "";
  render();
}

function pointOnCanvas(event) {
  const canvas = event.currentTarget;
  const bounds = canvas.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
    y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height))
  };
}

async function drawPreview() {
  const canvas = document.querySelector("#capture-canvas");
  const file = state.workflow.file;
  if (!canvas || !file) return;
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    if (!canvas.isConnected || state.workflow.file !== file) return;
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const [name, region] of Object.entries(state.workflow.regions)) {
      if (!region) continue;
      context.lineWidth = Math.max(2, canvas.width / 450);
      context.strokeStyle = name === "reference" ? "#e7f392" : "#69e2ba";
      context.fillStyle = name === "reference" ? "#e7f39227" : "#69e2ba27";
      const x = region.x * canvas.width, y = region.y * canvas.height;
      const width = region.width * canvas.width, height = region.height * canvas.height;
      context.fillRect(x, y, width, height);
      context.strokeRect(x, y, width, height);
      context.fillStyle = context.strokeStyle;
      context.font = `bold ${Math.max(12, canvas.width / 55)}px sans-serif`;
      context.fillText(name === "reference" ? "REFERENCE" : "REACTION", x + 4, Math.max(15, y - 5));
    }
  } catch (error) {
    state.workflow.error = `Image preview could not be drawn: ${error.message}`;
    toast(state.workflow.error, "error");
  } finally {
    bitmap?.close();
  }
}

function selectRegion(event) {
  const workflow = state.workflow;
  const start = state.drawing?.start;
  if (!start) return;
  const end = pointOnCanvas(event);
  state.drawing = null;
  const region = {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(start.x - end.x),
    height: Math.abs(start.y - end.y)
  };
  if (region.width < .012 || region.height < .012) {
    toast("Drag a larger box around the selected colour region.", "error");
    return;
  }
  workflow.regions[workflow.regionMode] = region;
  workflow.analysis = null;
  workflow.error = "";
  render();
}

async function analyzeImage() {
  const workflow = state.workflow;
  if (!workflow.file || !workflow.regions.reference || !workflow.regions.reaction) {
    workflow.error = "Choose an image and mark both the reference patch and reaction region.";
    render();
    return;
  }
  workflow.analyzing = true;
  workflow.error = "";
  render();
  try {
    workflow.analysis = await inspectImage({
      file: workflow.file,
      regions: workflow.regions,
      profile: state.profile,
      thresholds: state.profile.thresholds
    });
    workflow.reviewChoice = workflow.analysis.result.classification;
  } catch (error) {
    workflow.analysis = {
      quality: { supported: true },
      issues: [`Image analysis could not complete: ${error.message}`],
      calibrationStatus: "failed",
      result: { classification: "inconclusive", confidence: 0, distance: null, calibratedRgb: null, explanation: "Image analysis failed safely; no presumptive result was inferred." }
    };
  } finally {
    workflow.analyzing = false;
    render();
  }
}

function generateRecordId() {
  if (typeof crypto.randomUUID === "function") return `FT-${crypto.randomUUID().toUpperCase()}`;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return `FT-${Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function askConfirmation(title, message, buttonLabel = "Confirm") {
  const dialog = document.querySelector("#confirm-dialog");
  document.querySelector("#confirm-title").textContent = title;
  document.querySelector("#confirm-message").textContent = message;
  document.querySelector("#confirm-submit").textContent = buttonLabel;
  if (typeof dialog.showModal !== "function") {
    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }
  return new Promise(resolve => {
    const close = () => {
      dialog.removeEventListener("close", close);
      resolve(dialog.returnValue === "confirm");
    };
    dialog.addEventListener("close", close);
    dialog.showModal();
  });
}

async function saveCurrentRecord() {
  const workflow = state.workflow;
  if (!workflow.operatorId.trim()) {
    workflow.error = "Enter an operator identifier before saving.";
    render();
    return;
  }
  if (!workflow.file || !workflow.analysis || !workflow.capturedAt) {
    workflow.error = "Complete image selection and analysis before saving.";
    render();
    return;
  }
  if (!["positive", "negative", "inconclusive"].includes(workflow.reviewChoice)) {
    workflow.error = "Select a reviewed outcome.";
    render();
    return;
  }
  const changed = workflow.reviewChoice !== workflow.analysis.result.classification;
  if (changed && !workflow.reviewReason.trim()) {
    workflow.error = "Enter a reason for changing the machine suggestion.";
    render();
    return;
  }
  if (workflow.location.status === "manual" && !workflow.location.value.trim()) {
    workflow.error = "Enter a manual location or mark location unavailable.";
    render();
    return;
  }
  const accepted = await askConfirmation(
    "Save this prototype field record?",
    `This saves a presumptive result of “${workflow.reviewChoice}” for operator ${workflow.operatorId.trim()} to this browser. It is not a confirmed identification or signed evidence.`,
    "Save record"
  );
  if (!accepted) return;
  try {
    if ([...state.integrityStates.values()].includes("broken")) {
      throw new Error("The existing local hash chain failed verification. No new record was added.");
    }
    const records = await listRecords();
    const previous = records.at(-1);
    if (previous && state.integrityStates.get(previous.id) !== "verified") {
      throw new Error("The previous record does not verify. No new record was added.");
    }
    const id = generateRecordId();
    const createdAt = new Date().toISOString();
    const imageHash = await hashImage(workflow.file);
    const location = {
      status: workflow.location.status,
      value: workflow.location.value.trim() || null
    };
    const draft = createRecordDraft({
      id,
      sequence: records.length + 1,
      previousHash: previous?.integrity?.recordHash || null,
      operatorId: workflow.operatorId.trim(),
      profile: state.profile,
      capturedAt: workflow.capturedAt,
      location,
      file: workflow.file,
      analysis: workflow.analysis,
      review: { finalOutcome: workflow.reviewChoice, reason: workflow.reviewReason.trim() },
      imageHash,
      createdAt
    });
    const record = await sealRecord(draft);
    await saveRecordWithImage(record, workflow.file);
    if (workflow.objectUrl) URL.revokeObjectURL(workflow.objectUrl);
    workflow.objectUrl = null;
    await refreshRecords();
    window.location.hash = `record/${encodeURIComponent(id)}`;
    toast("Prototype field record saved on this device.");
  } catch (error) {
    workflow.error = error.message || "The record could not be saved.";
    render();
    toast(workflow.error, "error");
  }
}

function exportRecord(id) {
  const record = state.records.find(item => item.id === id);
  if (!record) {
    toast("Selected record could not be found.", "error");
    return;
  }
  const payload = {
    documentType: "Prototype field record · presumptive only",
    exportedAt: new Date().toISOString(),
    disclaimer: "Not laboratory identification, not a digital signature, and not legally admissible proof.",
    record,
    chainVerification: state.integrityStates.get(id) || "not verifiable",
    imageVerification: state.detail.imageStatus || "not checked"
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${id}-prototype-field-record.json`;
  link.click();
  URL.revokeObjectURL(url);
  toast("Record JSON exported.");
}

function updateFilters(input) {
  state.filters[input.dataset.filter] = input.value;
  const position = input.selectionStart;
  render();
  if (input.dataset.filter === "query" || input.dataset.filter === "operator") {
    const replacement = document.querySelector(`[data-filter="${input.dataset.filter}"]`);
    replacement?.focus();
    if (position !== null) replacement?.setSelectionRange(position, position);
  }
}

function requestLocation() {
  const workflow = state.workflow;
  if (!navigator.geolocation) {
    workflow.location = { status: "unavailable", value: "" };
    toast("Device location is not supported by this browser. You can enter a manual location.", "error");
    render();
    return;
  }
  workflow.location = { status: "pending", value: "" };
  render();
  navigator.geolocation.getCurrentPosition(
    position => {
      workflow.location = {
        status: "consented",
        value: `${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)} (±${Math.round(position.coords.accuracy)} m)`
      };
      render();
    },
    error => {
      workflow.location = { status: error.code === error.PERMISSION_DENIED ? "denied" : "unavailable", value: "" };
      render();
      toast(error.code === error.PERMISSION_DENIED ? "Location permission denied; coordinates were not recorded." : `Location unavailable: ${error.message}`, "error");
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
  );
}

function bindCanvasEvents() {
  const canvas = document.querySelector("#capture-canvas");
  if (!canvas) return;
  canvas.addEventListener("pointerdown", event => {
    canvas.setPointerCapture(event.pointerId);
    state.drawing = { start: pointOnCanvas(event) };
  });
  canvas.addEventListener("pointerup", selectRegion);
  canvas.addEventListener("pointercancel", () => { state.drawing = null; });
}

app.addEventListener("click", async event => {
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const action = target.dataset.action;
  const workflow = state.workflow;
  if (action === "camera") document.querySelector("#image-file")?.click();
  else if (action === "browse") document.querySelector("#image-file-browse")?.click();
  else if (action === "retake") {
    replaceWorkflowImage();
    render();
  } else if (action === "next-details") {
    if (!workflow.operatorId.trim()) {
      workflow.error = "Enter an operator identifier before continuing.";
      render();
      document.querySelector("#operator-id")?.focus();
    } else if (!workflow.file) {
      workflow.error = "Capture or choose a supported image before continuing.";
      render();
    } else {
      workflow.stage = 2;
      workflow.error = "";
      render();
      bindCanvasEvents();
    }
  } else if (action === "back-details") {
    workflow.stage = 1; workflow.error = ""; render();
  } else if (action === "back-analysis") {
    workflow.stage = 2; workflow.error = ""; render(); bindCanvasEvents();
  } else if (action === "region-mode") {
    workflow.regionMode = target.dataset.mode;
    render(); bindCanvasEvents();
  } else if (action === "analyze" || action === "reanalyze") {
    if (workflow.analyzing) return;
    await analyzeImage();
    bindCanvasEvents();
  } else if (action === "next-review") {
    if (!workflow.analysis) return;
    workflow.stage = 3;
    workflow.error = "";
    workflow.reviewChoice = workflow.reviewChoice || workflow.analysis.result.classification;
    render();
  } else if (action === "save-record") {
    await saveCurrentRecord();
  } else if (action === "request-location") {
    requestLocation();
  } else if (action === "manual-location") {
    workflow.location = { status: "manual", value: "" };
    render();
    document.querySelector("#manual-location")?.focus();
  } else if (action === "clear-location") {
    workflow.location = { status: "unavailable", value: "" }; render();
  } else if (action === "clear-filters") {
    state.filters = { query: "", operator: "", kit: "", result: "", dateFrom: "", dateTo: "", reviewStatus: "", integrity: "" };
    render();
  } else if (action === "export-record") {
    exportRecord(target.dataset.id);
  } else if (action === "print-record") {
    window.print();
  } else if (action === "retry-load") {
    state.loading = true;
    state.bootstrapError = null;
    render();
    await refreshRecords();
  } else if (action === "reset-thresholds") {
    try {
      state.profile = saveProfileThresholds(DEFAULT_THRESHOLDS);
      render();
      toast("Synthetic demo thresholds restored.");
    } catch (error) {
      toast(error.message, "error");
    }
  } else if (action === "reset-profile") {
    try {
      localStorage.removeItem("fieldnote.profile.demo.v1");
      state.profile = { ...DEMO_PROFILE, thresholds: { ...DEFAULT_THRESHOLDS } };
      state.profileLoadError = null;
      state.bootstrapError = null;
      await refreshRecords();
    } catch (error) { toast(error.message, "error"); }
  }
});

app.addEventListener("input", event => {
  const target = event.target;
  if (target.matches("[data-filter]")) {
    updateFilters(target);
  } else if (target.matches("[data-field]")) {
    setWorkflowField(target.dataset.field, target.value);
  }
});

app.addEventListener("change", event => {
  const target = event.target;
  if (target.matches("#image-file, #image-file-browse")) {
    void acceptImage(target.files?.[0]);
    target.value = "";
  } else if (target.matches('input[name="final-outcome"]')) {
    state.workflow.reviewChoice = target.value;
    render();
  } else if (target.matches('select[data-filter]')) {
    updateFilters(target);
  }
});

app.addEventListener("submit", event => {
  if (event.target.id !== "threshold-form") return;
  event.preventDefault();
  const data = new FormData(event.target);
  try {
    state.profile = saveProfileThresholds({
      maxDistance: data.get("maxDistance"),
      minSeparation: data.get("minSeparation"),
      minimumConfidence: data.get("minimumConfidence")
    });
    render();
    toast("Thresholds saved on this device. Demo profile remains synthetic.");
  } catch (error) {
    const message = document.querySelector("#profile-message");
    if (message) message.textContent = error.message;
    else toast(error.message, "error");
  }
});

window.addEventListener("hashchange", () => render());
document.querySelector(".avatar-button").addEventListener("click", () => {
  toast("Demo workspace · records and profile settings stay in this browser only.");
});

// Keep device-local metadata visible if browser storage is unavailable.
try {
  state.profile = loadProfile();
} catch (error) {
  state.profileLoadError = error.message;
  state.bootstrapError = `${error.message} Use the explicit reset action to restore the synthetic defaults.`;
}

render();
void refreshRecords();
