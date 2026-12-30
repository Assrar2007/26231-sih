import { recordFault } from "./records.js";

const DATABASE_NAME = "fieldnote-local-records";
const DATABASE_VERSION = 1;

let databasePromise;

function openDatabase() {
  if (!globalThis.indexedDB) return Promise.reject(new Error("IndexedDB is unavailable; local record storage cannot be used."));
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains("records")) database.createObjectStore("records", { keyPath: "id" });
        if (!database.objectStoreNames.contains("images")) database.createObjectStore("images", { keyPath: "id" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error(`Local database could not be opened: ${request.error?.message || "unknown error"}`));
      request.onblocked = () => reject(new Error("Local database upgrade is blocked by another open tab. Close other Fieldnote tabs and retry."));
    });
    databasePromise.catch(() => { databasePromise = undefined; });
  }
  return databasePromise;
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(new Error(`Local database transaction failed: ${transaction.error?.message || "unknown error"}`));
    transaction.onabort = () => reject(new Error(`Local database transaction was aborted: ${transaction.error?.message || "unknown error"}`));
  });
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error(`Local database request failed: ${request.error?.message || "unknown error"}`));
  });
}

export async function listRecords() {
  const database = await openDatabase();
  const transaction = database.transaction("records", "readonly");
  const records = await requestResult(transaction.objectStore("records").getAll());
  await transactionDone(transaction);
  return records.sort((a, b) => Number(a?.sequence) - Number(b?.sequence));
}

/** Separates damaged entries so one bad row is reported instead of hiding the whole log. */
export async function readWorkspace() {
  const records = [];
  const malformed = [];
  for (const [index, entry] of (await listRecords()).entries()) {
    const reason = recordFault(entry);
    if (reason) malformed.push({ key: String(entry?.id ?? `entry ${index + 1}`), reason });
    else records.push(entry);
  }
  return { records, malformed };
}

export async function clearRecords() {
  const database = await openDatabase();
  const transaction = database.transaction(["records", "images"], "readwrite");
  const completion = transactionDone(transaction);
  transaction.objectStore("records").clear();
  transaction.objectStore("images").clear();
  await completion;
}

export async function getRecord(id) {
  const database = await openDatabase();
  const transaction = database.transaction("records", "readonly");
  const record = await requestResult(transaction.objectStore("records").get(id));
  await transactionDone(transaction);
  return record || null;
}

export async function getImageBlob(id) {
  const database = await openDatabase();
  const transaction = database.transaction("images", "readonly");
  const entry = await requestResult(transaction.objectStore("images").get(id));
  await transactionDone(transaction);
  return entry?.blob || null;
}

export async function saveRecordWithImage(record, blob) {
  if (!blob || typeof blob.arrayBuffer !== "function") throw new Error("The original image is missing; record was not saved.");
  const database = await openDatabase();
  const transaction = database.transaction(["records", "images"], "readwrite");
  const completion = transactionDone(transaction);
  transaction.objectStore("records").add(record);
  transaction.objectStore("images").add({ id: record.id, blob });
  await completion;
  return record;
}
