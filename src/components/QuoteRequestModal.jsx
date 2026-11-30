import { useEffect, useState } from "react";
import { trackEvent } from "../lib/analytics";
import { formErrorMessage, isEmail, submitWeb3Form } from "../lib/web3forms";

const NAVY = "#05111F";
const GOLD = "#C9A84C";
const STONE = "#4A5562";
const MIST = "#D4CFC6";
const FONT = 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

const VOLUME_TIERS = [
  "3-9 units",
  "10-25 units",
  "25-50 units",
  "50-100 units",
  "100-250 units",
  "250-500 units",
  "500+ units",
];

const inputStyle = {
  width: "100%",
  padding: "10px 12px",
  border: "1px solid " + MIST,
  background: "#fff",
  fontSize: 16,
  color: NAVY,
  outline: "none",
  boxSizing: "border-box",
  fontFamily: FONT,
};

function Field({ label, children }) {
  return (
    <label style={{ display: "block", marginBottom: 13 }}>
      <span style={{ display: "block", fontSize: 11, letterSpacing: 1.2, color: STONE, textTransform: "uppercase", fontWeight: 700, marginBottom: 4 }}>{label}</span>
      {children}
    </label>
  );
}

const EMPTY_FORM = { name: "", company: "", email: "", phone: "", products: "", volume: "", notes: "" };

export default function QuoteRequestModal({ open, onClose, initialProducts = "" }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setForm({ ...EMPTY_FORM, products: initialProducts || "" });
    setSent(false);
    setError("");
    setSubmitting(false);
  }, [open, initialProducts]);

  if (!open) return null;

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const canSubmit = form.name.trim() && form.company.trim() && isEmail(form.email) && form.products.trim() && form.volume && !submitting;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError("");
    try {
      await submitWeb3Form({
        subject: "New Manufacturing Quote Request",
        from_name: "WholesaleUSPeptides.com — Request a Quote",
        email: "support@wholesaleuspeptides.com",
        replyto: form.email,
        name: form.name,
        company: form.company,
        business_email: form.email,
        phone: form.phone || "Not provided",
        products_of_interest: form.products,
        estimated_monthly_volume: form.volume,
        notes: form.notes || "Not provided",
      });
      setSent(true);
      trackEvent("quote_requested");
    } catch (err) {
      setError(formErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(3,13,24,0.72)", zIndex: 950 }} />
      <div role="dialog" aria-modal="true" aria-labelledby="quote-modal-title" style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: "92%", maxWidth: 460, maxHeight: "88vh", overflowY: "auto", background: "#fff", zIndex: 960, fontFamily: FONT, boxShadow: "0 24px 60px rgba(0,0,0,0.35)" }}>
        <div style={{ background: NAVY, padding: "20px 26px", display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "1px solid " + GOLD }}>
          <div>
            <div style={{ fontSize: 11, letterSpacing: 2, color: GOLD, textTransform: "uppercase", fontWeight: 700, marginBottom: 6 }}>
              {sent ? "Request Received" : "Manufacturing Quote"}
            </div>
            <div id="quote-modal-title" style={{ fontSize: 18, fontWeight: 800, color: "#fff", fontFamily: "Georgia,serif", lineHeight: 1.3 }}>
              {sent ? "Thank You" : "Request a Manufacturing Quote"}
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" style={{ background: "none", border: "none", fontSize: 22, color: "rgba(255,255,255,0.85)", cursor: "pointer", lineHeight: 1 }}>×</button>
        </div>
        <div style={{ padding: "24px 26px 28px" }}>
          {sent ? (
            <p style={{ fontSize: 14, color: STONE, lineHeight: 1.7 }}>Thank you. A manufacturing specialist will follow up with you.</p>
          ) : (
            <form onSubmit={handleSubmit}>
              <p style={{ fontSize: 13, color: STONE, lineHeight: 1.7, marginTop: 0, marginBottom: 16 }}>
                Tell us about the order and a specialist will follow up with pricing and lead times.
              </p>
              <Field label="Full Name">
                <input style={inputStyle} value={form.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" required />
              </Field>
              <Field label="Company Name">
                <input style={inputStyle} value={form.company} onChange={(e) => set("company", e.target.value)} autoComplete="organization" required />
              </Field>
              <Field label="Business Email">
                <input style={inputStyle} type="email" value={form.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" required />
              </Field>
              <Field label="Phone">
                <input style={inputStyle} value={form.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" />
              </Field>
              <Field label="Product(s) of Interest">
                <textarea style={{ ...inputStyle, height: 64, resize: "vertical" }} value={form.products} onChange={(e) => set("products", e.target.value)} required />
              </Field>
              <Field label="Estimated Monthly Volume">
                <select style={{ ...inputStyle, cursor: "pointer" }} value={form.volume} onChange={(e) => set("volume", e.target.value)} required>
                  <option value="">Select volume...</option>
                  {VOLUME_TIERS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </Field>
              <Field label="Additional Notes (Optional)">
                <textarea style={{ ...inputStyle, height: 64, resize: "vertical" }} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
              </Field>
              {error && <p role="alert" style={{ fontSize: 13, color: "#8B2E2E", lineHeight: 1.6 }}>{error}</p>}
              <button type="submit" disabled={!canSubmit} className="btn-polish"
                style={{ width: "100%", marginTop: 4, padding: "13px 0", background: canSubmit ? GOLD : "#D8D2C6", border: "none", color: NAVY, fontSize: 12, fontWeight: 800, letterSpacing: 1.4, textTransform: "uppercase", cursor: canSubmit ? "pointer" : "not-allowed" }}>
                {submitting ? "Submitting..." : "Submit Quote Request"}
              </button>
            </form>
          )}
        </div>
      </div>
    </>
  );
}
