import { useState } from "react";
import { DEFAULT_MIN_QTY, fmt, hasPrice, unitPriceFor, NO_PRICE_LABEL, formatQtyBreaks } from "../lib/pricing";
import { masterImageUrl } from "../lib/masterImage.js";

const NAVY = "#05111F";
const GOLD = "#C9A84C";

export default function ProductDetail({ product, onBack, onQuote, onAdd }) {
  const [idx, setIdx] = useState(0);
  if (!product) {
    return (
      <div className="page-pad" style={{ padding: "48px 24px" }}>
        <p>That product is not in the current wholesale catalog.</p>
        <button type="button" onClick={onBack}>Back to catalog</button>
      </div>
    );
  }
  const variant = product.variants[idx] || product.variants[0];
  const price = unitPriceFor(variant, DEFAULT_MIN_QTY, product.c);
  const formatBreaks = formatQtyBreaks(variant);
  const contents = variant.contents || product.contents || (product.restored ? "" : `${product.n} is listed at ${variant.s}.`);

  return (
    <article className="product-detail page-pad" style={{ background: "#FFFFFF", padding: "28px 40px 72px" }}>
      <button type="button" onClick={onBack} style={{ background: "none", border: "none", color: NAVY, fontWeight: 700, cursor: "pointer", padding: 0, marginBottom: 16 }}>← Wholesale catalog</button>
      <div className="product-detail-grid">
        <div className="product-detail-visual">
          <img src={product.image ? masterImageUrl(product.image, 800) : imageFor(product.c)} alt={`${product.n}, ${variant.s}`} width="800" height="800" />
        </div>
        <div>
          <div style={{ color: GOLD, fontSize: 12, fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase" }}>{product.displayCategory}</div>
          <h1 style={{ fontFamily: "Georgia, serif", fontSize: 40, margin: "8px 0 12px", color: NAVY }}>{product.n}</h1>
          {contents ? <p style={{ fontSize: 15, lineHeight: 1.6, color: "#243140" }}>{contents}</p> : null}
          <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", margin: "18px 0 8px" }}>Size</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {product.variants.map((v, i) => (
              <button key={v.id} type="button" aria-pressed={i === idx} onClick={() => setIdx(i)} className={"variant-pill" + (i === idx ? " is-on" : "")}>
                {v.s}
              </button>
            ))}
          </div>
          <p style={{ fontSize: 22, fontWeight: 800, margin: "18px 0" }}>{hasPrice(price) ? `${fmt(price)} / unit at ${DEFAULT_MIN_QTY} units` : NO_PRICE_LABEL}</p>
          {formatBreaks && (
            <div style={{ fontSize: 14, lineHeight: 1.6, marginTop: -8, marginBottom: 12 }}>
              {formatBreaks.map(b => (
                <div key={b.id}>{b.label} {fmt(b.price)}</div>
              ))}
            </div>
          )}
          <p style={{ fontSize: 13, color: "#4A5562" }}>Made in the USA. No imported finished product. Minimum order {DEFAULT_MIN_QTY} units per SKU. Third-party COAs on tested batches.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 16 }}>
            <button type="button" onClick={() => onAdd && onAdd(product, variant, 5)} style={{ background: NAVY, color: "#fff", border: "none", borderRadius: 999, padding: "14px 22px", fontWeight: 800, cursor: "pointer" }}>
              Add to quote
            </button>
            <button type="button" onClick={() => onQuote(`${product.n} — ${variant.s}`)} style={{ background: GOLD, color: NAVY, border: "none", borderRadius: 999, padding: "14px 22px", fontWeight: 800, cursor: "pointer" }}>
              Request Bulk Pricing
            </button>
          </div>
          {product.description && (
            <div style={{ marginTop: 28 }}>
              <h2 style={{ fontFamily: "Georgia, serif", fontSize: 22 }}>About this compound</h2>
              <p style={{ fontSize: 15, lineHeight: 1.7, color: "#243140" }}>{product.description}</p>
              <p style={{ fontSize: 14, lineHeight: 1.6 }}><b>Research use only.</b> Not for human or veterinary use. Not a drug, cosmetic, food, or supplement, and not evaluated or approved by the FDA.</p>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function imageFor(cat) {
  if (cat === "Sprays") return masterImageUrl("master-spray", 800);
  if (cat === "Topicals") return masterImageUrl("master-cream-pump", 800);
  if (cat === "Capsules") return masterImageUrl("master-capsule", 800);
  return masterImageUrl("master-vial", 800);
}
