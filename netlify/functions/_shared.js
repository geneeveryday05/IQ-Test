import { getStore } from "@netlify/blobs";

export function json(statusCode, body) {
  return {
    statusCode,
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify(body)
  };
}

export function getBaseUrl(event) {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL;
  const host = event.headers.host || event.headers.Host;
  const proto = event.headers["x-forwarded-proto"] || "https";
  return `${proto}://${host}`;
}

export function getResultsStore() {
  return getStore("iq-results");
}

export async function getRecord(resultId) {
  const store = getResultsStore();
  return await store.get(resultId, { type: "json" });
}

export async function setRecord(resultId, record) {
  const store = getResultsStore();
  await store.setJSON(resultId, record);
}
