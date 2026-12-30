import { EMPTY_FILTERS } from "./search.js";

export const ROUTES = Object.freeze({
  overview: { title: "Overview" },
  "new-test": { title: "New test" },
  "test-log": { title: "Test log" },
  record: { title: "Record detail", takesId: true },
  profiles: { title: "Kit profiles" },
  "capture-guide": { title: "Capture guide" },
  quality: { title: "Quality & calibration", takesId: true },
  integrity: { title: "Integrity & audit", takesId: true },
  insights: { title: "Field insights" },
  settings: { title: "Settings & privacy" }
});

function decode(text) {
  try { return decodeURIComponent(text); } catch { return null; }
}

/** Unknown or malformed hashes resolve to Overview with `known: false` so the URL can be corrected. */
export function parseHash(hash) {
  const [path, query = ""] = String(hash || "").replace(/^#/, "").split("?");
  const fallback = { name: "overview", id: null, filters: null, known: false };
  if (!path) return { ...fallback, known: true };
  const slash = path.indexOf("/");
  const name = slash === -1 ? path : path.slice(0, slash);
  if (!Object.hasOwn(ROUTES, name)) return fallback;
  let id = null;
  if (slash !== -1) {
    id = decode(path.slice(slash + 1));
    if (!ROUTES[name].takesId || id === null) return fallback;
  }
  let filters = null;
  if (name === "test-log" && query) {
    filters = {};
    for (const [key, value] of new URLSearchParams(query)) {
      if (Object.hasOwn(EMPTY_FILTERS, key)) filters[key] = value.slice(0, 200);
    }
  }
  return { name, id: id || null, filters, known: true };
}

export function routeHref(name, id = null) {
  return `#${name}${id ? `/${encodeURIComponent(id)}` : ""}`;
}

export function logHref(filters) {
  return `#test-log?${new URLSearchParams(filters)}`;
}
