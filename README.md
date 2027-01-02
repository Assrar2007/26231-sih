# Fieldnote

A browser app for recording presumptive colour field tests for drugs: photo, reading, review and an audit trail, all kept on the device.

Built for Smart India Hackathon, problem statement 26231.

**Live demo:** https://26231-sih.netlify.app

Fieldnote documents what an officer saw on a colorimetric test kit. It does not identify a substance and does not replace confirmatory lab testing.

## Why

Field kits give a colour change that is read by eye, then written down by hand. Lighting, camera and judgement all vary, and a paper note is easy to lose or change later. Fieldnote captures the photo, measures the colour against a reference patch, shows the working, and seals each record so later edits can be spotted.

## What you can do

- **New test:** add an identifier and a photo, mark the reference patch and the reaction area, run the analysis, review the suggestion and save. Changing the suggestion needs a reason.
- **Quality & calibration:** see the measured colours, the calibration maths and each quality check (light, glare, blur). Move the regions and rerun before saving.
- **Test log and record detail:** search, filter and sort records, open one to compare suggested and reviewed outcomes, export JSON or print.
- **Capture guide:** seven illustrated steps, plus drawn practice images such as "Too dark" and "Even light" to see which checks fail.
- **Kit profiles:** inspect, import, export and edit the colour thresholds a test is compared against.
- **Integrity & audit:** recheck the hash chain and stored images, inspect hashes, print a summary.
- **Overview, Field insights, Settings & privacy:** counts, trends and inconclusive reasons; see what is stored, export everything or delete it.

The workspace starts empty. No sample records are pre-filled.

## How it works

- The reaction colour is scaled per channel using the reference patch, then compared with the profile's positive and negative colours by RGB distance (`src/core/classifier.js`). It is a fixed calculation, not an AI model. The "closeness score" restates that distance; it is not a probability.
- The result is `inconclusive`, with the reason saved, when the image is invalid, a quality check or calibration fails, or the colour is too far from (or too close to) both profile colours.
- Each record stores a SHA-256 hash of its contents and of the record before it. A check catches an edited, missing or reordered record, or a changed image. It cannot prove who made a record or when, and it is not a digital signature.
- Records and images live in IndexedDB; profile overrides and settings in localStorage. A content security policy blocks all network connections from the page.

## Tech stack

Plain JavaScript (ES modules) · HTML · CSS · IndexedDB · Web Crypto · a small Node static server. No dependencies.

## Run locally

Needs Node.js 20+ and a modern browser. Nothing to install.

```bash
npm run dev      # serves on http://localhost:4173 (set PORT to change)
npm test         # Node test runner
npm run check    # syntax-checks every JS file
```

Use `localhost` or HTTPS: browsers only allow SHA-256 hashing on secure pages.

## Project layout

```
src/core/     classifier, image checks, profiles, hashing, records, storage, search, routes
src/pages/    one module per page (overview, create-record, record-log, quality, ...)
src/main.js   state, rendering and events
test/         core and feature tests
server.mjs    static file server for local use
```

## Status and limits

This is an SIH prototype.

- The built-in `Demo color card · synthetic` profile uses invented values. No NCB, manufacturer or published criteria are included.
- Light, glare and blur limits are rules of thumb. Calibration reduces colour cast but does not remove differences between cameras.
- Data is not encrypted and has no sync or backup. The workspace export is a readable copy and cannot be imported back.
- Before any real use, an agency would need to validate each kit profile and capture method against lab results, and add authenticated users, trusted time, encryption, backups, signed audit logs, and legal, privacy and field reviews.

## Author

Mohammed Assrarullah ([@Assrar2007](https://github.com/Assrar2007)), B.Tech AI & Data Science, BSA Crescent Institute, Chennai.
