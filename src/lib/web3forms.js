// Shared delivery for the public lead forms. The inbox is whichever address
// the Web3Forms access key was verified for (see .env.example). The key is
// public by design — it is safe to ship in client JS — but it must be a
// real key or submissions cannot be delivered.

const ACCESS_KEY = import.meta.env.VITE_WEB3FORMS_ACCESS_KEY;

export const SALES_EMAIL = "sales@wholesaleuspeptides.com";
export const SUPPORT_EMAIL = "support@wholesaleuspeptides.com";
export const SALES_PHONE = "602-321-8381";
export const SALES_PHONE_TEL = "+16023218381";

export function web3formsConfigured() {
  return typeof ACCESS_KEY === "string"
    && ACCESS_KEY.trim().length > 0
    && !ACCESS_KEY.startsWith("PLACEHOLDER");
}

export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());

export function formErrorMessage(err) {
  if (err && err.code === "not_configured") {
    return `This form is not connected to an inbox yet. Email ${SALES_EMAIL} or call ${SALES_PHONE}.`;
  }
  return `We couldn't send that. Please try again, or email ${SALES_EMAIL} or call ${SALES_PHONE}.`;
}

function assertConfigured() {
  if (!web3formsConfigured()) {
    const err = new Error("Form delivery is not configured");
    err.code = "not_configured";
    throw err;
  }
}

async function readResult(res) {
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON body */ }
  if (!res.ok || !data || data.success !== true) {
    const err = new Error((data && data.message) || "Submission failed");
    err.code = "delivery_failed";
    throw err;
  }
  return data;
}

async function submitLeadApi(payload) {
  const res = await fetch("/api/leads/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  });
  let data = null;
  try { data = await res.json(); } catch { /* ignore */ }
  if (res.ok && data && data.success === true) return data;
  const err = new Error((data && data.message) || "Lead delivery failed");
  err.code = (data && data.code) || (res.status === 503 ? "not_configured" : "delivery_failed");
  throw err;
}

export async function submitWeb3Form(fields) {
  try {
    return await submitLeadApi({ botcheck: "", ...fields });
  } catch (err) {
    if (!err || err.code !== "not_configured") throw err;
  }
  assertConfigured();
  const res = await fetch("https://api.web3forms.com/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ access_key: ACCESS_KEY, botcheck: "", ...fields }),
  });
  return readResult(res);
}

export async function submitWeb3FormData(formData) {
  const payload = { botcheck: formData.get("botcheck") || "" };
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") payload[key] = value;
    else if (value && value.name) payload[key] = `Attachment listed: ${value.name} (${value.size} bytes)`;
  }
  try {
    return await submitLeadApi(payload);
  } catch (err) {
    if (!err || err.code !== "not_configured") throw err;
  }
  assertConfigured();
  formData.set("access_key", ACCESS_KEY);
  if (!formData.has("botcheck")) formData.set("botcheck", "");
  const res = await fetch("https://api.web3forms.com/submit", {
    method: "POST",
    headers: { Accept: "application/json" },
    body: formData,
  });
  return readResult(res);
}
