import { Resend } from "resend";

const DEFAULT_TO = "info@wholesalepeptides.com,support@wholesalepeptides.com,uniquesalesinc@gmail.com";
const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 8;
const hits = new Map();

function recipients() {
  const raw = process.env.LEAD_NOTIFY_TO || DEFAULT_TO;
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

function configured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL && recipients().length);
}

function clientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd) return fwd.split(",")[0].trim();
  return req.socket?.remoteAddress || "unknown";
}

function limited(ip) {
  const now = Date.now();
  const prev = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (prev.length >= LIMIT) {
    hits.set(ip, prev);
    return true;
  }
  prev.push(now);
  hits.set(ip, prev);
  return false;
}

function clean(value, max = 4000) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method_not_allowed" });
  const body = req.body || {};
  if (clean(body.botcheck || body.company_website)) {
    return res.status(200).json({ success: true });
  }
  if (limited(clientIp(req))) {
    return res.status(429).json({ error: "rate_limited", message: "Please wait a few minutes and try again." });
  }
  const replyTo = clean(body.replyto || body.business_email || body.reply_to, 200);
  if (replyTo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyTo)) {
    return res.status(400).json({ error: "invalid_email" });
  }
  if (!clean(body.name || body.subject, 300)) {
    return res.status(400).json({ error: "missing_fields" });
  }
  if (!configured()) {
    return res.status(503).json({ error: "not_configured", code: "not_configured" });
  }

  const lines = Object.entries(body)
    .filter(([k, v]) => !["botcheck", "company_website", "access_key"].includes(k) && clean(v))
    .map(([k, v]) => `${k}: ${clean(v)}`);
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: process.env.RESEND_FROM_EMAIL,
    to: recipients(),
    replyTo: replyTo || undefined,
    subject: clean(body.subject, 180) || "Wholesale site request",
    text: lines.join("\n"),
  });
  if (error) {
    console.error("Lead email failed");
    return res.status(502).json({ error: "send_failed", code: "delivery_failed" });
  }
  return res.status(200).json({ success: true });
}
