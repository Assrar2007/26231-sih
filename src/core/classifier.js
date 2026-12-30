import { DEMO_PROFILE, validateThresholds } from "./profiles.js";

export const CLASSIFIER_VERSION = "fieldnote-rgb-distance/1.0";

const INCONCLUSIVE = (explanation, details = {}) => ({
  classification: "inconclusive",
  confidence: 0,
  distance: null,
  calibratedRgb: null,
  explanation,
  ...details
});

function rgbDistance(a, b) {
  return Math.sqrt(a.reduce((sum, value, index) => sum + (value - b[index]) ** 2, 0));
}

function validRgb(rgb) {
  return Array.isArray(rgb) && rgb.length === 3 && rgb.every(value =>
    Number.isFinite(value) && value >= 0 && value <= 255
  );
}

export function classifyReaction({ referenceRgb, reactionRgb, profile = DEMO_PROFILE, thresholds = profile.thresholds }) {
  if (!profile || !profile.expected || !validRgb(profile.referenceWhite) ||
      !validRgb(profile.expected.positive) || !validRgb(profile.expected.negative)) {
    return INCONCLUSIVE("The selected kit profile is missing valid reference ranges; no result was inferred.");
  }
  let limits;
  try {
    limits = validateThresholds(thresholds);
  } catch (error) {
    return INCONCLUSIVE(`Profile thresholds are invalid: ${error.message}`);
  }
  if (!validRgb(referenceRgb) || !validRgb(reactionRgb)) {
    return INCONCLUSIVE("The reference card or reaction region could not be measured reliably.");
  }
  if (referenceRgb.some(channel => channel < 28)) {
    return INCONCLUSIVE("Reference patch is too dark to calibrate. Reposition the card in even light and retake.");
  }

  const calibratedRgb = reactionRgb.map((channel, index) =>
    Math.max(0, Math.min(255, channel * profile.referenceWhite[index] / referenceRgb[index]))
  );
  const distances = Object.entries(profile.expected)
    .map(([classification, expectedRgb]) => [classification, rgbDistance(calibratedRgb, expectedRgb)])
    .sort((a, b) => a[1] - b[1]);
  const [classification, distance] = distances[0];
  const separation = distances[1][1] - distance;
  const confidence = Math.max(0, Math.min(1, 1 - distance / limits.maxDistance));

  if (distance > limits.maxDistance) {
    return INCONCLUSIVE(
      `Calibrated colour is outside this demo profile's comparison range (distance ${distance.toFixed(1)} RGB units).`,
      { distance: Number(distance.toFixed(2)), calibratedRgb: calibratedRgb.map(Math.round), confidence: Number(confidence.toFixed(3)) }
    );
  }
  if (separation < limits.minSeparation) {
    return INCONCLUSIVE(
      `The colour is too close to both demo references to separate safely (gap ${separation.toFixed(1)} RGB units).`,
      { distance: Number(distance.toFixed(2)), calibratedRgb: calibratedRgb.map(Math.round), confidence: Number(confidence.toFixed(3)) }
    );
  }
  if (confidence < limits.minimumConfidence) {
    return INCONCLUSIVE(
      `Confidence ${confidence.toFixed(2)} is below the configured minimum ${limits.minimumConfidence.toFixed(2)}.`,
      { distance: Number(distance.toFixed(2)), calibratedRgb: calibratedRgb.map(Math.round), confidence: Number(confidence.toFixed(3)) }
    );
  }
  return {
    classification,
    confidence: Number(confidence.toFixed(3)),
    distance: Number(distance.toFixed(2)),
    calibratedRgb: calibratedRgb.map(Math.round),
    explanation: `Calibrated reaction colour is ${distance.toFixed(1)} RGB units from the demo ${classification} reference and ${separation.toFixed(1)} units from the next closest reference. This synthetic baseline is not validated for field use.`
  };
}

export function classifyImageAnalysis({ imageValid, calibrationValid, referenceRgb, reactionRgb, profile, thresholds }) {
  if (!imageValid) return INCONCLUSIVE("Image validation failed; no presumptive result was inferred.");
  if (!calibrationValid) return INCONCLUSIVE("Reference-card calibration failed; no presumptive result was inferred.");
  return classifyReaction({ referenceRgb, reactionRgb, profile, thresholds });
}
