# Fieldnote · Digital Companion for Field Drug Testing

A local-first prototype for SIH problem statement 26231. It documents **presumptive** colorimetric field-test observations. It does not identify a substance, and it does not replace confirmatory laboratory testing.

The workspace starts empty. No officer activity or test records are pre-filled.

## Run locally

You need Node.js 20 or later and a modern browser. There is nothing to install and no account, API key or backend.

```powershell
npm run dev
```

Open <http://localhost:4173>. Use `localhost` or HTTPS, because browsers only offer SHA-256 hashing on secure pages.

```powershell
npm test
npm run check
```

`npm test` runs the Node test runner. `npm run check` syntax-checks every JavaScript file.

## Pages

| Page | Address | What you can do |
| --- | --- | --- |
| Overview | `#overview` | See counts by outcome, records needing review, chain status, recent tests and workspace limits |
| New test | `#new-test` | Add details and an image, mark regions, analyse, review and save |
| Test log | `#test-log` | Search, filter and sort. Filters can be linked, for example `#test-log?result=positive` |
| Record detail | `#record/<id>` | Compare suggested and reviewed outcomes, view the image, export JSON or print. `#record` lets you pick a record |
| Capture guide | `#capture-guide` | Read seven illustrated steps and practise with drawn images |
| Kit profiles | `#profiles` | Inspect, select, import, export and remove profiles, and edit thresholds |
| Quality & calibration | `#quality`, `#quality/<id>` | See measured colours, the calibration sum and each quality check. Change regions and rerun before saving |
| Integrity & audit | `#integrity`, `#integrity/<id>` | Recheck the chain and stored images, inspect hashes, export metadata, print a summary |
| Field insights | `#insights` | See counts, rates with their denominators, a trend, quality problems and inconclusive reasons |
| Settings & privacy | `#settings` | See what is stored and the location permission, export everything, delete data |

Unknown addresses go to Overview. On phones, a bottom bar holds the main pages and **Menu** opens the rest.

## Demo walkthrough

1. Open **Capture guide** and choose **Too dark**. Place the boxes, run the analysis and see which checks fail. Try **Even light** next. Nothing is saved unless you press **Save as training example**.
2. Open **New test**. Enter an identifier and choose a JPEG, PNG or WebP image of approved demo material.
3. Mark a plain, light patch on the reference card, then the reaction area. Drag, or focus the image and use the arrow keys (Shift + arrows to resize).
4. Run the analysis. Open **Quality & calibration** to see the calculation. You can change regions there; the unsaved test is kept while you move between pages.
5. Review the suggestion. Changing it requires a reason. Location is optional and only requested when you press the button.
6. Save. The record opens, and Overview, Field insights and Integrity & audit update from it.

## How a result is suggested

The reaction colour is scaled per channel using the reference patch, then compared with the profile's two colours by RGB distance. This is a fixed calculation, not an AI model. The **closeness score** restates that distance. It is not a probability or an accuracy figure.

The suggestion is `inconclusive` when the image is invalid, a quality check fails, calibration fails, the colour is too far from both profile colours or too close to both, or the score is under the minimum. The specific reason is shown and saved.

Limits for light, glare and blur are rules of thumb chosen for this prototype. Calibration reduces some colour cast. It does not remove differences between cameras or uneven lighting.

## Kit profiles

The built-in `Demo color card · synthetic` uses invented values. No NCB, manufacturer or published criteria are included.

- Imports are JSON files up to 64 KB with schema `fieldnote.kit-profile`, version 1. Export the demo profile for a template. Every problem found is listed and nothing is partly imported.
- `manufacturer-validated` is refused without an issuer, document reference, document date and reviewer. Even then it is shown as a **claim**, because the app cannot check the document.
- Edited thresholds are labelled **Unverified local override**, and exporting them removes any validation claim.
- Each new record stores the profile values it was made with.

## Records needing review

A record is flagged when it is inconclusive, failed calibration or a quality check, was changed by the operator, or fails its integrity check. Records are sealed on saving, so a flag cannot be marked as done.

Training examples are saved only on request. They carry a permanent label, join the chain, and are left out of every count and chart.

## Local data

- **IndexedDB** holds records and original images. **localStorage** holds threshold overrides, imported profiles and the selected profile.
- Data stays until you delete it or the browser's site data is cleared. There is no sync, backup or restore. The workspace export is a readable copy that cannot be loaded back in.
- Data and exports are not encrypted. Anyone who can use the browser profile can read them.
- A content security policy blocks page scripts from making network connections.
- An unsaved test is held in memory and lost when the page closes. The browser warns first.
- Damaged entries are reported and left out of lists. They are never silently deleted.
- Saving takes a browser lock where supported, so two tabs do not write the same sequence number.

## What the hash chain can and cannot show

Each record stores a SHA-256 hash of its contents and the hash of the record before it. A check can reveal an edited record, a missing or reordered record, or a changed image. If a check fails, no new records are added.

It cannot show who made a record or when. It cannot reveal that the **newest** records were deleted, or that someone with access to the browser rewrote records and recalculated every hash. It is not immutable, and it is not a digital signature. Signatures are unavailable: there is no signing key, signing service, trusted clock or server-side audit log.

## Code layout

- `src/core/`: classifier, image checks, profiles, hashing, records, integrity, storage, search, insights, routes and exports. No page markup.
- `src/pages/`: one module per page, returning escaped HTML from the data it is given.
- `src/capture.js`, `src/practice.js`, `src/analysis-view.js`: region marking, drawn practice images and shared result views.
- `src/report.js`: printable reports. `src/main.js`: state, rendering and events.

`test/core.test.js` covers the original classifier, hashing, search and storage behaviour. `test/features.test.js` covers routes, aggregates, trends, filters, profile import, integrity reports, image checks, empty states, private fields staying out of aggregate pages, and HTML injection.

## Before any operational use

The responsible agency would need to validate each kit profile, capture method, quality limit and result against laboratory findings; add authenticated operators, trusted time, access control, encryption, backups and audited retention; use a managed signing service and a server-side audit trail if signed evidence is needed; and complete legal, privacy, security, accessibility and field usability reviews.
