/** Drawn training images. Colours come from the synthetic demo profile, never from a real kit. */
export const SCENARIOS = Object.freeze({
  even: { label: "Even light", teaches: "Both regions are clear, so a suggestion can be made." },
  dark: { label: "Too dark", teaches: "The light and reference checks fail. The fix is more light, not a different box." },
  glare: { label: "Strong glare", teaches: "A reflection covers part of the frame. The fix is tilting the camera or moving the light." },
  blur: { label: "Out of focus", teaches: "Edges are soft. The fix is holding steady and tapping to focus." },
  between: { label: "Unclear colour", teaches: "The photo is good but the colour is not close enough to either profile colour. Inconclusive is the right answer." }
});

export const EXAMPLE_REGIONS = Object.freeze({
  reference: { x: .135, y: .25, width: .13, height: .19 },
  reaction: { x: .64, y: .4, width: .16, height: .2 }
});

export async function createPracticeImage(scenario) {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 640;
  const context = canvas.getContext("2d");
  const light = scenario === "dark" ? .1 : 1;
  // A warm cast gives the calibration step something visible to correct.
  const tint = rgb => `rgb(${rgb.map((value, index) => Math.round(value * light * [.96, .91, .82][index])).join(",")})`;
  const box = (rgb, x, y, width, height) => { context.fillStyle = tint(rgb); context.fillRect(x, y, width, height); };
  const text = (value, x, y, size) => { context.fillStyle = tint([35, 50, 52]); context.font = `bold ${size}px sans-serif`; context.fillText(value, x, y); };

  if (scenario === "blur") context.filter = "blur(7px)";
  box([124, 136, 138], 0, 0, 960, 640);
  box([205, 209, 206], 90, 90, 330, 440);
  text("REFERENCE CARD", 118, 134, 24);
  box([235, 235, 235], 118, 150, 146, 142);
  [[180, 180, 180], [120, 120, 120], [60, 60, 60]].forEach((rgb, index) => box(rgb, 282, 150 + index * 50, 110, 42));
  [[188, 76, 66], [70, 164, 106], [90, 110, 180], [210, 180, 80]].forEach((rgb, index) => box(rgb, 118 + index * 70, 330, 58, 80));
  text("SYNTHETIC COLOURS", 118, 460, 20);
  box([222, 224, 220], 520, 140, 350, 340);
  text("TEST AREA", 548, 184, 24);
  context.fillStyle = tint(scenario === "between" ? [129, 120, 86] : [188, 76, 66]);
  context.beginPath();
  context.arc(695, 320, 112, 0, Math.PI * 2);
  context.fill();
  if (scenario === "glare") {
    context.fillStyle = "#fff";
    context.beginPath();
    context.ellipse(480, 300, 310, 130, -.4, 0, Math.PI * 2);
    context.fill();
  }
  context.fillStyle = "#ffd21f";
  context.fillRect(0, 584, 960, 56);
  context.fillStyle = "#0c2226";
  context.font = "bold 28px sans-serif";
  context.textAlign = "center";
  context.fillText("TRAINING EXAMPLE · DRAWN IMAGE · NOT A TEST", 480, 622);
  context.filter = "none";
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("This browser could not create the practice image.");
  return new File([blob], `training-${scenario}.png`, { type: "image/png" });
}
