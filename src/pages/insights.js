import { buildInsights, MIN_RATE_RECORDS, OUTCOMES, SMALL_SAMPLE } from "../core/insights.js";
import { capitalize, emptyState, escapeHtml, linkButton, notice, pageHeading, plural } from "../ui.js";

function bars(rows, total) {
  const max = Math.max(1, ...rows.map(row => row.count));
  return `<ul class="bars">${rows.map(row => `<li title="${escapeHtml(row.label)}: ${row.count} of ${total}"><span>${escapeHtml(row.label)}</span><div class="bar-line"><i class="bar ${row.tone ? `fill-${row.tone}` : ""}" style="width:${row.count / max * 88}%"></i><b>${row.count}</b></div></li>`).join("")}</ul>`;
}

function rateCard(title, rate) {
  return `<section class="card rate"><h2>${title}</h2>${rate.enough ? `<strong>${rate.percent}%</strong>` : '<strong class="not-enough">Not enough data</strong>'}<p>${rate.count} of ${plural(rate.total, "field test")}</p>${rate.enough ? "" : `<p class="hint">A percentage appears from ${MIN_RATE_RECORDS} tests.</p>`}</section>`;
}

function trendChart({ unit, buckets, undated, distinctDays }) {
  const note = undated ? `<p class="hint">${plural(undated, "test")} left out because the capture time is unreadable or outside the charted range.</p>` : "";
  if (distinctDays < 2) return `<p class="muted">Not enough data. A trend needs tests from at least two different days.</p>${note}`;
  const max = Math.max(...buckets.map(bucket => bucket.total));
  const top = max % 2 ? max + 1 : max;
  const name = key => new Intl.DateTimeFormat(undefined, unit === "month" ? { month: "short", year: "numeric" } : { day: "numeric", month: "short" }).format(new Date(`${key}T00:00:00`));
  const every = Math.max(1, Math.ceil(buckets.length / 7));
  const detail = bucket => OUTCOMES.map(outcome => `${bucket[outcome]} ${outcome}`).join(", ");
  return `<ul class="legend">${OUTCOMES.map(outcome => `<li><i class="key fill-${outcome}"></i>${capitalize(outcome)}</li>`).join("")}</ul>
    <div class="trend" role="group" aria-label="Field tests per ${unit} by reviewed outcome"><div class="trend-axis" aria-hidden="true"><span>${top}</span><span>${top / 2}</span><span>0</span></div>
      <div class="trend-plot">${buckets.map((bucket, index) => `<div class="trend-slot" tabindex="0" role="img" aria-label="${escapeHtml(`${unit === "week" ? "Week of " : ""}${name(bucket.key)}: ${bucket.total} total, ${detail(bucket)}`)}"><div class="column" style="height:${bucket.total / top * 100}%">${[...OUTCOMES].reverse().filter(outcome => bucket[outcome]).map(outcome => `<i class="fill-${outcome}" style="flex-grow:${bucket[outcome]}"></i>`).join("")}</div>${index % every === 0 ? `<span class="trend-label" aria-hidden="true">${escapeHtml(name(bucket.key))}</span>` : ""}<span class="tooltip" aria-hidden="true"><b>${escapeHtml(name(bucket.key))}</b>${bucket.total} total<br>${detail(bucket).replaceAll(", ", "<br>")}</span></div>`).join("")}</div></div>
    ${note}<details><summary>Show as table</summary><div class="table-wrap"><table class="data-table numeric"><thead><tr><th scope="col">${capitalize(unit)}</th><th scope="col">Total</th>${OUTCOMES.map(outcome => `<th scope="col">${capitalize(outcome)}</th>`).join("")}</tr></thead><tbody>${buckets.filter(bucket => bucket.total).map(bucket => `<tr><th scope="row">${escapeHtml(name(bucket.key))}</th><td>${bucket.total}</td>${OUTCOMES.map(outcome => `<td>${bucket[outcome]}</td>`).join("")}</tr>`).join("")}</tbody></table></div></details>`;
}

export function renderInsights({ records }) {
  const data = buildInsights(records);
  const heading = pageHeading("Field insights", "Counts from the field tests saved in this browser.");
  const excluded = data.training ? ` ${plural(data.training, "training example")} left out.` : "";
  if (data.sample === "none") return `${heading}<section class="card">${emptyState("Not enough data", `There are no field tests to summarise.${excluded}`, linkButton("Start new test", "#new-test", "primary"))}</section>`;
  const sample = {
    insufficient: ["Too few tests for percentages", `Only counts are shown for ${plural(data.total, "field test")}.`],
    small: ["Small sample", `Based on ${data.total} field tests. A few more tests could change these figures a lot, so treat them as a description of what is saved, not a pattern.`],
    descriptive: ["Descriptive counts", `Based on ${data.total} field tests saved in this browser. Useful for spotting capture problems.`]
  }[data.sample];
  return `${heading}${notice("info", sample[0], `${sample[1]}${excluded} None of this measures detection accuracy, which would need a validated study against laboratory results. The labels switch at ${MIN_RATE_RECORDS} and ${SMALL_SAMPLE} tests for readability only.`)}
    <div class="rate-row">${rateCard("Reviewed as inconclusive", data.inconclusiveRate)}${rateCard("Suggestion changed by operator", data.correctionRate)}</div>
    <section class="card"><h2>Tests over time</h2><p class="muted">By capture date on this device's clock, per ${data.trend.unit}.</p>${trendChart(data.trend)}</section>
    <div class="card-grid">
      <section class="card"><h2>Reviewed outcome</h2>${bars(OUTCOMES.map(outcome => ({ label: capitalize(outcome), count: data.outcomes[outcome], tone: outcome })), data.total)}</section>
      <section class="card"><h2>Kit profile</h2>${bars(data.kits, data.total)}</section>
      <section class="card"><h2>Operator review</h2>${bars([{ label: "Suggestion kept", count: data.review.retained }, { label: "Suggestion changed", count: data.review.corrected }], data.total)}</section>
      <section class="card"><h2>Image quality</h2>${bars([{ label: "Passed all checks", count: data.quality.passed }, { label: "Failed a check", count: data.quality.withIssues }], data.total)}</section>
      <section class="card"><h2>Quality problems found</h2>${data.qualityIssues.length ? `${bars(data.qualityIssues, data.total)}<p class="hint">One test can have several problems.</p>` : '<p class="muted">None recorded.</p>'}</section>
      <section class="card"><h2>Why tests were inconclusive</h2>${data.inconclusiveReasons.length ? bars(data.inconclusiveReasons, data.outcomes.inconclusive) : '<p class="muted">No inconclusive tests.</p>'}</section>
    </div><p class="hint">This page never shows images, record IDs, operator identifiers or locations.</p>`;
}
