import { useState } from "react";
import { trackEvent } from "../lib/analytics";
import { formErrorMessage, isEmail, submitWeb3Form } from "../lib/web3forms";

const NAVY = "#05111F";
const GOLD = "#C9A84C";
const STONE = "#4A5562";
const MIST = "#D4CFC6";
const FONT = 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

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

export function ContactForm({ idPrefix = "contact" }) {
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const canSubmit = form.name.trim() && isEmail(form.email) && form.message.trim() && !submitting;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError("");
    try {
      await submitWeb3Form({
        subject: "New Contact Form Message",
        from_name: "WholesaleUSPeptides.com — Contact Form",
        email: "support@wholesaleuspeptides.com",
        replyto: form.email,
        name: form.name,
        business_email: form.email,
        message: form.message,
      });
      setSent(true);
      trackEvent("contact_form_submitted");
    } catch (err) {
      setError(formErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (sent) {
    return <p style={{ fontSize: 14, color: STONE, lineHeight: 1.7, margin: 0 }}>Thank you. Our wholesale team will follow up with you.</p>;
  }

  return (
    <form onSubmit={handleSubmit}>
      <p style={{ fontSize: 13, color: STONE, lineHeight: 1.7, marginTop: 0, marginBottom: 16 }}>
        Questions about wholesale orders, white label programs, or batch documentation? Send a message.
      </p>
      <Field label="Full Name">
        <input id={`${idPrefix}-name`} style={inputStyle} value={form.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" required />
      </Field>
      <Field label="Email">
        <input id={`${idPrefix}-email`} style={inputStyle} type="email" value={form.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" required />
      </Field>
      <Field label="Message">
        <textarea id={`${idPrefix}-message`} style={{ ...inputStyle, height: 110, resize: "vertical" }} value={form.message} onChange={(e) => set("message", e.target.value)} required />
      </Field>
      {error && <p role="alert" style={{ fontSize: 13, color: "#8B2E2E", lineHeight: 1.6 }}>{error}</p>}
      <button type="submit" disabled={!canSubmit} className="btn-polish"
        style={{ width: "100%", marginTop: 4, padding: "13px 0", background: canSubmit ? GOLD : "#D8D2C6", border: "none", color: NAVY, fontSize: 12, fontWeight: 800, letterSpacing: 1.4, textTransform: "uppercase", cursor: canSubmit ? "pointer" : "not-allowed" }}>
        {submitting ? "Sending..." : "Send Message"}
      </button>
    </form>
  );
}

export default function ContactModal({ open, onClose }) {
  if (!open) return null;

  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(3,13,24,0.72)", zIndex: 950 }} />
      <div role="dialog" aria-modal="true" aria-labelledby="contact-modal-title" style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: "92%", maxWidth: 440, maxHeight: "88vh", overflowY: "auto", background: "#fff", zIndex: 960, fontFamily: FONT, boxShadow: "0 24px 60px rgba(0,0,0,0.35)" }}>
        <div style={{ background: NAVY, padding: "20px 26px", display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "1px solid " + GOLD }}>
          <div>
            <div style={{ fontSize: 11, letterSpacing: 2, color: GOLD, textTransform: "uppercase", fontWeight: 700, marginBottom: 6 }}>Contact Us</div>
            <div id="contact-modal-title" style={{ fontSize: 18, fontWeight: 800, color: "#fff", fontFamily: "Georgia,serif", lineHeight: 1.3 }}>Get In Touch</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" style={{ background: "none", border: "none", fontSize: 22, color: "rgba(255,255,255,0.85)", cursor: "pointer", lineHeight: 1 }}>×</button>
        </div>
        <div style={{ padding: "24px 26px 28px" }}>
          <ContactForm idPrefix="contact-modal" />
        </div>
      </div>
    </>
  );
}
