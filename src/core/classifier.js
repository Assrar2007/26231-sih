import { DEMO_PROFILE, validateThresholds } from "./profiles.js";

export const CLASSIFIER_VERSION = "fieldnote-rgb-distance/1.0";

const INCONCLUSIVE = (reasonCode, explanation, details = {}) => ({
  classification: "inconclusive",
  confidence: 0,
  distance: null,
  calibratedRgb: null,
  explanation,
  reasonCode,
  ...details
});

/** Why the safe inconclusive path was taken. Stored with each record. */
export const INCONCLUSIVE_REASONS = Object.freeze({
  "profile-invalid": "Kit profile values missing or invalid",
  "thresholds-invalid": "Kit profile thresholds invalid",
  "region-unmeasured": "Reference or reaction region could not be measured",
  "calibration-failed": "Reference patch unusable for calibration",
  "quality-failed": "Image failed one or more quality checks",
  "image-invalid": "Image could not be analysed",
  "out-of-range": "Colour too far from both profile colours",
  "class-overlap": "Colour too close to both profile colours",
  "below-minimum": "Closeness score below the profile minimum"
});

function rgbDistance(a, b) {
  return Math.sqrt(a.reduce((sum, value, index) => sum + (value - b[index]) ** 2, 0));
}

function validRgb(rgb) {
  return Array.isArray(rgb) && rgb.length === 3 && rgb.every(value =>
    Number.isFinite(value) && value >= 0 && value <= 255
  );
}

/** Per-channel scaling: reaction x (profile reference / measured reference), clamped to 0-255. */
export function calibrationSteps({ referenceRgb, reactionRgb, referenceWhite }) {
  if (![referenceRgb, reactionRgb, referenceWhite].every(validRgb) || referenceRgb.some(value => value <= 0)) return null;
  return ["Red", "Green", "Blue"].map((channel, index) => {
    const factor = referenceWhite[index] / referenceRgb[index];
    const raw = reactionRgb[index] * factor;
    const calibrated = Math.max(0, Math.min(255, raw));
    return {
      channel, factor, calibrated, clamped: calibrated !== raw,
      measuredReference: referenceRgb[index], targetReference: referenceWhite[index], reaction: reactionRgb[index]
    };
  });
}

export function profileDistances(calibratedRgb, expected) {
  if (!validRgb(calibratedRgb) || !validRgb(expected?.positive) || !validRgb(expected?.negative)) return null;
  return {
    positive: rgbDistance(calibratedRgb, expected.positive),
    negative: rgbDistance(calibratedRgb, expected.negative)
  };
}

export function classifyReaction({ referenceRgb, reactionRgb, profile = DEMO_PROFILE, thresholds = profile.thresholds }) {
  if (!profile || !profile.expected || !validRgb(profile.referenceWhite) ||
      !validRgb(profile.expected.positive) || !validRgb(profile.expected.negative)) {
    return INCONCLUSIVE("profile-invalid", "The selected kit profile is missing valid reference ranges; no result was inferred.");
  }
  let limits;
  try {
    limits = validateThresholds(thresholds);
  } catch (error) {
    return INCONCLUSIVE("thresholds-invalid", `Profile thresholds are invalid: ${error.message}`);
  }
  if (!validRgb(referenceRgb) || !validRgb(reactionRgb)) {
    return INCONCLUSIVE("region-unmeasured", "The reference card or reaction region could not be measured reliably.");
  }
  if (referenceRgb.some(channel => channel < 28)) {
    return INCONCLUSIVE("calibration-failed", "Reference patch is too dark to calibrate. Reposition the card in even light and retake.");
  }

  const calibratedRgb = calibrationSteps({ referenceRgb, reactionRgb, referenceWhite: profile.referenceWhite })
    .map(step => step.calibrated);
  const distances = Object.entries(profile.expected)
    .map(([classification, expectedRgb]) => [classification, rgbDistance(calibratedRgb, expectedRgb)])
    .sort((a, b) => a[1] - b[1]);
  const [classification, distance] = distances[0];
  const separation = distances[1][1] - distance;
  const confidence = Math.max(0, Math.min(1, 1 - distance / limits.maxDistance));

  if (distance > limits.maxDistance) {
    return INCONCLUSIVE(
      "out-of-range",
      `Calibrated colour is outside this demo profile's comparison range (distance ${distance.toFixed(1)} RGB units).`,
      { distance: Number(distance.toFixed(2)), calibratedRgb: calibratedRgb.map(Math.round), confidence: Number(confidence.toFixed(3)) }
    );
  }
  if (separation < limits.minSeparation) {
    return INCONCLUSIVE(
      "class-overlap",
      `The colour is too close to both demo references to separate safely (gap ${separation.toFixed(1)} RGB units).`,
      { distance: Number(distance.toFixed(2)), calibratedRgb: calibratedRgb.map(Math.round), confidence: Number(confidence.toFixed(3)) }
    );
  }
  if (confidence < limits.minimumConfidence) {
    return INCONCLUSIVE(
      "below-minimum",
      `Closeness score ${confidence.toFixed(2)} is below the configured minimum ${limits.minimumConfidence.toFixed(2)}.`,
      { distance: Number(distance.toFixed(2)), calibratedRgb: calibratedRgb.map(Math.round), confidence: Number(confidence.toFixed(3)) }
    );
  }
  return {
    classification,
    confidence: Number(confidence.toFixed(3)),
    distance: Number(distance.toFixed(2)),
    calibratedRgb: calibratedRgb.map(Math.round),
    explanation: `Calibrated reaction colour is ${distance.toFixed(1)} RGB units from the profile's ${classification} colour, and ${separation.toFixed(1)} units closer to it than to the other colour. ${profile.id === DEMO_PROFILE.id ? "This synthetic baseline is not validated for field use." : "Fieldnote has not validated this profile for field use."}`,
    reasonCode: null
  };
}

export function classifyImageAnalysis({ imageValid, calibrationValid, referenceRgb, reactionRgb, profile, thresholds }) {
  if (!imageValid) return INCONCLUSIVE("image-invalid", "Image validation failed; no presumptive result was inferred.");
  if (!calibrationValid) return INCONCLUSIVE("calibration-failed", "Reference-card calibration failed; no presumptive result was inferred.");
  return classifyReaction({ referenceRgb, reactionRgb, profile, thresholds });
}

export function qualityFailure(issues, calibrationValid) {
  return INCONCLUSIVE(calibrationValid ? "quality-failed" : "calibration-failed",
    `No result was inferred because the image did not pass its checks. ${issues.join(" ")}`);
}
