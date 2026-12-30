import { classifyImageAnalysis } from "./classifier.js";
import { DEMO_PROFILE } from "./profiles.js";

export const SUPPORTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

function meanRegion(imageData, region) {
  const { data, width, height } = imageData;
  const left = Math.max(0, Math.floor(region.x * width));
  const top = Math.max(0, Math.floor(region.y * height));
  const right = Math.min(width, Math.ceil((region.x + region.width) * width));
  const bottom = Math.min(height, Math.ceil((region.y + region.height) * height));
  if (right - left < 4 || bottom - top < 4) return null;
  const total = [0, 0, 0];
  let count = 0;
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const index = (y * width + x) * 4;
      total[0] += data[index];
      total[1] += data[index + 1];
      total[2] += data[index + 2];
      count += 1;
    }
  }
  return total.map(value => value / count);
}

function imageQuality(imageData) {
  const { data, width, height } = imageData;
  let brightnessTotal = 0;
  let highlights = 0;
  let sampled = 0;
  const gray = (x, y) => {
    const index = (y * width + x) * 4;
    return .299 * data[index] + .587 * data[index + 1] + .114 * data[index + 2];
  };
  let laplacianTotal = 0;
  let laplacianSquareTotal = 0;
  let laplacianCount = 0;
  const stride = Math.max(1, Math.floor(Math.min(width, height) / 240));
  for (let y = 1; y < height - 1; y += stride) {
    for (let x = 1; x < width - 1; x += stride) {
      const index = (y * width + x) * 4;
      const red = data[index], green = data[index + 1], blue = data[index + 2];
      brightnessTotal += .299 * red + .587 * green + .114 * blue;
      if (red > 248 && green > 248 && blue > 248) highlights += 1;
      sampled += 1;
      const laplacian = gray(x - 1, y) + gray(x + 1, y) + gray(x, y - 1) + gray(x, y + 1) - 4 * gray(x, y);
      laplacianTotal += laplacian;
      laplacianSquareTotal += laplacian * laplacian;
      laplacianCount += 1;
    }
  }
  const laplacianMean = laplacianTotal / Math.max(1, laplacianCount);
  return {
    brightness: brightnessTotal / Math.max(1, sampled),
    glareFraction: highlights / Math.max(1, sampled),
    blurVariance: laplacianSquareTotal / Math.max(1, laplacianCount) - laplacianMean ** 2
  };
}

export async function inspectImage({ file, regions, profile = DEMO_PROFILE, thresholds }) {
  const issues = [];
  if (!file || !SUPPORTED_IMAGE_TYPES.has(file.type)) {
    return {
      quality: { supported: false },
      issues: ["Unsupported image type. Use a JPEG, PNG, or WebP image."],
      result: classifyImageAnalysis({ imageValid: false })
    };
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    return {
      quality: { supported: true },
      issues: [file.size > MAX_IMAGE_BYTES ? "Image exceeds the 20 MB prototype limit." : "Image file is empty."],
      result: classifyImageAnalysis({ imageValid: false })
    };
  }
  if (!regions?.reference || !regions?.reaction) {
    return {
      quality: { supported: true },
      issues: ["Mark both the reference-card patch and reaction region on the image."],
      result: classifyImageAnalysis({ imageValid: false })
    };
  }
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return {
      quality: { supported: true },
      issues: ["The selected image could not be decoded by this browser."],
      result: classifyImageAnalysis({ imageValid: false })
    };
  }
  try {
    if (bitmap.width < 240 || bitmap.height < 240) {
      return {
        quality: { supported: true, width: bitmap.width, height: bitmap.height },
        issues: ["Image is too small for this workflow (minimum 240 × 240 pixels)."],
        result: classifyImageAnalysis({ imageValid: false })
      };
    }
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Canvas pixel access is unavailable.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    const quality = imageQuality(imageData);
    const referenceRgb = meanRegion(imageData, regions.reference);
    const reactionRgb = meanRegion(imageData, regions.reaction);
    if (!referenceRgb) issues.push("Reference patch selection is too small.");
    if (!reactionRgb) issues.push("Reaction region selection is too small.");
    if (quality.brightness < 38) issues.push("Low light detected. Retake with even, brighter illumination.");
    if (quality.glareFraction > .12) issues.push("Strong glare detected. Avoid direct reflections on the reference card or reaction.");
    if (quality.blurVariance < 24) issues.push("Possible blur detected. Hold steady and retake in focus.");
    const calibrationValid = Boolean(referenceRgb && referenceRgb.every(channel => channel >= 28));
    if (!calibrationValid) issues.push("Reference patch is too dark for colour calibration.");
    const valid = issues.length === 0;
    const result = valid
      ? classifyImageAnalysis({ imageValid: true, calibrationValid, referenceRgb, reactionRgb, profile, thresholds })
      : classifyImageAnalysis({ imageValid: false });
    return {
      quality: {
        supported: true,
        width: bitmap.width,
        height: bitmap.height,
        brightness: Number(quality.brightness.toFixed(1)),
        glareFraction: Number(quality.glareFraction.toFixed(3)),
        blurVariance: Number(quality.blurVariance.toFixed(1))
      },
      regions: { referenceRgb: referenceRgb?.map(value => Number(value.toFixed(1)),), reactionRgb: reactionRgb?.map(value => Number(value.toFixed(1))) },
      issues,
      calibrationStatus: calibrationValid ? "calibrated" : "failed",
      result
    };
  } finally {
    bitmap.close();
  }
}
