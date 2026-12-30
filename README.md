# Fieldnote · Digital Companion for Field Drug Testing

A local-first SIH prototype for documenting **presumptive** colorimetric field-test observations. The workspace starts empty; it does not seed fictitious officer activity or test records.

## Run locally

Requirements: Node.js 20 or later and a modern browser.

```powershell
npm run dev
```

Open <http://localhost:4173>. The prototype uses browser APIs available on localhost, including IndexedDB, Canvas, Web Crypto, and (only after an explicit user action) browser geolocation. No package installation, cloud service, account, API key, or backend is required.

Run the automated checks:

```powershell
npm test
npm run check
```

## Prototype workflow

1. Start a test, enter an operator identifier, choose the included demo profile, and capture or select a JPEG, PNG, or WebP image.
2. Mark a light reference-card patch and the reaction area with manual drag selections. Region detection is deliberately not claimed.
3. Review the quality checks and deterministic colour-distance suggestion. The prototype calibrates RGB channels against the selected reference patch before comparing with synthetic demo values.
4. Review or correct the suggestion. A correction requires a reason. Location is optional; device location is requested only after pressing its button, or the operator can enter a manual description.
5. Confirm saving. Reopen the record from the test log to inspect the image, image SHA-256, record-chain state, metadata, and JSON or printable prototype report.

The result categories are `positive`, `negative`, and `inconclusive`. Invalid or unsupported images, failed calibration, low quality, class overlap, or a result below configured thresholds resolve safely to `inconclusive`. The classifier interface is isolated in `src/core/classifier.js`; it is a deterministic baseline, not an AI model.

## Data handling and integrity

- Records and original images are stored separately in this browser's IndexedDB. Threshold overrides are stored in local storage. Clearing browser site data can remove them; there is no backup or sync.
- Each saved record contains the operator-entered identifier, device capture and creation timestamps, location status, kit/profile and classifier versions, reviewed and suggested outcomes, original-image SHA-256, and a canonical SHA-256 hash linked to the previous record.
- The log verifies the local record chain when loaded; opening a record also hashes its stored image. The chain can reveal some edits, reordering, or missing entries, but local browser storage is not immutable or trusted against a determined device owner. Multi-tab concurrent writes are not coordinated.
- Signature status is **unavailable**. No private signing key is included in frontend code, and this prototype has no trusted signing server, authenticated operator identity, trusted clock, or remote audit log.
- The device timestamp is not independently trusted. On image selection it records when the image was added to this app, not an authenticated camera capture time. EXIF time is not used.
- Images remain local to the browser profile, but this is not a secure evidence vault. Use only approved demo material; do not enter sensitive case data.

## Demo profile and classification assumptions

`Demo color card · synthetic` is the only selectable profile. Its example reference and positive/negative RGB values and default thresholds are invented synthetic values for demonstrating the UI and algorithm. They do not come from an NCB kit, manufacturer insert, published study, or operational validation. Settings permit threshold experimentation only; there is no claim those values improve correctness.

The image pipeline uses manually selected rectangular regions, average RGB values, simple per-channel reference-patch normalization, and Euclidean distance to the profile's two example colours. Heuristic checks flag very low light, strong near-white glare, and possible blur. These checks and confidence-like distance score are not calibrated probabilities; image processing can vary by device, lighting, card, sample, and browser. Unsupported profiles are never inferred.

Every displayed/exported result is **presumptive only**. The app does not identify a substance with laboratory certainty, does not replace confirmatory laboratory testing, and does not provide legal proof.

## Production work required

Before any operational use, the responsible agency would need to define and validate each kit/profile using documented manufacturer criteria or a properly designed kit-specific study; validate capture, calibration, lighting, quality limits, and classifier performance across devices and environments; independently review and approve intended use; implement authenticated operator identity, trusted time and location policy, access control, secure encrypted storage, audited retention/export, backups, and incident response; and use a managed signing key/service and trusted server-side audit trail if signed evidence is required. Legal, privacy, cybersecurity, accessibility, and field usability reviews are also outstanding.
