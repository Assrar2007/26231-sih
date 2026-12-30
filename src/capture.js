import { ANALYSIS_MAX_SIDE, imageFileError, inspectImage } from "./core/image.js";
import { INCONCLUSIVE_REASONS } from "./core/classifier.js";

export function freshSession() {
  return {
    stage: 1, operatorId: "", file: null, preview: null, capturedAt: null, imageDimensions: null,
    regions: { reference: null, reaction: null }, regionMode: "reference",
    analysis: null, analyzing: false, reviewChoice: null, reviewReason: "",
    location: { status: "unavailable", value: "" }, error: "", scenario: null
  };
}

export function clearImage(session) {
  Object.assign(session, {
    file: null, preview: null, capturedAt: null, imageDimensions: null,
    regions: { reference: null, reaction: null }, regionMode: "reference",
    analysis: null, reviewChoice: null, reviewReason: "", stage: 1, error: ""
  });
}

/** Loads an image into the session. Problems are placed in session.error, and any existing image is kept. */
export async function loadImage(session, file) {
  session.error = imageFileError(file) || "";
  if (session.error) return;
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    session.error = "This browser could not open the image. The file may be damaged. Choose another JPEG, PNG or WebP image.";
    return;
  }
  const scale = Math.min(1, ANALYSIS_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const preview = document.createElement("canvas");
  preview.width = Math.max(1, Math.round(bitmap.width * scale));
  preview.height = Math.max(1, Math.round(bitmap.height * scale));
  preview.getContext("2d").drawImage(bitmap, 0, 0, preview.width, preview.height);
  clearImage(session);
  Object.assign(session, {
    file, preview, capturedAt: new Date().toISOString(),
    imageDimensions: { width: bitmap.width, height: bitmap.height }
  });
  bitmap.close();
}

export function drawSession(canvas, session, pending = null) {
  if (!canvas || !session.preview) return;
  const { width, height } = session.preview;
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  const context = canvas.getContext("2d");
  context.drawImage(session.preview, 0, 0);
  const regions = { ...session.regions, ...(pending ? { [session.regionMode]: pending } : {}) };
  for (const [name, region] of Object.entries(regions)) {
    if (!region) continue;
    const box = [region.x * width, region.y * height, region.width * width, region.height * height];
    const line = Math.max(3, width / 300);
    context.lineWidth = line * 2;
    context.strokeStyle = "#0c2226";
    context.strokeRect(...box);
    context.lineWidth = line;
    context.strokeStyle = name === "reference" ? "#ffd21f" : "#5fe3ff";
    context.strokeRect(...box);
    context.font = `bold ${Math.max(14, width / 45)}px sans-serif`;
    const label = name === "reference" ? "1 Reference" : "2 Reaction";
    const size = Math.max(14, width / 45);
    const y = Math.max(size + 6, box[1] - 6);
    context.fillStyle = "#0c2226";
    context.fillRect(box[0], y - size, context.measureText(label).width + 10, size + 6);
    context.fillStyle = context.strokeStyle;
    context.fillText(label, box[0] + 5, y);
  }
}

const MIN_REGION = .012;

export function setRegion(session, region) {
  if (region.width < MIN_REGION || region.height < MIN_REGION) return false;
  const mode = session.regionMode;
  session.regions[mode] = region;
  session.analysis = null;
  session.reviewChoice = null;
  session.error = "";
  const other = mode === "reference" ? "reaction" : "reference";
  if (!session.regions[other]) session.regionMode = other;
  return true;
}

export function nudgeRegion(session, key, resize) {
  const current = session.regions[session.regionMode] || { x: .42, y: .42, width: .16, height: .16 };
  const region = { ...current };
  const step = .02;
  const dx = key === "ArrowRight" ? step : key === "ArrowLeft" ? -step : 0;
  const dy = key === "ArrowDown" ? step : key === "ArrowUp" ? -step : 0;
  if (session.regions[session.regionMode]) {
    if (resize) {
      region.width = Math.min(1 - region.x, Math.max(.02, region.width + dx));
      region.height = Math.min(1 - region.y, Math.max(.02, region.height + dy));
    } else {
      region.x = Math.min(1 - region.width, Math.max(0, region.x + dx));
      region.y = Math.min(1 - region.height, Math.max(0, region.y + dy));
    }
  }
  session.regions[session.regionMode] = region;
  session.analysis = null;
  session.reviewChoice = null;
  session.error = "";
}

export async function analyzeSession(session, profile) {
  const { file, regions } = session;
  try {
    const analysis = await inspectImage({ file, regions, profile, thresholds: profile.thresholds });
    // Ignore the answer if the image or regions changed while it was running.
    if (session.file !== file) return;
    session.analysis = analysis;
  } catch (error) {
    if (session.file !== file) return;
    session.analysis = {
      quality: { supported: true }, issues: [`Image analysis could not finish: ${error.message}`], calibrationStatus: "failed",
      result: {
        classification: "inconclusive", confidence: 0, distance: null, calibratedRgb: null, reasonCode: "image-invalid",
        explanation: `${INCONCLUSIVE_REASONS["image-invalid"]}. No result was inferred.`
      }
    };
  }
  session.reviewChoice = session.analysis.result.classification;
  session.reviewReason = "";
}
