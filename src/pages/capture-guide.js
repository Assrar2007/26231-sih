import { checksTable, regionEditor, resultPanel } from "../analysis-view.js";
import { SCENARIOS } from "../practice.js";
import { button, linkButton, pageHeading } from "../ui.js";

const frame = body => `<svg viewBox="0 0 240 150" role="img" aria-hidden="true"><rect width="240" height="150" rx="6" class="g-ground"/>${body}</svg>`;
const card = (x = 24, y = 28) => `<g transform="translate(${x} ${y})"><rect width="78" height="94" rx="3" class="g-card"/><rect x="9" y="10" width="36" height="34" class="g-white"/><rect x="51" y="10" width="18" height="9" class="g-grey1"/><rect x="51" y="22" width="18" height="9" class="g-grey2"/><rect x="51" y="34" width="18" height="10" class="g-grey3"/><rect x="9" y="56" width="13" height="26" class="g-pos"/><rect x="26" y="56" width="13" height="26" class="g-neg"/><rect x="43" y="56" width="13" height="26" class="g-inc"/></g>`;
const kit = (x = 138, y = 28) => `<g transform="translate(${x} ${y})"><rect width="78" height="94" rx="3" class="g-card"/><circle cx="39" cy="47" r="24" class="g-pos"/></g>`;

const STEPS = [
  ["Lay the card and test side by side", "Use a flat, plain surface. Put the reference colour card next to the test area at the same height, not under it or behind it.", frame(card() + kit())],
  ["Fill the frame with both", "Hold the camera directly above. Both items should be fully visible with a small margin. Do not crop the plain light patch.", frame(`${card()}${kit()}<path class="g-line" d="M10 30V10h24M206 10h24v20M230 120v20h-24M34 140H10v-20"/>`)],
  ["Use even light", "Daylight shade works well. Keep your shadow off both items. Light that falls on only one of them makes the comparison meaningless.", frame(`${card()}${kit()}<path class="g-line" d="M120 6v14M96 10l6 12M144 10l-6 12"/>`)],
  ["Remove glare", "Look for white shine on the card or the test. Tilt the camera slightly or move the light until it goes.", frame(`${card()}${kit()}<ellipse cx="176" cy="62" rx="30" ry="9" transform="rotate(-25 176 62)" class="g-glare"/><path class="g-bad" d="M206 12l16 16M222 12l-16 16"/>`)],
  ["Focus, then hold still", "Tap the test area to focus. Wait for the picture to sharpen, then take the photo.", frame(`${card()}${kit()}<rect x="150" y="48" width="54" height="54" class="g-line"/>`)],
  ["Photograph at the kit's reading time", "Colours keep changing. Follow the reading time in your kit's own instructions. Fieldnote does not know it and does not time the reaction.", frame(`${kit(24)}<circle cx="176" cy="75" r="38" class="g-card"/><path class="g-line" d="M176 50v25l17 10"/>`)],
  ["Mark both regions yourself", "Draw one box in the plain light patch and one in the reaction area. Fieldnote does not detect them automatically.", frame(`${card()}${kit()}<rect x="37" y="42" width="28" height="26" class="g-ref"/><rect x="161" y="60" width="32" height="30" class="g-react"/>`)]
];

export function renderCaptureGuide({ practice, profileError }) {
  const scenario = SCENARIOS[practice.scenario];
  return `${pageHeading("Capture guide", "How to take a photo the app can measure consistently.", linkButton("Start new test", "#new-test", "primary"))}
    <ol class="guide-steps">${STEPS.map(([title, text, art]) => `<li class="card">${art}<div><h2>${title}</h2><p>${text}</p></div></li>`).join("")}</ol>
    <p class="hint">Diagrams are illustrations. Their colours are not a kit's result colours.</p>
    <section class="training-zone" aria-labelledby="practice-title">
      <div class="training-banner">Training area. Nothing here is a field test.</div>
      <div class="training-body"><h2 id="practice-title">Practise with a drawn image</h2>
        <p>Pick a situation, mark the two regions and run the same analysis used for real tests. Nothing is saved unless you choose to save it.</p>
        <div class="button-row" role="group" aria-label="Practice situation">${Object.entries(SCENARIOS).map(([key, item]) => `<button type="button" class="button button-secondary" data-action="practice-start" data-scenario="${key}" aria-pressed="${practice.scenario === key}">${item.label}</button>`).join("")}</div>
        ${practice.file ? `<div class="editor-layout">${regionEditor(practice, "practice")}<div class="editor-side">
          ${practice.analysis ? `${resultPanel(practice.analysis)}<div class="tip"><strong>What this shows</strong><p>${scenario?.teaches || ""}</p></div><details><summary>Quality checks</summary>${checksTable(practice.analysis)}</details>
          <div class="button-row">${button("Save as training example", "save-training")}</div><p class="hint">Optional. It is saved with a permanent training label and left out of every count and chart.</p>`
            : `<div class="tip"><strong>Your turn</strong><p>Mark the light square at the top left of the card, then the round coloured area.</p></div>${button("Place the boxes for me", "practice-regions")}`}
          ${button("End practice", "practice-end")}</div></div>` : practice.error ? `<p class="form-error" role="alert">${practice.error}</p>` : ""}
        ${profileError ? '<p class="form-error">Analysis is off until the saved profile settings are reset on the Kit profiles page.</p>' : ""}
      </div></section>`;
}
