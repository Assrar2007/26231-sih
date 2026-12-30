function includes(value, term) {
  return String(value ?? "").toLocaleLowerCase().includes(term);
}

function sameLocalDate(value, target, mode) {
  if (!value || !target) return true;
  const date = new Date(value);
  const chosen = new Date(`${target}T00:00:00`);
  if (Number.isNaN(date.getTime()) || Number.isNaN(chosen.getTime())) return false;
  if (mode === "from") return date >= chosen;
  const end = new Date(chosen);
  end.setDate(end.getDate() + 1);
  return date < end;
}

export function filterRecords(records, filters = {}, integrityStates = new Map()) {
  const term = String(filters.query ?? "").trim().toLocaleLowerCase();
  return records.filter(record => {
    const state = integrityStates.get(record.id) || "not verifiable";
    if (term && ![record.id, record.operatorId, record.kit?.name, record.kit?.type, record.analysis?.suggestedOutcome, record.review?.finalOutcome]
      .some(value => includes(value, term))) return false;
    if (filters.operator && !includes(record.operatorId, String(filters.operator).toLocaleLowerCase())) return false;
    if (filters.kit && !includes(record.kit?.profileId, String(filters.kit).toLocaleLowerCase())) return false;
    if (filters.result && record.review?.finalOutcome !== filters.result) return false;
    if (filters.reviewStatus === "corrected" && !record.review?.changed) return false;
    if (filters.reviewStatus === "unchanged" && record.review?.changed) return false;
    if (filters.integrity && state !== filters.integrity) return false;
    if (!sameLocalDate(record.capture?.capturedAt, filters.dateFrom, "from")) return false;
    if (!sameLocalDate(record.capture?.capturedAt, filters.dateTo, "to")) return false;
    return true;
  });
}
