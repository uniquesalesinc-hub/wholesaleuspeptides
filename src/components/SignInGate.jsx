import { useState } from "react";
import { SALES_EMAIL, SALES_PHONE, SALES_PHONE_TEL } from "../lib/web3forms";

const NAVY = "#05111F";
const GOLD = "#C9A84C";

export default function SignInGate({ google, apple, checking, busy, error, onGoogle, onApple, onContinue, onOpenLegal }) {
  const [ack, setAck] = useState(false);
  const can = ack && !busy;
  const showGoogle = google && !checking;
  const showApple = apple && !checking;
  const showFallback = !checking && !showGoogle && !showApple;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, background: NAVY, display: "grid", placeItems: "center", padding: 16, overflowY: "auto" }}>
      <div className="signin-modal" style={{ width: "min(920px, 100%)", display: "grid", gridTemplateColumns: "0.9fr 1.1fr", background: "#fff", borderRadius: 18, overflow: "hidden", boxShadow: "0 30px 70px rgba(0,0,0,.45)" }}>
        <aside style={{ background: "#071424", color: "#fff", padding: "36px 28px", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 18 }}>
          <div>
            <div style={{ fontFamily: "Georgia, serif", fontWeight: 800, fontSize: 22 }}>WholesaleUSPeptides</div>
            <div style={{ color: GOLD, letterSpacing: "0.16em", fontSize: 11, fontWeight: 700, marginTop: 8 }}>21+ · RESEARCH USE ONLY</div>
            <h2 style={{ fontFamily: "Georgia, serif", fontSize: 28, lineHeight: 1.15, margin: "14px 0" }}>Wholesale access for businesses.</h2>
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 8, color: "rgba(255,255,255,.86)", fontSize: 14 }}>
              <li>Made in the USA. No imported finished product.</li>
              <li>Third-party COAs on tested batches.</li>
              <li>Wholesale quotes. Minimum 5 units per SKU.</li>
            </ul>
          </div>
          <p style={{ margin: 0, fontSize: 13, color: "rgba(255,255,255,.75)" }}>
            Questions? <a href={`mailto:${SALES_EMAIL}`} style={{ color: GOLD }}>{SALES_EMAIL}</a> · <a href={`tel:${SALES_PHONE_TEL}`} style={{ color: GOLD }}>{SALES_PHONE}</a>
          </p>
        </aside>
        <section style={{ padding: "32px 28px" }}>
          <h1 style={{ fontFamily: "Georgia, serif", fontSize: 28, margin: "0 0 8px" }}>Sign in to the wholesale catalog</h1>
          <p style={{ color: "#4A5562", fontSize: 14, lineHeight: 1.6 }}>
            Research compounds made in the USA, with third-party COAs for tested batches. Sign in with Google or Apple to request bulk pricing.
          </p>
          <label style={{ display: "flex", gap: 10, alignItems: "flex-start", border: "1px solid #D4CFC6", borderRadius: 10, padding: 12, fontSize: 13, lineHeight: 1.45 }}>
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} style={{ marginTop: 3 }} />
            <span>I am <b>21 or older</b> and understand all products are sold for <b>laboratory research use only</b>, not for human or veterinary use.</span>
          </label>
          {checking && (
            <p style={{ background: "#FFFFFF", border: "1px solid #D4CFC6", borderRadius: 10, padding: 12, fontSize: 13, lineHeight: 1.55 }}>
              Checking sign-in options…
            </p>
          )}
          {showFallback && (
            <p role="alert" style={{ background: "#FFFFFF", border: "1px solid #D4CFC6", borderRadius: 10, padding: 12, fontSize: 13, lineHeight: 1.55 }}>
              Google and Apple sign-in is not available right now. Email {SALES_EMAIL} or call {SALES_PHONE}. You can continue to the wholesale site.
            </p>
          )}
          {error && <p role="alert" style={{ color: "#8B2E2E", fontSize: 13 }}>{error}</p>}
          <div style={{ display: "grid", gap: 10, marginTop: 14 }}>
            {showGoogle && (
              <button type="button" disabled={!can} onClick={onGoogle} style={btn(can)}>{busy ? "Please wait…" : "Continue with Google"}</button>
            )}
            {showApple && (
              <button type="button" disabled={!can} onClick={onApple} style={btn(can, true)}>{busy ? "Please wait…" : "Continue with Apple"}</button>
            )}
            {showFallback && (
              <button type="button" disabled={!ack} onClick={onContinue} style={btn(ack, true)}>Continue to the wholesale site</button>
            )}
          </div>
          <p style={{ fontSize: 12, color: "#4A5562", textAlign: "center" }}>
            <button type="button" onClick={() => onOpenLegal("privacy")} style={linkBtn}>Privacy</button>
            {" · "}
            <button type="button" onClick={() => onOpenLegal("terms")} style={linkBtn}>Terms</button>
            {" · "}
            <button type="button" onClick={() => onOpenLegal("disclaimer")} style={linkBtn}>Disclaimer</button>
            {" · "}
            <button type="button" onClick={() => onOpenLegal("cookies")} style={linkBtn}>Cookies</button>
          </p>
        </section>
      </div>
    </div>
  );
}

function btn(on, ghost) {
  return {
    width: "100%",
    borderRadius: 999,
    padding: "13px 16px",
    border: ghost ? "1px solid #05111F" : "none",
    background: ghost ? "transparent" : (on ? "#D4AF37" : "#E4E0D8"),
    color: "#05111F",
    fontWeight: 800,
    letterSpacing: "0.04em",
    cursor: on ? "pointer" : "not-allowed",
  };
}

const linkBtn = { background: "none", border: "none", color: "#05111F", fontWeight: 700, cursor: "pointer", padding: 0 };
