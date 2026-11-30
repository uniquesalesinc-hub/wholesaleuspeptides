import { useState, useRef, useEffect, useLayoutEffect, useMemo } from "react";
import TrustBanner from "./components/TrustBanner.jsx";
import PartnerAccessModal from "./components/PartnerAccessModal.jsx";
import ContactModal, { ContactForm } from "./components/ContactModal.jsx";
import QuoteRequestModal from "./components/QuoteRequestModal.jsx";
import ConsultationModal from "./components/ConsultationModal.jsx";
import OrderStatusPage from "./pages/OrderStatusPage.jsx";
import AdminLoginPage from "./pages/AdminLoginPage.jsx";
import AdminOrdersListPage from "./pages/AdminOrdersListPage.jsx";
import AdminOrderDetailPage from "./pages/AdminOrderDetailPage.jsx";
import { trackEvent } from "./lib/analytics";
import { DEFAULT_MIN_QTY, CUSTOM_PRODUCTION_MIN_QTY, TIERS, resolveTier, unitPriceFor, fmt, hasPrice, NO_PRICE_LABEL } from "./lib/pricing";
import { formErrorMessage, isEmail, submitWeb3Form, submitWeb3FormData, SALES_EMAIL, SALES_PHONE, SALES_PHONE_TEL, SUPPORT_EMAIL } from "./lib/web3forms";

const FONT = 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

const PARTNER_ACCESS_KEY = "wsp_partner_access";

const EMPTY_ORDER_CONTACT = { name: "", company: "", email: "", phone: "" };

const cartInputStyle = {
  width: "100%",
  padding: "8px 10px",
  border: "1px solid #D4CFC6",
  background: "#fff",
  fontSize: 11,
  color: "#05111F",
  outline: "none",
  boxSizing: "border-box",
  fontFamily: FONT,
};

// Builds the full order payload (customer contact + every line item's
// product, strength, quantity, applied tier, unit price, and line total)
// and submits it through the same Web3Forms endpoint the Consultation and
// Quote flows already use. Throws on any non-success response so the caller
// can keep the cart/contact info intact and surface a retryable error.
async function submitOrderRequest(cart, total, units, contact) {
  const orderItems = cart.map(({ p, variant, qty, tier }) => {
    const unitPrice = unitPriceFor(variant, qty, p.c) || 0;
    const lineTotal = unitPrice * qty;
    return `${p.n} — ${variant.s} — Qty ${qty} — Tier ${tier} — ${fmt(unitPrice)}/unit — Line Total ${fmt(lineTotal)}`;
  }).join("\n");

  return submitWeb3Form({
    subject: "New Wholesale Order Submission",
    from_name: "WholesaleUSPeptides.com — Wholesale Order",
    email: SUPPORT_EMAIL,
    replyto: contact.email,
    request_type: "New Wholesale Order Submission",
    name: contact.name,
    company: contact.company,
    business_email: contact.email,
    phone: contact.phone || "Not provided",
    total_units: units,
    order_items: orderItems,
    order_total: fmt(total),
    payment_due: fmt(total),
    payment_terms: "In-stock order — 100% due in full before fulfillment",
  });
}

const C = {
  navy:"#05111F", navy2:"#0A1E30", gold:"#C9A84C",
  white:"#FFFFFF", off:"#F7F6F3", mist:"#D4CFC6",
  stone:"#4A5562", ink:"#1C2B3A", red:"#8B2E2E", green:"#2E6B4A",
};

const SITE_URL = "https://www.wholesaleuspeptides.com";

const PAGES = {
  home: {
    path: "/", title: "Home",
    seoTitle: "Wholesale Peptides | American Peptide Manufacturing & White Label Supplier",
    description: "Wholesale peptide supplier offering bulk peptides, white label peptide manufacturing, and private label programs. American-made, batch-tested, and built for distributors, research organizations, and private-label brands.",
  },
  catalog: {
    path: "/catalog", title: "Catalog",
    seoTitle: "Wholesale Peptides Catalog | Bulk Peptides & Tiered Pricing",
    description: "Browse our full catalog of wholesale peptides and bulk peptide pricing tiers. Minimum 3 units per SKU. Domestic manufacturing, third-party tested, ready for research organizations and distributors.",
  },
  wl: {
    path: "/white-label", title: "White Label",
    seoTitle: "White Label Peptides & Private Label Manufacturing",
    description: "Launch your own peptide brand with our white label peptides and private label manufacturing program. American peptide manufacturing, custom labeling, and batch-specific COAs.",
  },
  about: {
    path: "/standards", title: "Standards",
    seoTitle: "Peptide Manufacturing Standards & Quality Testing",
    description: "Our peptide manufacturing standards: third-party purity, heavy metals, endotoxin, and sterility testing on domestic compliant facilities, with full batch transparency on every wholesale peptide supplier order.",
  },
  coa: {
    path: "/batch-verification", title: "Batch Verification",
    seoTitle: "Batch Verification & COA Lookup | Peptide Quality Assurance",
    description: "Verify your peptide batch with our COA lookup tool. Every wholesale peptide order includes batch-specific third-party lab documentation for full transparency.",
  },
  privacy: {
    path: "/privacy", title: "Privacy Policy",
    seoTitle: "Privacy Policy | WholesaleUSPeptides.com",
    description: "How WholesaleUSPeptides.com collects, uses, and protects information submitted by qualified business purchasers through lead forms, analytics, and cookies.",
  },
  terms: {
    path: "/terms", title: "Terms of Service",
    seoTitle: "Terms of Service | WholesaleUSPeptides.com",
    description: "Terms governing access to and use of the WholesaleUSPeptides.com wholesale manufacturing platform by qualified business purchasers.",
  },
  disclaimer: {
    path: "/disclaimer", title: "Disclaimer",
    seoTitle: "Disclaimer | WholesaleUSPeptides.com",
    description: "Research Use Only disclaimer and jurisdictional compliance responsibilities for purchasers on the WholesaleUSPeptides.com wholesale platform.",
  },
  cookies: {
    path: "/cookie-policy", title: "Cookie Policy",
    seoTitle: "Cookie Policy | WholesaleUSPeptides.com",
    description: "How WholesaleUSPeptides.com uses analytics, functional, and preference cookies across the wholesale manufacturing platform.",
  },
  contact: {
    path: "/contact", title: "Contact",
    seoTitle: "Contact Wholesale Sales",
    description: "Contact WholesaleUSPeptides.com about bulk orders, white label manufacturing, and batch documentation. Sales email and phone are listed on this page.",
  },
  notFound: {
    path: null, title: "Page Not Found",
    seoTitle: "Page Not Found",
    description: "That page is not on WholesaleUSPeptides.com.",
  },
  // Dynamic routes (order token / admin order id) — the exact `path`
  // below is only used for document.title/meta bookkeeping, never for
  // routing lookups. These pages are only ever reached by a direct URL
  // (an email link, or an admin table row's link), so they're matched by
  // prefix in pageIdFromPath rather than through setPage()'s normal
  // exact-path history navigation.
  orderStatus: {
    path: "/order", title: "Order Status",
    seoTitle: "Order Status | WholesaleUSPeptides.com",
    description: "Track the status of your Custom Production order.",
  },
  adminLogin: {
    path: "/admin/login", title: "Admin Sign In",
    seoTitle: "Admin | WholesaleUSPeptides.com",
    description: "Administrator sign-in.",
  },
  adminOrders: {
    path: "/admin/orders", title: "Admin — Orders",
    seoTitle: "Admin | WholesaleUSPeptides.com",
    description: "Custom Production order administration.",
  },
  adminOrderDetail: {
    path: "/admin/orders", title: "Admin — Order Detail",
    seoTitle: "Admin | WholesaleUSPeptides.com",
    description: "Custom Production order administration.",
  },
};

function normalizePath(path) {
  if (!path) return "/";
  if (path.length > 1 && path.endsWith("/")) return path.replace(/\/+$/, "") || "/";
  return path;
}

function pageIdFromPath(path) {
  const normalized = normalizePath(path);
  if (normalized === "/order" || normalized.startsWith("/order/")) return "orderStatus";
  if (normalized === "/admin/login") return "adminLogin";
  if (normalized === "/admin/orders") return "adminOrders";
  if (normalized.startsWith("/admin/orders/")) return "adminOrderDetail";
  const found = Object.entries(PAGES).find(([, v]) => v.path === normalized);
  return found ? found[0] : "notFound";
}

function upsertMeta(attr, value, content) {
  let el = document.querySelector(`meta[${attr}="${value}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, value);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertJsonLd(id, data) {
  let el = document.getElementById(id);
  if (!data) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement("script");
    el.type = "application/ld+json";
    el.id = id;
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data);
}

function catalogJsonLd() {
  const itemListElement = GROUPED.map((p, index) => {
    const variant = p.variants.find((v) => fulfillmentStatus(v) === "in_stock") || p.variants[0];
    const price = unitPriceFor(variant, DEFAULT_MIN_QTY, p.c);
    const status = fulfillmentStatus(variant);
    const item = {
      "@type": "Product",
      name: variant && variant.s ? `${p.n} (${variant.s})` : p.n,
      sku: String(variant.id),
      category: displayCategory(p),
      description: "Research use only. Not for human or veterinary use. Supplied to qualified wholesale buyers.",
      image: SITE_URL + masterAssetFor(p.c),
      brand: { "@type": "Brand", name: "WholesaleUSPeptides.com" },
    };
    if (hasPrice(price)) {
      const offer = {
        "@type": "Offer",
        priceCurrency: "USD",
        price: Number(price).toFixed(2),
        url: SITE_URL + "/catalog",
      };
      if (status === "in_stock") offer.availability = "https://schema.org/InStock";
      else if (status === "custom_production") offer.availability = "https://schema.org/PreOrder";
      else if (status === "unavailable") offer.availability = "https://schema.org/OutOfStock";
      item.offers = offer;
    }
    return { "@type": "ListItem", position: index + 1, item };
  });
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Wholesale research compound catalog",
    url: SITE_URL + "/catalog",
    numberOfItems: itemListElement.length,
    itemListElement,
  };
}

function upsertCanonical(href) {
  let el = document.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

// Customer-facing catalog tabs. GLP and Blends are internal data categories
// that read to customers simply as "Peptides"; Diluents stays out of the tab
// bar entirely (still reachable via "All" and search) — see CATEGORY_DISPLAY.
// Every product stays in its natural category — availability is handled at
// the variant level (see fulfillmentStatus below), not by a separate category.
const CATS = ["All","Peptides","Bio Regulators","Sprays","Creams","Capsules"];

// Maps each internal product-data category to the label customers see.
// This is a display-only mapping — it never changes the underlying `c`
// value stored on a product row, so grouping, images, and search all
// keep working against the real category untouched.
const CATEGORY_DISPLAY = {
  "Peptides": "Peptides",
  "GLP": "Peptides",
  "Blends": "Peptides",
  "Bio Regulators": "Bio Regulators",
  "Sprays": "Sprays",
  "Topicals": "Creams",
  "Capsules": "Capsules",
  "Diluents": "Diluents",
};

function displayCategory(item) {
  return (item && CATEGORY_DISPLAY[item.c]) || (item && item.c) || "";
}

// Homepage quick-link filter values that don't correspond to a single
// CATS entry. These are matched specially in matchesCatalogFilter below
// and are never added to CATS itself, so the catalog's own pill row is
// unaffected — it only ever renders/sets plain CATS values.
const SPRAYS_CREAMS_CAPSULES = "Sprays, Creams & Capsules";
const CUSTOM_PRODUCTION_FILTER = "Custom Production";

// Cross-category supporting products: kept in their own internal category
// (so pricing/data stay untouched) but also shown under these customer-
// facing tabs. Recon Water stays out of Sprays/Creams/Capsules — it's not
// added to those categories' lists below.
const CROSS_LISTED_CATEGORIES = {
  "Diluents": ["Peptides", "Bio Regulators"],
};

// Shared by the catalog's own pill filter (plain CATS values, exact
// match) and the homepage quick links (the two combined filters above).
function matchesCatalogFilter(p, cat) {
  if (cat === "All") return true;
  if (cat === SPRAYS_CREAMS_CAPSULES) return ["Sprays","Creams","Capsules"].includes(displayCategory(p));
  if (cat === CUSTOM_PRODUCTION_FILTER) return p.variants.some(v => v.stockStatus === "custom_production");
  if (displayCategory(p) === cat) return true;
  const crossListed = CROSS_LISTED_CATEGORIES[p.c];
  return !!crossListed && crossListed.includes(cat);
}

// ── VARIANT-LEVEL STOCK / CUSTOM PRODUCTION AVAILABILITY ──────────────────────
// Every SKU variant (exact product + strength) carries its own fulfillment
// status — never inferred from sibling strengths of the same product. Until
// the verified LA Peptides stocked matrix is entered, no row carries a
// `stockStatus` field, so every variant falls through to "in_stock" below,
// preserving today's purchasing behavior exactly. Once the matrix is entered,
// it becomes the sole source of truth for IN STOCK; anything not on it
// resolves to CUSTOM PRODUCTION (if lab-capable) or UNAVAILABLE.
const LARGE_VOLUME_THRESHOLD = 300;

function fulfillmentStatus(variant) {
  if (!variant || !variant.stockStatus) return "unspecified";
  if (variant.stockStatus === "in_stock") return "in_stock";
  return variant.customProductionAvailable ? "custom_production" : "unavailable";
}

// Combines stock status with the requested quantity into the single state
// that drives the UI: badge, message, pricing visibility, and CTA.
function fulfillmentState(variant, qty) {
  const status = fulfillmentStatus(variant);
  if (status !== "in_stock") return status;
  // A small number of SKUs (currently only Recon Water) are explicitly
  // exempted from the site-wide 300-unit Large-Volume Review gate and stay
  // normally purchasable at every quantity — every other in-stock product
  // is unaffected and still flips to "large_volume" at the threshold.
  if (variant && variant.exemptFromLargeVolumeReview) return "in_stock";
  return (qty || 0) >= LARGE_VOLUME_THRESHOLD ? "large_volume" : "in_stock";
}

const isPurchasable = (variant, qty) => fulfillmentState(variant, qty) === "in_stock";

const FULFILLMENT_META = {
  in_stock: { badge: "In Stock" },
  large_volume: {
    badge: "Large-Volume Review",
    message: "Orders of 300+ units per SKU require confirmation from our wholesale team before they can be accepted — including lead time, inventory/production availability, payment, testing expectations, packaging/labeling, shipping, and delivery expectations.",
    cta: "Request Large-Volume Order",
  },
  custom_production: {
    badge: "Custom Production",
    message: "This strength is available through our custom production program and is not maintained as ready-to-ship inventory. Production lead time, testing requirements, quantity, payment and fulfillment expectations must be confirmed with our wholesale team before the order is accepted.",
    cta: "Request Custom Production",
  },
  unavailable: {
    badge: "Unavailable",
    message: "This strength is not currently available.",
  },
  unspecified: {
    badge: "Availability not confirmed",
    message: "Stock status has not been entered for this configuration. Pricing below is from the catalog. Confirm availability with the wholesale team before ordering.",
    cta: "Request Availability",
  },
};

const BADGE_STYLE = {
  in_stock:          { background:"rgba(46,107,74,0.08)", border:"1px solid "+C.green, color:C.green },
  large_volume:      { background:"rgba(201,168,76,0.1)", border:"1px solid "+C.gold,  color:C.navy },
  custom_production: { background:C.navy,                 border:"1px solid "+C.gold,  color:C.gold },
  unavailable:       { background:C.off,                  border:"1px solid "+C.mist,  color:C.stone },
  unspecified:       { background:"rgba(201,168,76,0.1)", border:"1px solid "+C.gold,  color:C.navy },
};

const P = [
  {id:1, c:"Peptides",      n:"BPC-157",         s:"5mg",  R1:26,  R2:24.5,R3:23,  T1:21,  T2:16.5,T3:15,  T4:13.5,T5:12,  stockStatus:"custom_production", customProductionAvailable:true, hot:1},
  {id:2, c:"Peptides",      n:"BPC-157",         s:"10mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:22,  T3:17.5,T4:16,  T5:13,  stockStatus:"in_stock", hot:0},
  {id:3, c:"Peptides",      n:"BPC-157",         s:"15mg", R1:49,  R2:45.5,R3:42,  T1:39,  T2:31.5,T3:27.5,T4:23.5,T5:18,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:4, c:"Peptides",      n:"BPC-157",         s:"20mg", R1:60,  R2:56,  R3:52,  T1:48,  T2:38.5,T3:32.5,T4:27,  T5:20,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:5, c:"Peptides",      n:"TB-500",          s:"5mg",  R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:22.5,T4:18,  T5:16,  stockStatus:"custom_production", customProductionAvailable:true, hot:1},
  {id:6, c:"Peptides",      n:"TB-500",          s:"10mg", R1:45,  R2:40,  R3:35,  T1:37.5,T2:35.5,T3:32.5,T4:29,  T5:26,  stockStatus:"in_stock", hot:0},
  {id:7, c:"Peptides",      n:"Ipamorelin",      s:"5mg",  R1:22.5,R2:21,  R3:19.5,T1:18,  T2:16.5,T3:15,  T4:13.5,T5:12,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:8, c:"Peptides",      n:"Ipamorelin",      s:"10mg", R1:30,  R2:28,  R3:26,  T1:24,  T2:22,  T3:20,  T4:18,  T5:14,  stockStatus:"in_stock", hot:0},
  {id:9, c:"Peptides",      n:"AOD-9604",        s:"5mg",  R1:52.5,R2:49,  R3:45.5,T1:42,  T2:36,  T3:32.5,T4:27,  T5:24,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:10,c:"Peptides",      n:"AOD-9604",        s:"10mg", R1:50,  R2:48.5,R3:47,  T1:45.5,T2:44.5,T3:43,  T4:41.5,T5:40,  stockStatus:"in_stock", hot:0},
  {id:11,c:"Peptides",      n:"CJC-1295 W DAC",  s:"5mg",  R1:71,  R2:66.5,R3:62,  T1:57,  T2:49.5,T3:42.5,T4:36,  T5:30,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:12,c:"Peptides",      n:"CJC-1295 W DAC",  s:"10mg", R1:112.5,R2:105,R3:97.5,T1:90, T2:80,  T3:70,  T4:61,  T5:52,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:13,c:"Peptides",      n:"CJC-1295",        s:"5mg",  R1:41,  R2:38.5,R3:36,  T1:33,  T2:27.5,T3:25,  T4:22.5,T5:18,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:14,c:"Peptides",      n:"CJC-1295",        s:"10mg", R1:67.5,R2:63,  R3:58.5,T1:54,  T2:47,  T3:40,  T4:34,  T5:28,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:15,c:"Peptides",      n:"Epithalon",       s:"10mg", R1:22.5,R2:21,  R3:19.5,T1:18,  T2:16.5,T3:15,  T4:13.5,T5:12,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:16,c:"Peptides",      n:"Epithalon",       s:"50mg", R1:62,  R2:58.5,R3:54.5,T1:51,  T2:47,  T3:43.5,T4:39.5,T5:36,  stockStatus:"in_stock", hot:0},
  {id:17,c:"Peptides",      n:"GHK-Cu",          s:"50mg", R1:22.5,R2:21,  R3:19.5,T1:18,  T2:14,  T3:12.5,T4:11,  T5:10,  stockStatus:"custom_production", customProductionAvailable:true, hot:1},
  {id:18,c:"Peptides",      n:"GHK-Cu",          s:"100mg",R1:30,  R2:27.5,R3:25.5,T1:23,  T2:21,  T3:18.5,T4:16.5,T5:14,  stockStatus:"in_stock", hot:0},
  {id:19,c:"Peptides",      n:"Melanotan-II",    s:"10mg", R1:30,  R2:28,  R3:26,  T1:24,  T2:19,  T3:17.5,T4:16,  T5:12,  stockStatus:"in_stock", hot:0},
  {id:20,c:"Peptides",      n:"FOXO4-DRI",       s:"10mg", R1:187.5,R2:175,R3:162.5,T1:150,T2:132,T3:115, T4:99,  T5:84,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:21,c:"Peptides",      n:"KPV",             s:"10mg", R1:30,  R2:28,  R3:26,  T1:24,  T2:19,  T3:17.5,T4:16,  T5:14,  stockStatus:"in_stock", hot:0},
  {id:22,c:"Peptides",      n:"VIP",             s:"5mg",  R1:34,  R2:31.5,R3:29,  T1:27,  T2:22,  T3:20,  T4:16,  T5:14,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:23,c:"Peptides",      n:"VIP",             s:"10mg", R1:60,  R2:56,  R3:52,  T1:48,  T2:41,  T3:35,  T4:29,  T5:24,  stockStatus:"in_stock", hot:0},
  {id:24,c:"Peptides",      n:"GHRP-2",          s:"5mg",  R1:22.5,R2:21,  R3:19.5,T1:18,  T2:16.5,T3:15,  T4:13.5,T5:12,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:97,c:"Peptides",      n:"GHRP-2",          s:"10mg", R1:30,  R2:28,  R3:26,  T1:24,  T2:19,  T3:17.5,T4:16,  T5:14,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:25,c:"Peptides",      n:"GHRP-6",          s:"5mg",  R1:22.5,R2:21,  R3:19.5,T1:18,  T2:16.5,T3:15,  T4:13.5,T5:12,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:98,c:"Peptides",      n:"GHRP-6",          s:"10mg", R1:30,  R2:28,  R3:26,  T1:24,  T2:19,  T3:17.5,T4:16,  T5:14,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:26,c:"Peptides",      n:"SNAP-8",          s:"10mg", R1:22.5,R2:21,  R3:19.5,T1:18,  T2:16.5,T3:15,  T4:13.5,T5:12,  stockStatus:"in_stock", hot:0},
  {id:27,c:"Peptides",      n:"MOTS-C",          s:"10mg", R1:26,  R2:24.5,R3:23,  T1:21,  T2:19,  T3:17.5,T4:16,  T5:14,  stockStatus:"in_stock", hot:1},
  {id:28,c:"Peptides",      n:"MOTS-C",          s:"20mg", R1:67.5,R2:63,  R3:58.5,T1:54,  T2:47,  T3:40,  T4:34,  T5:28,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:29,c:"Peptides",      n:"IGF-1 LR3",       s:"1mg",  R1:95,  R2:88,  R3:80.5,T1:73.5,T2:66.5,T3:59.5,T4:52,  T5:45,  stockStatus:"in_stock", hot:0},
  {id:30,c:"Peptides",      n:"Dihexa",          s:"5mg",  R1:19,  R2:17.5,R3:16,  T1:15,  T2:14,  T3:12.5,T4:11,  T5:10,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:105,c:"Peptides",     n:"Dihexa",          s:"10mg", R1:26,  R2:24.5,R3:23,  T1:21,  T2:19,  T3:17.5,T4:16,  T5:12,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:31,c:"Peptides",      n:"Oxytocin",        s:"10mg", R1:30,  R2:28,  R3:26,  T1:24,  T2:19,  T3:17.5,T4:16,  T5:14,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:32,c:"Peptides",      n:"PT-141",          s:"10mg", R1:26,  R2:24.5,R3:23,  T1:21,  T2:19,  T3:17.5,T4:16,  T5:14,  stockStatus:"in_stock", hot:0},
  {id:33,c:"Peptides",      n:"Thymosin Alpha-1",s:"10mg", R1:48,  R2:45,  R3:42.5,T1:39.5,T2:36.5,T3:33.5,T4:31,  T5:28,  stockStatus:"in_stock", hot:0},
  {id:34,c:"Peptides",      n:"Gonadorelin",     s:"10mg", R1:41,  R2:38.5,R3:36,  T1:33,  T2:27.5,T3:22.5,T4:20,  T5:16,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:35,c:"Peptides",      n:"Semax",           s:"10mg", R1:26,  R2:24.5,R3:23,  T1:21,  T2:19,  T3:17.5,T4:16,  T5:12,  stockStatus:"in_stock", hot:0},
  {id:106,c:"Peptides",     n:"Semax",           s:"30mg", R1:56,  R2:52.5,R3:49,  T1:45,  T2:38.5,T3:32.5,T4:29,  T5:24,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:36,c:"Peptides",      n:"Selank",          s:"10mg", R1:26,  R2:24.5,R3:23,  T1:21,  T2:19,  T3:17.5,T4:16,  T5:12,  stockStatus:"in_stock", hot:0},
  {id:37,c:"Peptides",      n:"NAD+",            s:"500mg",R1:37.5,R2:35,  R3:32.5,T1:30,  T2:27.5,T3:25,  T4:22.5,T5:20,  stockStatus:"in_stock", hot:1},
  {id:38,c:"Peptides",      n:"NAD+",            s:"1000mg",R1:67.5,R2:63, R3:58.5,T1:54,  T2:49.5,T3:45,  T4:40.5,T5:36,  stockStatus:"in_stock", hot:0},
  {id:39,c:"Peptides",      n:"LL-37",           s:"5mg",  R1:56,  R2:52.5,R3:49,  T1:45,  T2:38.5,T3:32.5,T4:29,  T5:24,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:40,c:"Peptides",      n:"ARA-290",         s:"16mg", R1:49,  R2:45.5,R3:42,  T1:39,  T2:36,  T3:32.5,T4:29,  T5:26,  stockStatus:"in_stock", hot:0},
  {id:41,c:"Peptides",      n:"SS-31",           s:"10mg", R1:34,  R2:31.5,R3:29,  T1:27,  T2:25,  T3:22.5,T4:20,  T5:18,  stockStatus:"in_stock", hot:0},
  {id:107,c:"Peptides",     n:"SS-31",           s:"30mg", R1:105, R2:98,  R3:91,  T1:84,  T2:71.5,T3:65,  T4:56,  T5:48,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:104,c:"Peptides",     n:"SS-31",           s:"50mg", R1:135, R2:128.5,R3:121.5,T1:115,T2:108, T3:101.5,T4:94.5,T5:88, stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:42,c:"Peptides",      n:"HGH Frag 176-191",s:"5mg",  R1:56,  R2:52.5,R3:49,  T1:45,  T2:38.5,T3:32.5,T4:29,  T5:24,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:113,c:"Peptides",     n:"P-21",            s:"5mg",  R1:90,  R2:84,  R3:78,  T1:72,  T2:63,  T3:55,  T4:47,  T5:42,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:114,c:"Peptides",     n:"Cagrilintide",    s:"5mg",  R1:52.5,R2:49,  R3:45.5,T1:42,  T2:36,  T3:30,  T4:25,  T5:20,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:115,c:"Peptides",     n:"Cagrilintide",    s:"10mg", R1:90,  R2:84,  R3:78,  T1:72,  T2:63,  T3:55,  T4:47,  T5:40,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:116,c:"Peptides",     n:"DSIP",            s:"5mg",  R1:24,  R2:22.5,R3:21,  T1:19.5,T2:18.5,T3:17,  T4:15.5,T5:14,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:117,c:"Peptides",     n:"Kisspeptin-10",   s:"10mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:22.5,T4:18,  T5:16,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:118,c:"Peptides",     n:"Semax Acetyl",    s:"30mg", R1:64,  R2:59.5,R3:55,  T1:51,  T2:44,  T3:37.5,T4:34,  T5:28,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:119,c:"Peptides",     n:"Selank Acetyl",   s:"10mg", R1:34,  R2:31.5,R3:29,  T1:27,  T2:25,  T3:22.5,T4:20,  T5:16,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:43,c:"GLP",           n:"WP-1(S)",              s:"5mg",  R1:45,  R2:43,  R3:40.5,T1:38.5,T2:36.5,T3:34.5,T4:32,  T5:30,  stockStatus:"in_stock", hot:1},
  {id:44,c:"GLP",           n:"WP-1(S)",              s:"10mg", R1:55,  R2:53,  R3:50.5,T1:48.5,T2:46.5,T3:44.5,T4:42,  T5:40,  stockStatus:"in_stock", hot:1},
  {id:45,c:"GLP",           n:"WP-1(S)",              s:"15mg", R1:75,  R2:72,  R3:69.5,T1:66.5,T2:63.5,T3:60.5,T4:58,  T5:55,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:46,c:"GLP",           n:"WP-1(S)",              s:"20mg", R1:90,  R2:86.5,R3:83,  T1:79.5,T2:75.5,T3:72,  T4:68.5,T5:65,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:47,c:"GLP",           n:"WP-2(T)",              s:"10mg", R1:48,  R2:46.5,R3:44.5,T1:43,  T2:41,  T3:39.5,T4:37.5,T5:36,  stockStatus:"custom_production", customProductionAvailable:true, hot:1},
  {id:48,c:"GLP",           n:"WP-2(T)",              s:"15mg", R1:58,  R2:56,  R3:54.5,T1:52.5,T2:50.5,T3:48.5,T4:47,  T5:45,  stockStatus:"in_stock", hot:0},
  {id:49,c:"GLP",           n:"WP-2(T)",              s:"20mg", R1:74,  R2:70.5,R3:67.5,T1:64,  T2:61,  T3:57.5,T4:54.5,T5:51,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:50,c:"GLP",           n:"WP-2(T)",              s:"30mg", R1:80,  R2:78.5,R3:76.5,T1:75,  T2:73,  T3:71.5,T4:69.5,T5:68,  stockStatus:"in_stock", hot:0},
  {id:51,c:"GLP",           n:"WP-2(T)",              s:"40mg", R1:90,  R2:88.5,R3:86.5,T1:85,  T2:83,  T3:81.5,T4:79.5,T5:78,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:52,c:"GLP",           n:"WP-3(R)",              s:"10mg", R1:55,  R2:53,  R3:50.5,T1:48.5,T2:46.5,T3:44.5,T4:42,  T5:40,  stockStatus:"in_stock", hot:0},
  {id:53,c:"GLP",           n:"WP-3(R)",              s:"20mg", R1:90,  R2:88,  R3:85.5,T1:83.5,T2:81.5,T3:79.5,T4:77,  T5:75,  stockStatus:"in_stock", hot:0},
  {id:54,c:"GLP",           n:"WP-3(R)",              s:"30mg", R1:120, R2:115.5,R3:111.5,T1:107,T2:103,T3:98.5,T4:94.5,T5:90,  stockStatus:"in_stock", hot:0},
  {id:108,c:"GLP",          n:"WP-3(R)",              s:"40mg", R1:120, R2:112,  R3:104,  T1:96, T2:82.5,T3:70, T4:61,  T5:50,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:55,c:"GLP",           n:"Tesamorelin",     s:"5mg",  R1:37.5,R2:35,  R3:32.5,T1:30,  T2:27.5,T3:22.5,T4:18,  T5:16,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:56,c:"GLP",           n:"Tesamorelin",     s:"10mg", R1:60,  R2:56,  R3:52,  T1:48,  T2:44,  T3:40,  T4:36,  T5:32,  stockStatus:"in_stock", hot:0},
  {id:57,c:"GLP",           n:"Tesamorelin",     s:"20mg", R1:135, R2:126, R3:117, T1:108, T2:93.5,T3:85,  T4:72,  T5:64,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:58,c:"GLP",           n:"Sermorelin",      s:"5mg",  R1:34,  R2:31.5,R3:29,  T1:27,  T2:22,  T3:17.5,T4:16,  T5:14,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:59,c:"GLP",           n:"Sermorelin",      s:"10mg", R1:54,  R2:50.5,R3:47,  T1:43.5,T2:40,  T3:36.5,T4:33,  T5:29.5,stockStatus:"in_stock", hot:0},
  {id:60,c:"Bio Regulators",n:"Pinealon",        s:"20mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:20,  T4:18,  T5:14,  stockStatus:"in_stock", hot:0},
  {id:61,c:"Bio Regulators",n:"Ovagen",          s:"20mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:20,  T4:18,  T5:14,  stockStatus:"in_stock", hot:0},
  {id:62,c:"Bio Regulators",n:"Chonluten",       s:"20mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:20,  T4:18,  T5:14,  stockStatus:"in_stock", hot:0},
  {id:63,c:"Bio Regulators",n:"Thymalin",        s:"20mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:20,  T4:18,  T5:14,  stockStatus:"in_stock", hot:0},
  {id:64,c:"Bio Regulators",n:"Cardiogen",       s:"20mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:20,  T4:18,  T5:14,  stockStatus:"in_stock", hot:0},
  {id:65,c:"Bio Regulators",n:"Vesugen",         s:"20mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:20,  T4:18,  T5:14,  stockStatus:"in_stock", hot:0},
  {id:66,c:"Bio Regulators",n:"Testagen",        s:"20mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:20,  T4:18,  T5:14,  stockStatus:"in_stock", hot:0},
  {id:67,c:"Bio Regulators",n:"Vilon",           s:"20mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:20,  T4:18,  T5:14,  stockStatus:"in_stock", hot:0},
  {id:68,c:"Bio Regulators",n:"Crystagen",       s:"20mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:20,  T4:18,  T5:14,  stockStatus:"in_stock", hot:0},
  {id:69,c:"Bio Regulators",n:"Bronchogen",      s:"20mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:20,  T4:18,  T5:14,  stockStatus:"in_stock", hot:0},
  {id:121,c:"Bio Regulators",n:"Prostamax",      s:"20mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:20,  T4:18,  T5:14,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:122,c:"Bio Regulators",n:"Cortagen",       s:"20mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:20,  T4:18,  T5:14,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:123,c:"Bio Regulators",n:"Cartalax",       s:"20mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:20,  T4:18,  T5:14,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:124,c:"Bio Regulators",n:"Pancragen",      s:"20mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:20,  T4:18,  T5:14,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:125,c:"Bio Regulators",n:"Vesilute",       s:"20mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:20,  T4:18,  T5:14,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:126,c:"Bio Regulators",n:"Livagen",        s:"20mg", R1:37.5,R2:35,  R3:32.5,T1:30,  T2:25,  T3:20,  T4:18,  T5:14,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:70,c:"Blends",        n:"BPC-TB Blend",    s:"5/5mg",R1:30,  R2:30,  R3:30,  T1:30,  T2:28,  T3:28,  T4:26,  T5:24,  stockStatus:"custom_production", customProductionAvailable:true, hot:1},
  {id:71,c:"Blends",        n:"BPC-TB Blend",    s:"10/10mg",R1:34,R2:34,  R3:34,  T1:34,  T2:34,  T3:34,  T4:34,  T5:34,  stockStatus:"in_stock", hot:0},
  {id:99,c:"Blends",        n:"BPC-TB Blend",    s:"20/20mg",R1:68,R2:68,  R3:68,  T1:68,  T2:68,  T3:68,  T4:68,  T5:68,  stockStatus:"in_stock", hot:0},
  {id:72,c:"Blends",        n:"Ipa/CJC Blend",   s:"5/5mg",R1:26,  R2:26,  R3:26,  T1:26,  T2:24,  T3:22,  T4:22,  T5:20,  stockStatus:"in_stock", hot:1},
  {id:112,c:"Blends",       n:"Ipa/CJC Blend",   s:"10/10mg",R1:54,R2:50,  R3:45.5,T1:41.5,T2:37.5,T3:33.5,T4:29,  T5:25,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:73,c:"Blends",        n:"GLOW Blend",      s:"50/10/10mg",R1:34,R2:34,R3:34,T1:34,  T2:32,  T3:32,  T4:30,  T5:30,  stockStatus:"in_stock", hot:0},
  {id:111,c:"Blends",       n:"GLOW Blend",      s:"100/20/20mg",R1:72,R2:70,R3:68,T1:66,  T2:64,  T3:62,  T4:60,  T5:58,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:74,c:"Blends",        n:"KLOW Blend",      s:"50/10mg",R1:42,R2:42,  R3:42,  T1:42,  T2:40,  T3:38,  T4:38,  T5:38,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:109,c:"Blends",       n:"KLOW Blend",      s:"80mg",R1:42,  R2:42,  R3:42,  T1:42,  T2:42,  T3:42,  T4:42,  T5:42,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:110,c:"Blends",       n:"KLOW Blend",      s:"100/20mg",R1:80,R2:80,  R3:80,  T1:80,  T2:78,  T3:74,  T4:74,  T5:72,  stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:75,c:"Blends",        n:"Semax/Selank",    s:"30/10mg",R1:36,R2:36,  R3:36,  T1:36,  T2:34,  T3:34,  T4:32,  T5:32,  stockStatus:"in_stock", hot:0},
  {id:76,c:"Blends",        n:"AOD/Tesa Blend",  s:"5/5mg", R1:44, R2:44,  R3:44,  T1:44,  T2:42,  T3:40,  T4:40,  T5:40,  stockStatus:"in_stock", hot:0},
  {id:120,c:"Blends",       n:"Tesamorelin/Ipamorelin Blend", s:"10/5mg", R1:50, R2:50, R3:50, T1:50, T2:46, T3:42, T4:40, T5:38, stockStatus:"custom_production", customProductionAvailable:true, hot:0},
  {id:77, c:"Sprays",   n:"BPC-157 Spray",        s:"30ml", R1:45,  R2:45,  R3:45,  T1:45,  T2:45,  T3:42.5,T4:42.5,T5:40,  stockStatus:"in_stock", hot:0},
  {id:78, c:"Sprays",   n:"NAD+ Spray",           s:"30ml", R1:45,  R2:45,  R3:45,  T1:45,  T2:45,  T3:42.5,T4:42.5,T5:40,  stockStatus:"in_stock", hot:1},
  {id:79, c:"Sprays",   n:"Semax Spray",          s:"30ml", R1:43,  R2:43,  R3:43,  T1:43,  T2:43,  T3:40.5,T4:40.5,T5:38,  stockStatus:"in_stock", hot:0},
  {id:80, c:"Sprays",   n:"Selank Spray",         s:"30ml", R1:43,  R2:43,  R3:43,  T1:43,  T2:43,  T3:40.5,T4:40.5,T5:38,  stockStatus:"in_stock", hot:0},
  {id:81, c:"Sprays",   n:"PT-141 Spray",         s:"30ml", R1:45,  R2:45,  R3:45,  T1:45,  T2:45,  T3:42.5,T4:42.5,T5:40,  stockStatus:"in_stock", hot:0},
  {id:82, c:"Sprays",   n:"TB500 Spray",          s:"30ml", R1:45,  R2:45,  R3:45,  T1:45,  T2:45,  T3:42.5,T4:42.5,T5:40,  stockStatus:"in_stock", hot:0},
  {id:100,c:"Sprays",   n:"Dihexa Spray",         s:"30ml", R1:45,  R2:45,  R3:45,  T1:45,  T2:45,  T3:42.5,T4:42.5,T5:40,  stockStatus:"in_stock", hot:0},
  {id:101,c:"Sprays",   n:"MT-2 Spray",           s:"30ml", R1:45,  R2:45,  R3:45,  T1:45,  T2:45,  T3:42.5,T4:42.5,T5:40,  stockStatus:"in_stock", hot:0},
  {id:102,c:"Sprays",   n:"PT141/Oxytocin Spray", s:"30ml", R1:53,  R2:53,  R3:53,  T1:53,  T2:53,  T3:50.5,T4:50.5,T5:48,  stockStatus:"in_stock", hot:0},
  {id:103,c:"Sprays",   n:"Semax/Selank/Dihexa",  s:"30ml", R1:53,  R2:53,  R3:53,  T1:53,  T2:53,  T3:50.5,T4:50.5,T5:48,  stockStatus:"in_stock", hot:0},
  {id:127,c:"Sprays",   n:"Adamax Spray",         s:"10mg", R1:58,  R2:58,  R3:58,  T1:58,  T2:58,  T3:55.5,T4:55.5,T5:53,  stockStatus:"in_stock", hot:0},
  {id:128,c:"Sprays",   n:"Adamax Spray",         s:"40mg", R1:105, R2:105, R3:105, T1:105, T2:105, T3:102.5,T4:102.5,T5:100, stockStatus:"in_stock", hot:0},
  {id:83, c:"Topicals", n:"Repair Cream",         s:"50ml", R1:75,  R2:75,  R3:75,  T1:75,  T2:75,  T3:72.5,T4:72.5,T5:70,  stockStatus:"in_stock", hot:1},
  {id:84, c:"Topicals", n:"Smooth Cream",         s:"50ml", R1:78,  R2:78,  R3:78,  T1:78,  T2:78,  T3:75.5,T4:75.5,T5:73,  stockStatus:"in_stock", hot:0},
  {id:85, c:"Topicals", n:"Tan Cream",            s:"50ml", R1:68,  R2:68,  R3:68,  T1:68,  T2:68,  T3:65.5,T4:65.5,T5:63,  stockStatus:"in_stock", hot:0},
  {id:86, c:"Diluents", n:"Recon Water",           s:"10mL",
    CT1:14.99, CT2:12.99, CT3:10.99, CT4:9.99,
    customTierRanges:[{id:"CT1",min:3,max:4},{id:"CT2",min:5,max:9},{id:"CT3",min:10,max:19},{id:"CT4",min:20,max:null}],
    exemptFromLargeVolumeReview:true,
    stockStatus:"in_stock", hot:0},
  {id:87, c:"Capsules", n:"5 Amino 1MQ",          s:"60 ct",R1:80,  R2:80,  R3:78,  T1:76,  T2:74,  T3:72,  T4:70,  T5:68,  stockStatus:"in_stock", hot:0},
  {id:88, c:"Capsules", n:"BPC-157",              s:"60 ct",R1:70,  R2:70,  R3:70,  T1:65,  T2:65,  T3:65,  T4:65,  T5:65,  stockStatus:"in_stock", hot:0},
  {id:89, c:"Capsules", n:"Dihexa",               s:"60 ct",R1:70,  R2:70,  R3:70,  T1:65,  T2:65,  T3:65,  T4:65,  T5:65,  stockStatus:"in_stock", hot:0},
  {id:90, c:"Capsules", n:"GHK-Cu",               s:"60 ct",R1:70,  R2:70,  R3:70,  T1:65,  T2:65,  T3:65,  T4:65,  T5:65,  stockStatus:"in_stock", hot:0},
  {id:91, c:"Capsules", n:"GLP-1",                s:"60 ct",R1:130, R2:130, R3:128, T1:126, T2:124, T3:122, T4:120, T5:118, hot:0},
  {id:92, c:"Capsules", n:"GLP-2",                s:"60 ct",R1:90,  R2:90,  R3:88,  T1:86,  T2:84,  T3:82,  T4:80,  T5:78,  hot:0},
  {id:93, c:"Capsules", n:"Gut Restore",          s:"60 ct",R1:80,  R2:80,  R3:78,  T1:76,  T2:74,  T3:72,  T4:70,  T5:68,  stockStatus:"in_stock", hot:0},
  {id:94, c:"Capsules", n:"Repair & Fix",         s:"60 ct",R1:85,  R2:85,  R3:83,  T1:81,  T2:79,  T3:77,  T4:75,  T5:73,  stockStatus:"in_stock", hot:0},
  {id:95, c:"Capsules", n:"SLU-PP-332",           s:"60 ct",R1:70,  R2:70,  R3:70,  T1:65,  T2:65,  T3:65,  T4:65,  T5:65,  stockStatus:"in_stock", hot:0},
  {id:96, c:"Capsules", n:"TB-500",               s:"60 ct",R1:70,  R2:70,  R3:70,  T1:65,  T2:65,  T3:65,  T4:65,  T5:65,  stockStatus:"in_stock", hot:0},
];

function groupProducts(flat) {
  const map = new Map();
  for (const item of flat) {
    const key = item.n + "|||" + item.c;
    if (!map.has(key)) {
      map.set(key, {
        id: item.n.toLowerCase().replace(/[^a-z0-9]+/g,"-") + "-" + item.c.toLowerCase().replace(/[^a-z0-9]+/g,"-"),
        c: item.c,
        n: item.n,
        hot: item.hot,
        variants: [],
      });
    }
    const grp = map.get(key);
    if (item.hot === 1) grp.hot = 1;
    grp.variants.push({ id: item.id, s: item.s, R1:item.R1, R2:item.R2, R3:item.R3, T1:item.T1, T2:item.T2, T3:item.T3, T4:item.T4, T5:item.T5, CT1:item.CT1, CT2:item.CT2, CT3:item.CT3, CT4:item.CT4, customTierRanges: item.customTierRanges, exemptFromLargeVolumeReview: item.exemptFromLargeVolumeReview, stockStatus: item.stockStatus, customProductionAvailable: item.customProductionAvailable });
  }
  return Array.from(map.values());
}

const GROUPED = groupProducts(P);

// Recon Water is cross-listed into the Peptides and Bio Regulators tabs
// (see CROSS_LISTED_CATEGORIES), but its one product record sits far down
// the flat P array — filtering alone would bury it at the bottom of one of
// those two tabs. Reposition it at render time only (never mutates P or
// GROUPED), so it reads as prominent supporting inventory rather than a
// peptide or bio regulator itself, without duplicating or moving the
// underlying product record.
const RECON_WATER_PROMINENT_INDEX = 6;
function withReconWaterPositioned(rows, cat) {
  if (cat !== "Peptides" && cat !== "Bio Regulators") return rows;
  const idx = rows.findIndex(p => p.n === "Recon Water" && p.c === "Diluents");
  if (idx <= 0) return rows;
  const reordered = rows.slice();
  const [reconWater] = reordered.splice(idx, 1);
  reordered.splice(Math.min(RECON_WATER_PROMINENT_INDEX, reordered.length), 0, reconWater);
  return reordered;
}

function Hero({ setPage, onRequestQuote }) {
  return (
    <div className="hero-pad" style={{background:C.navy,padding:"88px 40px 72px",position:"relative",overflow:"hidden"}}>
      {/* Subtle flag-inspired vertical stripes — elegant, not patriotic */}
      <div style={{position:"absolute",top:0,right:0,bottom:0,width:"40%",pointerEvents:"none"}}>
        {[0,1,2,3,4,5,6,7,8,9,10,11,12].map(i=>(
          <div key={i} style={{position:"absolute",top:0,bottom:0,left:`${i*7.7}%`,width:"3.8%",background:i%2===0?"rgba(178,34,52,0.04)":"rgba(60,59,110,0.04)"}}/>
        ))}
      </div>
      <div style={{maxWidth:1240,margin:"0 auto",position:"relative"}} className="hero-grid">
        <div className="hero-copy">
          <div className="hero-kicker" style={{display:"inline-flex",alignItems:"flex-start",gap:10,marginBottom:22,padding:"8px 14px",border:"1px solid rgba(201,168,76,0.3)",background:"rgba(201,168,76,0.06)",maxWidth:"100%",boxSizing:"border-box"}}>
            <div style={{width:6,height:6,borderRadius:"50%",background:C.gold,flexShrink:0,marginTop:5}}/>
            <span>Wholesale Manufacturing Platform — Minimum 3 Units Per SKU</span>
          </div>
          <div style={{width:56,height:3,background:C.gold,marginBottom:22}}/>
          <h1 style={{fontSize:44,fontWeight:800,color:C.white,lineHeight:1.16,marginBottom:18,letterSpacing:-1.2,fontFamily:"Georgia,serif",maxWidth:620}}>
            American Peptide Manufacturing Built for<br/>
            <span style={{color:C.gold}}>Scalable Private Label Growth.</span>
          </h1>
          <p style={{fontSize:15,color:"rgba(255,255,255,0.55)",lineHeight:1.9,maxWidth:540,marginBottom:18,fontWeight:300}}>
            WholesaleUSPeptides.com provides batch-verified peptide manufacturing, white-label packaging, and fulfillment solutions for research organizations, wellness brands, and qualified distributors.
          </p>
          <p style={{fontSize:11,color:C.gold,letterSpacing:1,lineHeight:1.7,maxWidth:540,marginBottom:32,fontWeight:600,textTransform:"uppercase"}}>
            Minimum Order: 3 Units Per SKU &nbsp;·&nbsp; Quotes On Request &nbsp;·&nbsp; Batch-Specific COAs Available
          </p>
          <div style={{display:"flex",gap:12,marginBottom:40,flexWrap:"wrap"}}>
            <button onClick={onRequestQuote} style={{padding:"13px 30px",background:C.gold,border:"none",color:C.navy,fontSize:11,fontWeight:800,letterSpacing:2,textTransform:"uppercase",cursor:"pointer"}}>
              Request a Quote
            </button>
            <button onClick={()=>setPage("catalog")} style={{padding:"13px 28px",background:"transparent",border:"1px solid rgba(201,168,76,0.4)",color:C.gold,fontSize:11,fontWeight:700,letterSpacing:2,textTransform:"uppercase",cursor:"pointer"}}>
              View Product Catalog
            </button>
            <a href="/downloads/2026-wholesaleuspeptides-partner-catalog.pdf" download onClick={()=>trackEvent("catalog_download")} style={{padding:"13px 28px",background:"transparent",border:"1px solid rgba(255,255,255,0.25)",color:"rgba(255,255,255,0.85)",fontSize:11,fontWeight:700,letterSpacing:2,textTransform:"uppercase",cursor:"pointer",textDecoration:"none",display:"inline-flex",alignItems:"center"}}>
              Download Partner Catalog
            </a>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:0,borderTop:"1px solid rgba(201,168,76,0.15)",paddingTop:26}} className="hero-trust-row">
            {[
              "Made in USA",
              "Third-Party Tested",
              "Batch Traceable",
              "White Label Ready",
            ].map((t,i)=>(
              <div key={i} style={{display:"flex",alignItems:"center",gap:8,paddingRight:14,borderRight:i<3?"1px solid rgba(201,168,76,0.12)":"none",marginRight:i<3?14:0}}>
                <div style={{width:5,height:5,borderRadius:"50%",background:C.gold,flexShrink:0}}/>
                <div style={{fontSize:10,color:"rgba(255,255,255,0.55)",lineHeight:1.4}}>{t}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="hero-visual">
          <div className="hero-visual-glow"/>
          <div className="hero-visual-item hero-visual-cream">
            <MasterImage file="master-cream-pump" alt="Topical cream pump" sizes="(max-width: 900px) 28vw, 180px" className="hero-photo"/>
          </div>
          <div className="hero-visual-item hero-visual-spray">
            <MasterImage file="master-spray" alt="Nasal spray bottle" sizes="(max-width: 900px) 26vw, 160px" className="hero-photo"/>
          </div>
          <div className="hero-visual-item hero-visual-capsule">
            <MasterImage file="master-capsule" alt="Capsule bottle" sizes="(max-width: 900px) 30vw, 190px" className="hero-photo"/>
          </div>
          <div className="hero-visual-item hero-visual-vial">
            <MasterImage file="master-vial" alt="Research vial" sizes="(max-width: 900px) 42vw, 280px" priority className="hero-photo"/>
          </div>
        </div>
      </div>
    </div>
  );
}


// ── MASTER ASSET IMAGE SYSTEM ─────────────────────────────────────────────────
// Every product reuses one of four master container photos. Per-product
// identity (name / strength) is rendered as a text overlay, not baked into
// the image, so a single asset serves the entire category.
const MASTER_FILES = {
  Topicals: "master-cream-pump",
  Sprays: "master-spray",
  Capsules: "master-capsule",
};
const MASTER_FILE_DEFAULT = "master-vial";

function masterFileFor(cat) {
  return MASTER_FILES[cat] || MASTER_FILE_DEFAULT;
}

function masterSrc(file, width) {
  return `/images/master/${file}-${width}.webp`;
}

function masterAssetFor(cat) {
  return masterSrc(masterFileFor(cat), 480);
}

function MasterImage({ file, alt, sizes, priority = false, className, style }) {
  return (
    <img
      src={masterSrc(file, 800)}
      srcSet={`${masterSrc(file, 480)} 480w, ${masterSrc(file, 800)} 800w, ${masterSrc(file, 1200)} 1200w`}
      sizes={sizes}
      alt={alt}
      width={1200}
      height={1200}
      className={className}
      style={style}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      onError={(e) => {
        const img = e.currentTarget;
        if (img.dataset.fallback === "1") {
          img.style.display = "none";
          return;
        }
        img.dataset.fallback = "1";
        img.srcset = "";
        img.src = `/images/master/${file}.png`;
      }}
    />
  );
}

function ProductVisual({ name, strength, cat }) {
  const file = masterFileFor(cat);
  const alt = strength ? `${name}, ${strength}` : name;
  return (
    <div className="product-visual">
      <MasterImage
        file={file}
        alt={alt}
        sizes="(max-width: 600px) 92vw, (max-width: 1100px) 45vw, 320px"
        className="product-img"
      />
      <div className="product-label-overlay">
        <div className="product-label-name">{name}</div>
        {strength && <div className="product-label-strength">{strength}</div>}
      </div>
    </div>
  );
}




// The quantity at which the sub-10 surcharge stops applying — a boundary in
// the existing surcharge logic, included so the hint below can surface it.
const SURCHARGE_END_QTY = 10;

// Presentation-only helper: the smallest quantity above the one currently
// selected at which this variant's unit price actually drops. Used for the
// "volume pricing available at N+ units" hint, so the card points at a real
// break instead of asserting a blanket "10+ units" — which would be wrong
// for sprays, creams, and capsules, where the 3-9 price already equals the
// 10-unit price and the first real discount lands much later. Reads the
// existing pricing functions only; no pricing math is defined here.
function nextVolumeBreak(variant, qty, cat) {
  const current = unitPriceFor(variant, qty, cat);
  if (!hasPrice(current)) return null;
  const candidates = variant.customTierRanges
    ? variant.customTierRanges.map(b => b.min)
    : [5, SURCHARGE_END_QTY, ...TIERS.map(t => t.min)];
  return candidates
    .filter(q => q > qty)
    .sort((a, b) => a - b)
    .find(q => {
      const p = unitPriceFor(variant, q, cat);
      return hasPrice(p) && p < current;
    }) || null;
}

// ── PRODUCT CARD ──────────────────────────────────────────────────────────────
function ProdCard({ p, onAdd, onOpenCart, partnerUnlocked, onUnlockClick, onRequestConsultation, onRequestAvailability }) {
  const [hov, setHov] = useState(false);
  const [varIdx, setVarIdx] = useState(() => {
    const idx = p.variants.findIndex(v => fulfillmentStatus(v) === "in_stock");
    return idx === -1 ? 0 : idx;
  });
  const [qty, setQty] = useState(DEFAULT_MIN_QTY);
  const variant = p.variants[varIdx];
  const fState = fulfillmentState(variant, qty);
  const meta = FULFILLMENT_META[fState];
  const t = resolveTier(variant, qty);
  const price = unitPriceFor(variant, qty, p.c) || 0;
  const volumeBreak = nextVolumeBreak(variant, qty, p.c);
  const showPricing = fState === "in_stock" || fState === "large_volume" || fState === "unspecified";
  return (
    <div onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)}
      style={{background:C.white,border:"1px solid "+(hov?C.gold:C.mist),display:"flex",flexDirection:"column",transition:"all 0.25s ease",boxShadow:hov?"0 12px 32px rgba(5,17,31,0.16)":"0 2px 8px rgba(5,17,31,0.04)",transform:hov?"translateY(-4px)":"translateY(0)"}}>
      <div style={{position:"relative",flexShrink:0,transform:hov?"scale(1.03)":"scale(1)",transition:"transform 0.35s ease",overflow:"hidden"}}>
        <ProductVisual name={p.n} strength={variant.s} cat={p.c}/>
        {p.hot===1 && <div style={{position:"absolute",top:9,left:9,background:C.navy,color:C.gold,fontSize:8,fontWeight:700,letterSpacing:2,textTransform:"uppercase",padding:"3px 8px",zIndex:2}}>Top Seller</div>}
        <div style={{position:"absolute",top:0,left:0,right:0,height:2,background:C.gold,zIndex:2}}/>
      </div>
      <div style={{padding:"22px 20px 26px",flex:1,display:"flex",flexDirection:"column"}}>
        <div style={{fontSize:8,letterSpacing:2.5,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:10}}>{displayCategory(p)}</div>
        <div style={{fontSize:16,fontWeight:700,color:C.navy,marginBottom:14,fontFamily:"Georgia,serif",lineHeight:1.3}}>{p.n}</div>
        {p.variants.length > 1 && (
          <div style={{display:"flex",gap:5,flexWrap:"wrap",marginBottom:14}}>
            {p.variants.map((v,i)=>{
              const vStatus = fulfillmentStatus(v);
              const selected = i===varIdx;
              if (vStatus === "unavailable") {
                return (
                  <button key={v.id} onClick={()=>setVarIdx(i)} className="btn-polish"
                    style={{padding:"3px 9px",fontSize:10,fontWeight:600,cursor:"pointer",border:"1px solid "+(selected?C.navy:C.mist),background:selected?C.navy:"transparent",color:selected?C.white:C.stone,transition:"all 0.15s"}}>
                    {v.s} ×
                  </button>
                );
              }
              const isInStock = vStatus === "in_stock";
              return (
                <button key={v.id} onClick={()=>setVarIdx(i)} className="btn-polish"
                  style={{padding:"3px 9px 4px",fontSize:10,fontWeight:600,cursor:"pointer",display:"flex",flexDirection:"column",alignItems:"center",gap:1,border:"1px solid "+(selected?(isInStock?C.navy:C.gold):C.mist),background:selected&&isInStock?C.navy:"transparent",color:selected&&isInStock?C.white:C.stone,transition:"all 0.15s"}}>
                  <span>{v.s}</span>
                  <span style={{fontSize:6.5,fontWeight:700,letterSpacing:0.6,textTransform:"uppercase",color:selected&&isInStock?"rgba(255,255,255,0.65)":(isInStock?C.green:C.gold)}}>
                    {vStatus === "in_stock" ? "In Stock" : vStatus === "unspecified" ? "Confirm" : vStatus === "unavailable" ? "Unavailable" : "Custom"}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {p.variants.length === 1 && (
          <div style={{fontSize:11,color:C.stone,marginBottom:14}}>{variant.s}</div>
        )}
        <div style={{marginBottom:14}}>
          <span style={{display:"inline-block",padding:"3px 9px",fontSize:8,fontWeight:700,letterSpacing:1.5,textTransform:"uppercase",...BADGE_STYLE[fState]}}>{meta.badge}</span>
        </div>
        {showPricing && (partnerUnlocked ? (
          <div style={{marginBottom:14}}>
            <div style={{fontSize:8,letterSpacing:1.5,color:C.stone,textTransform:"uppercase",fontWeight:700,marginBottom:6}}>Partner Pricing Unlocked</div>
            <div style={{fontSize:11,color:C.stone,lineHeight:1.6}}>Pricing is calculated automatically for the quantity you select below.</div>
          </div>
        ) : (
          <div style={{marginBottom:14}}>
            {hasPrice(price) ? (
              <>
                {/* The headline price is always the real price for the
                    quantity currently selected — never a lower volume
                    price the buyer has not qualified for. */}
                <div style={{display:"flex",alignItems:"baseline",gap:6,marginBottom:volumeBreak?3:9}}>
                  <div style={{fontSize:8,letterSpacing:1.5,color:C.stone,textTransform:"uppercase",fontWeight:700}}>Your Price</div>
                  <div style={{fontSize:15,fontWeight:800,color:C.navy}}>{fmt(price)}</div>
                  <div style={{fontSize:9,color:C.stone}}>/unit at {qty} units</div>
                </div>
                {volumeBreak && (
                  <div style={{fontSize:9,color:C.stone,marginBottom:9}}>
                    Next volume discount at {volumeBreak}+ units
                  </div>
                )}
              </>
            ) : (
              <div style={{fontSize:12,fontWeight:700,color:C.navy,marginBottom:9}}>{NO_PRICE_LABEL}</div>
            )}
            <button onClick={onUnlockClick} className="btn-polish" style={{width:"100%",padding:"8px 0",background:"transparent",border:"1px solid "+C.gold,color:C.navy,fontSize:9,fontWeight:700,letterSpacing:1.5,textTransform:"uppercase",cursor:"pointer"}}>
              Unlock Partner Pricing
            </button>
          </div>
        ))}
        {fState === "custom_production" ? (
          <div style={{background:C.navy,border:"1px solid "+C.gold,padding:"14px",marginBottom:16}}>
            <div style={{fontSize:8,letterSpacing:1.5,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:6}}>Custom Production</div>
            <div style={{fontSize:14,fontWeight:800,color:C.white,marginBottom:8}}>100 Unit Minimum</div>
            <p style={{fontSize:10,color:"rgba(255,255,255,0.55)",lineHeight:1.6,marginBottom:10}}>{meta.message}</p>
            <div style={{display:"flex",flexDirection:"column",gap:5}}>
              {[
                ["Production Lead Time","10–14 business days"],
                ["Deposit","50% required to begin production"],
                ["Balance","Remaining 50% due upon completion, prior to shipping"],
                ["Shipping","2–3 business days after final payment"],
                ["Testing","Optional third-party laboratory testing available"],
              ].map(([k,v])=>(
                <div key={k} style={{fontSize:9.5,lineHeight:1.5}}>
                  <span style={{color:C.gold,fontWeight:700,textTransform:"uppercase",letterSpacing:0.4}}>{k}: </span>
                  <span style={{color:"rgba(255,255,255,0.72)"}}>{v}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div style={{background:C.off,padding:"12px 14px",marginBottom:16,border:"1px solid "+C.mist}}>
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:4}}>
              <div style={{fontSize:8,color:C.stone,letterSpacing:1,textTransform:"uppercase",fontWeight:700}}>Units</div>
              <input aria-label="Quantity" type="number" min={DEFAULT_MIN_QTY} value={qty} onChange={e=>setQty(Math.max(DEFAULT_MIN_QTY,parseInt(e.target.value)||DEFAULT_MIN_QTY))}
                style={{width:52,padding:"3px 6px",border:"1px solid "+C.mist,background:C.white,fontSize:11,color:C.navy,outline:"none",textAlign:"center"}}/>
            </div>
            {fState === "in_stock" ? (
              hasPrice(price) ? (
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline"}}>
                  <div style={{fontSize:9,color:C.stone}}>{fmt(price)}/unit</div>
                  <div style={{fontSize:13,fontWeight:800,color:C.navy}}>{fmt(price*qty)}</div>
                </div>
              ) : (
                <div style={{fontSize:11,fontWeight:700,color:C.stone}}>{NO_PRICE_LABEL}</div>
              )
            ) : (
              <div style={{fontSize:10.5,color:C.stone,lineHeight:1.6}}>{meta.message}</div>
            )}
          </div>
        )}
        <div style={{display:"flex",flexDirection:"column",gap:6,marginBottom:18}}>
          {(fState === "in_stock" || fState === "large_volume"
            ? [`Min. Order: ${DEFAULT_MIN_QTY} Units`,"COA Available"]
            : fState === "custom_production"
            ? ["Third-Party Testing Available"]
            : ["COA Available"]
          ).map(f=>(
            <div key={f} style={{display:"flex",gap:7,alignItems:"center"}}>
              <div style={{width:4,height:4,borderRadius:"50%",background:C.green,flexShrink:0}}/>
              <div style={{fontSize:10,color:C.stone}}>{f}</div>
            </div>
          ))}
        </div>
        <div style={{marginBottom:16}}>
          <div style={{fontSize:8,letterSpacing:2,color:C.stone,textTransform:"uppercase",fontWeight:700,marginBottom:8}}>Manufacturing Standards</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:5}}>
            {(fState === "custom_production"
              ? ["Manufactured in USA","Testing Available","White Label Available","Compounded to Order"]
              : ["Manufactured in USA","Third Party Tested","White Label Available","Batch Verified"]
            ).map((b,i)=>(
              <div key={i} style={{display:"flex",alignItems:"center",gap:5,padding:"5px 7px",background:C.off,border:"1px solid "+C.mist}}>
                <span style={{width:4,height:4,borderRadius:"50%",background:C.gold,flexShrink:0}}/>
                <span style={{fontSize:8,fontWeight:700,color:C.navy,textTransform:"uppercase",letterSpacing:0.2,lineHeight:1.3}}>{b}</span>
              </div>
            ))}
          </div>
        </div>
        <div style={{background:C.off,border:"1px solid "+C.mist,padding:"10px 12px",marginBottom:12}}>
          <div style={{fontSize:9,fontWeight:700,color:C.navy,textTransform:"uppercase",letterSpacing:1.5,marginBottom:5}}>Qualified Business Buyers Only</div>
          <div style={{fontSize:9.5,color:C.stone,lineHeight:1.6}}>Supplied to wellness brands, research organizations, distribution partners, and private label brands.</div>
        </div>
        {fState === "in_stock" && (
          <button onClick={()=>onAdd(p,variant,qty,t)} className="btn-polish" style={{padding:"9px 0",background:hov?C.navy:"transparent",border:"1px solid "+C.navy,color:hov?C.white:C.navy,fontSize:10,fontWeight:700,letterSpacing:1.5,textTransform:"uppercase",cursor:"pointer",transition:"all 0.25s ease"}}>
            Add to Order
          </button>
        )}
        {fState === "large_volume" && (
          <button onClick={()=>onRequestConsultation(fState, {productName:p.n, strength:variant.s, qty, variant})} className="btn-polish" style={{padding:"9px 0",background:C.navy,border:"1px solid "+C.navy,color:C.gold,fontSize:10,fontWeight:700,letterSpacing:1.5,textTransform:"uppercase",cursor:"pointer",transition:"all 0.25s ease"}}>
            {meta.cta}
          </button>
        )}
        {fState === "custom_production" && (
          <button onClick={()=>onRequestConsultation(fState, {productName:p.n, strength:variant.s, qty: CUSTOM_PRODUCTION_MIN_QTY, variant})} className="btn-polish" style={{padding:"9px 0",background:C.navy,border:"1px solid "+C.navy,color:C.gold,fontSize:10,fontWeight:700,letterSpacing:1.5,textTransform:"uppercase",cursor:"pointer",transition:"all 0.25s ease"}}>
            {meta.cta}
          </button>
        )}
        {fState === "unavailable" && (
          <button disabled className="btn-polish" style={{padding:"9px 0",background:C.off,border:"1px solid "+C.mist,color:C.stone,fontSize:10,fontWeight:700,letterSpacing:1.5,textTransform:"uppercase",cursor:"not-allowed"}}>
            Currently Unavailable
          </button>
        )}
        {fState === "unspecified" && (
          <button onClick={()=>onRequestAvailability && onRequestAvailability(p, variant)} className="btn-polish" style={{padding:"9px 0",background:C.navy,border:"1px solid "+C.navy,color:C.gold,fontSize:10,fontWeight:700,letterSpacing:1.5,textTransform:"uppercase",cursor:"pointer"}}>
            {meta.cta}
          </button>
        )}
      </div>
    </div>
  );
}

// ── CATALOG PAGE ──────────────────────────────────────────────────────────────
function Catalog({ addToCart, openCart, partnerUnlocked, onUnlockClick, initialCategory, onRequestConsultation, onRequestAvailability }) {
  const [cat, setCat] = useState(initialCategory || "All");
  // initialCategory only seeds state on mount, which is all the homepage
  // quick-link cards ever needed (they only reach this page from "home",
  // so Catalog always mounts fresh). The header's All Products menu is
  // reachable from every page, including this one — selecting a category
  // while already on /catalog doesn't remount Catalog, so without this
  // resync it silently did nothing. Scoped to initialCategory itself, so
  // it never fires from the in-page pill row's own setCat calls.
  useEffect(() => {
    setCat(initialCategory || "All");
  }, [initialCategory]);
  const [srch, setSrch] = useState("");
  const [toast, setToast] = useState("");
  const rows = withReconWaterPositioned(GROUPED.filter(p=>matchesCatalogFilter(p,cat)&&(!srch||p.n.toLowerCase().includes(srch.toLowerCase())||displayCategory(p).toLowerCase().includes(srch.toLowerCase())||p.variants.some(v=>v.s.toLowerCase().includes(srch.toLowerCase())))), cat);
  const add = (p,variant,qty,tier) => {
    if (addToCart) addToCart(p,variant,qty,tier);
    setToast(p.n);
    setTimeout(()=>setToast(""),2200);
  };
  return (
    <div style={{background:C.off,minHeight:"100vh"}}>
      {toast && <div style={{position:"fixed",bottom:24,left:"50%",transform:"translateX(-50%)",background:C.navy,color:C.white,padding:"10px 20px",fontSize:11,fontWeight:600,zIndex:999,whiteSpace:"nowrap",border:"1px solid "+C.gold}}>Added to Order: {toast}</div>}
      <div style={{background:C.navy,padding:"40px 40px 32px",borderBottom:"1px solid rgba(201,168,76,0.15)"}}>
        <div style={{maxWidth:1280,margin:"0 auto"}}>
          <div style={{fontSize:9,letterSpacing:4,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:10}}>Wholesale Catalog</div>
          <h1 style={{fontSize:32,fontWeight:800,lineHeight:1.18,color:C.white,fontFamily:"Georgia,serif",marginBottom:8}}>Research Compound Catalog</h1>
          <p style={{fontSize:11,color:"rgba(255,255,255,0.4)",lineHeight:1.7}}>American Manufacturing — Independent Testing Per Lot — Minimum 3 Units Per SKU</p>
        </div>
      </div>
      <div style={{maxWidth:1400,margin:"0 auto",padding:"24px 40px 72px"}}>
        <div style={{background:"#EDE9DF",border:"1px solid "+C.mist,padding:"9px 14px",marginBottom:16,fontSize:10,color:"#6B5E4A",lineHeight:1.7}}>
          <strong style={{color:C.red}}>RUO ONLY.</strong> All compounds are intended solely for laboratory research use — not for human or veterinary use, consumption, diagnosis, treatment, or therapeutic application. Not FDA approved.
        </div>
        <div style={{display:"flex",gap:5,flexWrap:"wrap",marginBottom:9,alignItems:"center"}}>
          {CATS.map(c=>(
            <button key={c} onClick={()=>setCat(c)} className="btn-polish" style={{padding:"5px 12px",fontSize:10,fontWeight:600,cursor:"pointer",border:"1px solid "+(cat===c?C.navy:C.mist),background:cat===c?C.navy:"transparent",color:cat===c?C.white:C.stone,transition:"all 0.15s"}}>
              {c}
            </button>
          ))}
          <input aria-label="Search catalog" placeholder="Search..." value={srch} onChange={e=>setSrch(e.target.value)}
            style={{marginLeft:"auto",padding:"5px 12px",border:"1px solid "+C.mist,fontSize:11,outline:"none",background:C.white,color:C.navy,minWidth:170}}/>
        </div>
        <div style={{fontSize:10,color:C.stone,marginBottom:16}}>{rows.length} compounds — enter quantity, pricing is calculated automatically</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(280px,1fr))",gap:1,background:C.mist}}>
          {rows.map(p=><ProdCard key={p.id} p={p} onAdd={add} onOpenCart={openCart} partnerUnlocked={partnerUnlocked} onUnlockClick={onUnlockClick} onRequestConsultation={onRequestConsultation} onRequestAvailability={onRequestAvailability}/>)}
        </div>
      </div>
    </div>
  );
}


function PartnerCard({ title, items }) {
  const [hov, setHov] = useState(false);
  return (
    <div onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)}
      style={{background:C.white,border:"1px solid "+(hov?C.gold:C.mist),padding:"32px 26px",textAlign:"center",transition:"all 0.25s ease",transform:hov?"translateY(-6px)":"translateY(0)",boxShadow:hov?"0 16px 34px rgba(5,17,31,0.16)":"0 6px 18px rgba(5,17,31,0.06)"}}>
      <div style={{width:28,height:2,background:C.gold,margin:"0 auto 16px"}}/>
      <div style={{fontSize:13,fontWeight:700,color:C.navy,fontFamily:"Georgia,serif",marginBottom:16,letterSpacing:2,textTransform:"uppercase"}}>{title}</div>
      <div style={{display:"flex",flexDirection:"column",gap:8}}>
        {items.map(it=>(
          <div key={it} style={{display:"flex",gap:7,alignItems:"center",justifyContent:"center"}}>
            <div style={{width:4,height:4,borderRadius:"50%",background:C.gold,flexShrink:0}}/>
            <div style={{fontSize:11,color:C.stone}}>{it}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── WHY PARTNERS CHOOSE US ──────────────────────────────────────────────────
function WhyPartners() {
  const cards = [
    {title:"Manufacturing", items:["U.S. Lyophilization & Compounding","Made in USA","White Label Support"]},
    {title:"Quality",       items:["Third-Party Tested","COA Available","Batch Traceable"]},
    {title:"Fulfillment",   items:["Inventory Management","Packaging Support","Nationwide Shipping"]},
    {title:"Partnership",   items:["Dedicated Account Support","Bulk Pricing","Custom Solutions"]},
  ];
  return (
    <div style={{background:C.off,padding:"68px 40px"}}>
      <div style={{maxWidth:1280,margin:"0 auto"}}>
        <div style={{textAlign:"center",marginBottom:44}}>
          <div style={{fontSize:9,letterSpacing:4,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:12}}>Manufacturing & Fulfillment</div>
          <h2 style={{fontSize:32,fontWeight:700,color:C.navy,fontFamily:"Georgia,serif",letterSpacing:-0.5,marginBottom:14}}>Built For Long-Term Manufacturing Partnerships.</h2>
          <p style={{fontSize:14,color:C.stone,lineHeight:1.8,maxWidth:620,margin:"0 auto"}}>Manufacturing, testing, fulfillment, and white-label packaging in one place.</p>
        </div>
        <div className="why-partners-grid">
          {cards.map((c,i)=><PartnerCard key={i} {...c}/>)}
        </div>
      </div>
    </div>
  );
}

// ── WHO WE SERVE ──────────────────────────────────────────────────────────────
function WhoWeServe() {
  const served = ["Research Organizations","Distribution Partners","Professional Organizations","Qualified Businesses","Wellness Brands","Private Label Brands","National Distributors"];
  return (
    <div className="home-section-pad" style={{background:C.white,padding:"84px 40px"}}>
      <div style={{maxWidth:1400,margin:"0 auto"}}>
        <div style={{textAlign:"center",marginBottom:44}}>
          <div style={{fontSize:9,letterSpacing:4,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:14}}>Who We Serve</div>
          <h2 style={{fontSize:36,fontWeight:800,lineHeight:1.18,color:C.navy,fontFamily:"Georgia,serif",letterSpacing:-0.5,marginBottom:12}}>Trusted by Distribution Partners &amp; Private-Label Brands</h2>
        </div>
        <div className="home-serve-grid" style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:1,background:C.mist}}>
          {served.map((label,i)=>(
            <div key={i} style={{background:C.white,padding:"30px 26px",textAlign:"center"}}>
              <div style={{width:26,height:3,background:C.gold,margin:"0 auto 16px"}}/>
              <div style={{fontSize:13,fontWeight:700,color:C.navy,letterSpacing:0.2,lineHeight:1.35}}>{label}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── UNLOCK PARTNER PRICING CTA ────────────────────────────────────────────────
function UnlockPartnerCTA({ partnerUnlocked, onUnlockClick, setPage }) {
  return (
    <div className="home-section-pad" style={{background:C.navy,padding:"84px 40px",borderTop:"1px solid rgba(201,168,76,0.15)"}}>
      <div style={{maxWidth:680,margin:"0 auto",textAlign:"center"}}>
        <div style={{fontSize:9,letterSpacing:4,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:14}}>Partner Access</div>
        <h2 style={{fontSize:32,fontWeight:800,lineHeight:1.18,color:C.white,fontFamily:"Georgia,serif",letterSpacing:-0.5,marginBottom:16}}>Unlock Partner Pricing &amp; Resources</h2>
        <p style={{fontSize:14,color:"rgba(255,255,255,0.55)",lineHeight:1.85,maxWidth:520,margin:"0 auto 32px"}}>
          Register for partner access to view volume pricing, downloadable catalogs, white-label resources, and manufacturing documentation.
        </p>
        <div style={{display:"flex",gap:12,justifyContent:"center",flexWrap:"wrap"}}>
          {partnerUnlocked ? (
            <button onClick={()=>setPage("catalog")} className="btn-polish" style={{padding:"15px 38px",background:C.gold,border:"none",color:C.navy,fontSize:11,fontWeight:800,letterSpacing:2,textTransform:"uppercase",cursor:"pointer"}}>
              View Wholesale Catalog
            </button>
          ) : (
            <button onClick={onUnlockClick} className="btn-polish" style={{padding:"15px 38px",background:C.gold,border:"none",color:C.navy,fontSize:11,fontWeight:800,letterSpacing:2,textTransform:"uppercase",cursor:"pointer"}}>
              Unlock Partner Access
            </button>
          )}
          <a href="/downloads/2026-wholesaleuspeptides-partner-catalog.pdf" download onClick={()=>trackEvent("catalog_download")} style={{padding:"15px 38px",background:"transparent",border:"1px solid rgba(255,255,255,0.25)",color:"rgba(255,255,255,0.85)",fontSize:11,fontWeight:700,letterSpacing:2,textTransform:"uppercase",cursor:"pointer",textDecoration:"none",display:"inline-flex",alignItems:"center"}}>
            Download Partner Catalog
          </a>
        </div>
      </div>
    </div>
  );
}

// ── STATS STRIP ──────────────────────────────────────────────────────────────
function StatsStrip() {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); obs.disconnect(); }
    }, { threshold: 0.2 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const stats = ["10 Unit Minimums","126+ Product Configurations","Quotes On Request","Batch Traceability"];
  return (
    <div ref={ref} style={{background:C.navy,padding:"64px 40px"}}>
      <div style={{maxWidth:1400,margin:"0 auto",display:"grid",gridTemplateColumns:"repeat(4,1fr)"}} className="stats-strip-grid">
        {stats.map((s,i)=>(
          <div key={i} style={{textAlign:"center",padding:"0 24px",borderRight:i<3?"1px solid rgba(201,168,76,0.18)":"none",opacity:visible?1:0,transform:visible?"translateY(0)":"translateY(18px)",transition:`opacity 0.6s ease ${i*0.1}s, transform 0.6s ease ${i*0.1}s`}} className="stats-strip-item">
            <div style={{fontSize:28,fontWeight:800,color:C.gold,fontFamily:"Georgia,serif",letterSpacing:-0.3,lineHeight:1.3}} className="stats-strip-num">{s}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── INDEPENDENT LABORATORY TESTING ────────────────────────────────────────────
// Concise, factual callout of the four testing areas every applicable
// production lot is tested for. Deliberately does not restate specific test
// methods (HPLC/LAL/ICP-MS) or thresholds — those already live in the
// Standards and Batch Verification pages; this is the at-a-glance summary.
function LabTestingSection() {
  const items = ["Purity", "Heavy Metals", "Endotoxins", "Sterility"];
  return (
    <div style={{background:C.white,padding:"56px 40px",borderBottom:"1px solid "+C.mist}}>
      <div style={{maxWidth:1280,margin:"0 auto",textAlign:"center"}}>
        <div style={{fontSize:9,letterSpacing:4,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:12}}>Quality Assurance</div>
        <h2 style={{fontSize:28,fontWeight:800,lineHeight:1.2,color:C.navy,fontFamily:"Georgia,serif",letterSpacing:-0.3,marginBottom:10}}>Independent Laboratory Testing</h2>
        <p style={{fontSize:13,color:C.stone,lineHeight:1.8,maxWidth:520,margin:"0 auto 24px"}}>
          Testing includes purity, heavy metals, endotoxins, and sterility.
        </p>
        <div style={{display:"flex",justifyContent:"center",gap:10,flexWrap:"wrap"}}>
          {items.map(it=>(
            <div key={it} style={{padding:"8px 20px",border:"1px solid "+C.mist,fontSize:11,fontWeight:700,color:C.navy,letterSpacing:0.5}}>{it}</div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SpaLink({ href, onNavigate, style, children, ...rest }) {
  return (
    <a
      href={href}
      style={{ textDecoration: "none", ...style }}
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        onNavigate();
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

// ── FOOTER ──────────────────────────────────────────────────────────────────
function Footer({ setPage }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); obs.disconnect(); }
    }, { threshold: 0.15 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const nav = [
    {label:"Catalog",           id:"catalog"},
    {label:"White Label",       id:"wl"},
    {label:"Standards",         id:"about"},
    {label:"Batch Verification",id:"coa"},
  ];
  const legal = [
    {label:"Privacy Policy",    id:"privacy"},
    {label:"Terms of Service",  id:"terms"},
    {label:"Disclaimer",        id:"disclaimer"},
    {label:"Cookie Policy",     id:"cookies"},
  ];
  return (
    <footer ref={ref} style={{background:C.navy,borderTop:"1px solid "+C.gold,padding:"56px 40px 28px",opacity:visible?1:0,transform:visible?"translateY(0)":"translateY(20px)",transition:"opacity 0.7s ease, transform 0.7s ease"}}>
      <div style={{maxWidth:1400,margin:"0 auto"}}>
        <div style={{display:"grid",gridTemplateColumns:"1.4fr 1fr 1fr 1fr 1fr",gap:40,marginBottom:36}} className="footer-grid">
          <div>
            <div style={{fontSize:15,fontWeight:800,color:C.white,fontFamily:"Georgia,serif",marginBottom:10}}>WholesaleUSPeptides.com</div>
            <p style={{fontSize:13,color:"rgba(255,255,255,0.78)",lineHeight:1.7,maxWidth:280,marginBottom:14}}>American peptide manufacturing and white-label solutions for qualified partners.</p>
            <div style={{fontSize:13,color:"rgba(255,255,255,0.86)",lineHeight:1.8}}>
              <a href={`mailto:${SALES_EMAIL}`} style={{color:"inherit"}}>{SALES_EMAIL}</a><br/>
              <a href={`tel:${SALES_PHONE_TEL}`} style={{color:"inherit"}}>{SALES_PHONE}</a>
            </div>
          </div>
          <div>
            <div style={{fontSize:11,letterSpacing:2,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:16}}>Navigation</div>
            {nav.map(({label,id})=>(
              <SpaLink key={label} href={PAGES[id].path} onNavigate={()=>setPage(id)} className="footer-link" style={{fontSize:14,marginBottom:11,display:"block"}}>{label}</SpaLink>
            ))}
          </div>
          <div>
            <div style={{fontSize:11,letterSpacing:2,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:16}}>Company</div>
            <SpaLink href="/catalog" onNavigate={()=>setPage("catalog")} className="footer-link" style={{fontSize:14,marginBottom:11,display:"block"}}>Request Pricing</SpaLink>
            <SpaLink href="/contact" onNavigate={()=>setPage("contact")} className="footer-link" style={{fontSize:14,marginBottom:11,display:"block"}}>Contact</SpaLink>
          </div>
          <div>
            <div style={{fontSize:9,letterSpacing:3,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:16,opacity:0.85}}>Resources</div>
            <a href="/downloads/2026-wholesaleuspeptides-partner-catalog.pdf" download onClick={()=>trackEvent("catalog_download")} className="footer-link" style={{fontSize:12,marginBottom:11,cursor:"pointer",display:"block",textDecoration:"none"}}>Download Partner Catalog</a>
          </div>
          <div>
            <div style={{fontSize:9,letterSpacing:3,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:16,opacity:0.85}}>Legal</div>
            {legal.map(({label,id})=>(
              <SpaLink key={label} href={PAGES[id].path} onNavigate={()=>setPage(id)} className="footer-link" style={{fontSize:14,marginBottom:11,display:"block"}}>{label}</SpaLink>
            ))}
          </div>
        </div>
        <div style={{display:"flex",gap:8,alignItems:"flex-start",maxWidth:700,marginBottom:28}}>
          <div style={{color:C.gold,fontSize:9,marginTop:3,flexShrink:0,lineHeight:1}}>◆</div>
          <div style={{fontSize:10,color:"rgba(255,255,255,0.8)",lineHeight:1.8}}>WholesaleUSPeptides supports wellness brands, distribution partners, research organizations, and private-label brands. All orders are subject to internal review prior to fulfillment. Product availability, inventory, and compliance requirements are verified before processing.</div>
        </div>
        <div style={{borderTop:"1px solid rgba(255,255,255,0.06)",paddingTop:18}}>
          <div style={{fontSize:12,color:"rgba(255,255,255,0.78)",lineHeight:1.7,marginBottom:9}}>
            All products are Research Use Only (RUO). Not approved by the U.S. FDA. Not for human or veterinary use. Purchasers must be qualified wholesale professionals aged 18+ and are responsible for regulatory compliance in their jurisdiction.
          </div>
          <div style={{fontSize:10,color:"rgba(255,255,255,0.3)",letterSpacing:0.3}}>© 2026 WholesaleUSPeptides.com</div>
        </div>
      </div>
    </footer>
  );
}

// ── PERSISTENT "REQUEST A QUOTE" CTA ─────────────────────────────────────────
function PersistentQuoteCTA({ onClick }) {
  return (
    <>
      <button onClick={onClick} className="quote-fab btn-polish" style={{position:"fixed",bottom:28,right:28,zIndex:700,padding:"15px 26px",background:C.gold,border:"none",color:C.navy,fontSize:11,fontWeight:800,letterSpacing:2,textTransform:"uppercase",cursor:"pointer",boxShadow:"0 10px 28px rgba(0,0,0,0.35)"}}>
        Request a Quote
      </button>
      <div className="quote-bar" style={{position:"fixed",bottom:0,left:0,right:0,zIndex:700,background:C.navy,borderTop:"1px solid "+C.gold,padding:"12px 16px"}}>
        <button onClick={onClick} style={{width:"100%",padding:"14px 0",background:C.gold,border:"none",color:C.navy,fontSize:12,fontWeight:800,letterSpacing:2,textTransform:"uppercase",cursor:"pointer"}}>
          Request a Quote
        </button>
      </div>
    </>
  );
}

// Whole-card clickable link from a homepage category into the catalog,
// pre-filtered via goToCatalogCategory. Visually consistent with the
// existing PartnerCard hover treatment (white background, gold border +
// lift on hover) rather than any new styling.
//
// The CTA below is a plain div, not a <button>: the card itself is the
// single interactive element, so nesting a real button inside it would
// give screen readers two overlapping controls for one action. It is
// styled as a solid filled block (see .cat-quicklink-cta) so it reads as
// a tappable button on touch devices, where hover states never fire.
function CategoryQuickLinkCard({ label, desc, cta, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <div
      className="cat-quicklink"
      role="button" tabIndex={0}
      onClick={onClick}
      onKeyDown={(e)=>{ if (e.key==="Enter"||e.key===" ") { e.preventDefault(); onClick(); } }}
      onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)}
      style={{background:C.white,padding:"26px 22px",cursor:"pointer",display:"flex",flexDirection:"column",height:"100%",boxSizing:"border-box",border:"1px solid "+(hov?C.gold:"transparent"),boxShadow:hov?"0 12px 28px rgba(5,17,31,0.14)":"none",transform:hov?"translateY(-3px)":"translateY(0)",transition:"all 0.2s ease"}}>
      <div style={{width:22,height:2,background:C.gold,marginBottom:14}}/>
      <div style={{fontSize:13,fontWeight:700,color:C.navy,marginBottom:8,lineHeight:1.35}}>{label}</div>
      {/* flex:1 keeps every card's CTA aligned to the same baseline
          regardless of how many lines the description runs to. */}
      <div style={{fontSize:11,color:C.stone,lineHeight:1.7,flex:1}}>{desc}</div>
      <div className="cat-quicklink-cta" style={{background:hov?C.gold:C.navy,color:hov?C.navy:C.white,borderColor:hov?C.gold:C.navy}}>
        <span>{cta}</span>
        <span aria-hidden="true">→</span>
      </div>
    </div>
  );
}

function HomeSections({ setPage, goToCatalogCategory }) {
  const cats = [
    {label:"Peptides",                     desc:"BPC-157, TB-500, CJC-1295, Ipamorelin, GLP research compounds", cta:"Shop Peptides", filter:"Peptides"},
    {label:"Bio Regulators",               desc:"Pinealon, Thymalin, Vesugen, Cardiogen, and the full bio regulator line", cta:"Shop Bio Regulators", filter:"Bio Regulators"},
    {label:"Sprays, Creams & Capsules",    desc:"Nasal sprays, topical creams, and oral capsules — ready to ship", cta:"Shop Sprays, Creams & Capsules", filter:SPRAYS_CREAMS_CAPSULES},
    {label:"Custom Production",            desc:"Compounds available via 100-unit custom production runs", cta:"View Custom Production", filter:CUSTOM_PRODUCTION_FILTER},
  ];
  const featured = [
    {n:"WP-1(S)", s:"5mg – 20mg", c:"GLP"},
    {n:"WP-2(T)", s:"10mg – 40mg",c:"GLP"},
    {n:"WP-3(R)", s:"10mg – 40mg",c:"GLP"},
    {n:"BPC-157",     s:"5mg – 20mg", c:"Peptides"},
    {n:"TB-500",      s:"5mg – 10mg", c:"Peptides"},
    {n:"GHK-Cu",      s:"50mg – 100mg",c:"Peptides"},
    {n:"NAD+",        s:"500mg – 1g", c:"Peptides"},
    {n:"MOTS-C",      s:"10mg – 20mg",c:"Peptides"},
    {n:"Recon Water", s:"10mL",       c:"Diluents"},
  ];
  const mfg = [
    {t:"Quality Control",              b:"Applicable production lots are subject to documented quality control procedures from synthesis through final packaging."},
    {t:"Third-Party Sterility Testing",b:"Sterility testing performed by an independent U.S. laboratory according to applicable product and production requirements."},
    {t:"Third-Party Endotoxin Testing",b:"Endotoxin verification via LAL (Limulus Amebocyte Lysate) assay, performed by an independent U.S. laboratory on applicable production lots."},
    {t:"HPLC Purity Analysis",         b:"High-performance liquid chromatography purity testing confirms compound integrity at 99%+ on applicable production lots."},
    {t:"Heavy Metal Screening",        b:"ICP-MS heavy-metal screening on applicable production lots."},
    {t:"Batch Traceability",           b:"Every lot is assigned a unique batch number. Full chain-of-custody documentation available to verified partners."},
    {t:"COA Documentation",            b:"Batch-specific Certificates of Analysis delivered to white-label partners for publishing on their platforms."},
  ];
  const flow = ["Application Submitted","Internal Review","Account Approved","Wholesale Pricing Access","ACH / Zelle Payment","Fulfillment"];

  return (
    <>
      {/* CATEGORIES */}
      <div className="home-section-pad" style={{background:C.off,padding:"76px 40px"}}>
        <div style={{maxWidth:1400,margin:"0 auto"}}>
          <div style={{marginBottom:36}}>
            <div style={{fontSize:9,letterSpacing:4,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:12}}>Product Categories</div>
            <h2 style={{fontSize:34,fontWeight:800,lineHeight:1.18,color:C.navy,fontFamily:"Georgia,serif",letterSpacing:-0.5}}>What We Supply</h2>
          </div>
          <div className="home-cats-grid" style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:1,background:C.mist}}>
            {cats.map(({label,desc,cta,filter})=>(
              <CategoryQuickLinkCard key={filter} label={label} desc={desc} cta={cta} onClick={()=>goToCatalogCategory(filter)}/>
            ))}
          </div>
        </div>
      </div>

      {/* FEATURED PRODUCTS */}
      <div className="home-section-pad" style={{background:C.white,padding:"76px 40px"}}>
        <div style={{maxWidth:1400,margin:"0 auto"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-end",marginBottom:32,flexWrap:"wrap",gap:12}}>
            <div>
              <div style={{fontSize:9,letterSpacing:4,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:12}}>Featured Compounds</div>
              <h2 style={{fontSize:34,fontWeight:800,lineHeight:1.18,color:C.navy,fontFamily:"Georgia,serif",letterSpacing:-0.5}}>Most-Requested Products</h2>
            </div>
            <button onClick={()=>setPage("catalog")} className="btn-polish" style={{background:"none",border:"1px solid "+C.navy,color:C.navy,padding:"9px 20px",fontSize:10,fontWeight:700,letterSpacing:1.5,textTransform:"uppercase",cursor:"pointer"}}>
              View Full Catalog
            </button>
          </div>
          <div className="home-featured-grid" style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:1,background:C.mist}}>
            {featured.map((item,i)=>(
              <div key={i} style={{background:C.white,display:"flex",flexDirection:"column"}}>
                <div style={{height:210,background:C.off,overflow:"hidden"}}>
                  <ProductVisual name={item.n} strength={item.s} cat={item.c}/>
                </div>
                <div style={{padding:"16px 18px 20px",flex:1,display:"flex",flexDirection:"column"}}>
                  <div style={{fontSize:8,letterSpacing:2.5,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:5}}>{CATEGORY_DISPLAY[item.c] || item.c}</div>
                  <div style={{fontSize:14,fontWeight:700,color:C.navy,marginBottom:3,fontFamily:"Georgia,serif"}}>{item.n}</div>
                  <div style={{fontSize:11,color:C.stone,marginBottom:12}}>{item.s}</div>
                  <div style={{display:"flex",flexDirection:"column",gap:5,marginBottom:14}}>
                    {["Minimum Order: 3 Units","White Label Available","COA Available"].map(f=>(
                      <div key={f} style={{display:"flex",gap:7,alignItems:"center"}}>
                        <div style={{width:4,height:4,borderRadius:"50%",background:C.green,flexShrink:0}}/>
                        <div style={{fontSize:10,color:C.stone}}>{f}</div>
                      </div>
                    ))}
                  </div>
                  <button onClick={()=>setPage("catalog")} className="btn-polish" style={{marginTop:"auto",padding:"9px 0",background:C.navy,border:"none",color:C.white,fontSize:10,fontWeight:700,letterSpacing:1.5,textTransform:"uppercase",cursor:"pointer"}}>
                    View In Catalog
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* WHITE LABEL */}
      <div className="home-section-pad" style={{background:C.navy,padding:"76px 40px"}}>
        <div className="home-wl-outer" style={{maxWidth:1280,margin:"0 auto",display:"grid",gridTemplateColumns:"0.85fr 1.15fr",gap:56,alignItems:"center"}}>
          <div>
            <div style={{fontSize:9,letterSpacing:4,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:16}}>White Label Program</div>
            <h2 style={{fontSize:36,fontWeight:700,color:C.white,fontFamily:"Georgia,serif",lineHeight:1.2,letterSpacing:-0.5,marginBottom:16}}>
              Your Brand.<br/>Our Manufacturing.
            </h2>
            <p style={{fontSize:14,color:"rgba(255,255,255,0.5)",lineHeight:1.9,marginBottom:26,maxWidth:460}}>
              Launch your private label peptide line without a manufacturing facility. We handle production, testing, labeling, and fulfillment. You receive documented compounds prepared under your brand specifications.
            </p>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:1,background:"rgba(201,168,76,0.12)",marginBottom:28}}>
              {["Custom Branding","Custom Label Design","Batch-Specific COA","QR Code Verification","Packaging Support","Fulfillment Support"].map(f=>(
                <div key={f} style={{padding:"12px 16px",background:"rgba(5,17,31,0.5)",fontSize:11,color:"rgba(255,255,255,0.55)"}}>
                  <span style={{color:C.gold,marginRight:8}}>—</span>{f}
                </div>
              ))}
            </div>
            <button onClick={()=>setPage("wl")} style={{padding:"13px 28px",background:C.gold,border:"none",color:C.navy,fontSize:11,fontWeight:800,letterSpacing:2,textTransform:"uppercase",cursor:"pointer"}}>
              Start White Label Application
            </button>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:22}}>
            {[
              {src:"master-vial",        label:"Vials",        scale:1.5},
              {src:"master-capsule",     label:"Capsules",     scale:1.5},
              {src:"master-spray",       label:"Nasal Sprays", scale:1.62},
              {src:"master-cream-pump",  label:"Topicals",     scale:1.62},
            ].map((item,i)=>(
              <div key={i} className="wl-asset-card">
                <div className="wl-asset-imgwrap">
                  <MasterImage file={item.src} alt={item.label} sizes="(max-width: 700px) 46vw, 240px" className="wl-asset-img" style={{transform:`scale(${item.scale})`}}/>
                </div>
                <div className="wl-asset-label">{item.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* MANUFACTURING */}
      <div className="home-section-pad" style={{background:C.off,padding:"84px 40px"}}>
        <div style={{maxWidth:1400,margin:"0 auto"}}>
          <div style={{textAlign:"center",marginBottom:44}}>
            <div style={{fontSize:9,letterSpacing:4,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:14}}>Quality Assurance</div>
            <h2 style={{fontSize:36,fontWeight:800,lineHeight:1.18,color:C.navy,fontFamily:"Georgia,serif",letterSpacing:-0.5,marginBottom:12}}>Manufacturing Standards</h2>
            <p style={{fontSize:14,color:C.stone,lineHeight:1.85,maxWidth:540,margin:"0 auto"}}>
              Production is carried out through qualified domestic manufacturing partners with documented chain-of-custody procedures and lot traceability.
            </p>
          </div>
          <div className="home-mfg-grid" style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:1,background:C.mist}}>
            {mfg.map(({t,b},i)=>(
              <div key={i} style={{background:C.white,padding:"30px 26px"}}>
                <div style={{width:26,height:3,background:C.gold,marginBottom:16}}/>
                <div style={{fontSize:13,fontWeight:700,color:C.navy,marginBottom:10,lineHeight:1.35}}>{t}</div>
                <div style={{fontSize:12,color:C.stone,lineHeight:1.8}}>{b}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* FLOW + CTA */}
      <div style={{background:C.navy2,padding:"76px 40px",borderTop:"1px solid rgba(201,168,76,0.12)"}}>
        <div style={{maxWidth:1100,margin:"0 auto",textAlign:"center"}}>
          <div style={{fontSize:9,letterSpacing:4,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:14}}>How It Works</div>
          <h2 style={{fontSize:32,fontWeight:800,lineHeight:1.18,color:C.white,fontFamily:"Georgia,serif",letterSpacing:-0.5,marginBottom:36}}>Account Approval Process</h2>
          <div style={{display:"flex",alignItems:"center",justifyContent:"center",flexWrap:"wrap",gap:0,marginBottom:40}}>
            {flow.map((step,i)=>(
              <div key={i} style={{display:"flex",alignItems:"center"}}>
                <div style={{textAlign:"center",padding:"0 16px"}}>
                  <div style={{width:38,height:38,borderRadius:"50%",border:"1px solid "+C.gold,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 8px",fontSize:12,fontWeight:700,color:C.gold}}>{i+1}</div>
                  <div style={{fontSize:11,color:"rgba(255,255,255,0.55)",maxWidth:96,lineHeight:1.5}}>{step}</div>
                </div>
                {i<flow.length-1 && <div style={{width:28,height:1,background:"rgba(201,168,76,0.2)",flexShrink:0}}/>}
              </div>
            ))}
          </div>
          <button onClick={()=>setPage("wl")} className="btn-polish" style={{padding:"13px 32px",background:C.gold,border:"none",color:C.navy,fontSize:11,fontWeight:800,letterSpacing:2,textTransform:"uppercase",cursor:"pointer"}}>
            Apply For Wholesale Account
          </button>
        </div>
      </div>

    </>
  );
}


// ── WHITE LABEL PAGE ──────────────────────────────────────────────────────────
function WLPage({ setPage }) {
  // step: 1=Overview, 2=Company Info, 3=Product Interest, 4=Monthly Volume, 5=Review & Submit, 6=Confirmation
  const [step, setStep]           = useState(1);
  const [bsz, setBsz]             = useState(null);
  const [interests, setInterests] = useState([]);
  const [volume, setVolume]       = useState(null);
  const [fm, setFm]               = useState({co:"",cn:"",em:"",ph:"",web:"",br:"",sk:"",nt:""});
  const [logoFile, setLogoFile]       = useState(null);
  const [stickerFile, setStickerFile] = useState(null);
  const [wlSubmitting, setWlSubmitting] = useState(false);
  const [wlError, setWlError] = useState("");
  const startedTrackedRef = useRef(false);
  const submittedTrackedRef = useRef(false);
  const startApplication = () => {
    if (!startedTrackedRef.current) { startedTrackedRef.current = true; trackEvent("white_label_application_started"); }
    setStep(2);
  };
  const submitApplication = async () => {
    if (wlSubmitting) return;
    if (!isEmail(fm.em)) {
      setWlError("Enter a valid business email before submitting.");
      return;
    }
    const files = [logoFile, stickerFile].filter(Boolean);
    const tooBig = files.find((f) => f.size > 4.5 * 1024 * 1024);
    if (tooBig) {
      setWlError(`"${tooBig.name}" is over 4.5 MB. Email larger artwork to ${SALES_EMAIL}.`);
      return;
    }
    setWlSubmitting(true);
    setWlError("");
    try {
      const fd = new FormData();
      fd.set("subject", "New White Label Application");
      fd.set("from_name", "WholesaleUSPeptides.com — White Label");
      fd.set("email", SUPPORT_EMAIL);
      fd.set("replyto", fm.em);
      fd.set("name", fm.cn);
      fd.set("company", fm.co);
      fd.set("business_email", fm.em);
      fd.set("phone", fm.ph || "Not provided");
      fd.set("website", fm.web || "Not provided");
      fd.set("product_interest", interests.join(", "));
      fd.set("bottle_format", bsz ? `${bsz} vial` : "Not specified");
      fd.set("compounds", fm.sk || "Not provided");
      fd.set("brand_name", fm.br || "Not provided");
      fd.set("monthly_volume", volume || "Not provided");
      fd.set("notes", fm.nt || "Not provided");
      if (logoFile) fd.append("attachment", logoFile, logoFile.name);
      if (stickerFile) fd.append("attachment", stickerFile, stickerFile.name);
      await submitWeb3FormData(fd);
      if (!submittedTrackedRef.current) {
        submittedTrackedRef.current = true;
        trackEvent("white_label_application_submitted");
      }
      setStep(6);
    } catch (err) {
      setWlError(formErrorMessage(err));
    } finally {
      setWlSubmitting(false);
    }
  };
  const onboardingSteps = ["Company Info","Product Interest","Monthly Volume","Review & Submit"];
  const SZ = {
    "3ml": {d:"16mm x 45mm",la:"40mm x 25mm",ca:"44mm x 29mm",qr:"8mm x 8mm"},
    "10ml":{d:"24mm x 55mm",la:"68mm x 35mm",ca:"72mm x 39mm",qr:"12mm x 12mm"},
  };
  const inp = (k,l,ph) => (
    <div key={k} style={{marginBottom:11}}>
      <div style={{fontSize:9,letterSpacing:1.5,color:C.stone,textTransform:"uppercase",fontWeight:700,marginBottom:4}}>{l}</div>
      <input value={fm[k]||""} onChange={e=>setFm(f=>({...f,[k]:e.target.value}))} placeholder={ph}
        style={{width:"100%",padding:"9px 12px",border:"1px solid "+C.mist,background:C.white,fontSize:12,color:C.navy,outline:"none",boxSizing:"border-box"}}/>
    </div>
  );
  const toggleInterest = cat => setInterests(arr => arr.includes(cat) ? arr.filter(c=>c!==cat) : [...arr, cat]);
  const canCompanyInfo = fm.co && fm.cn && isEmail(fm.em);
  return (
    <div style={{background:C.off,minHeight:"100vh"}}>
      <div style={{background:C.navy,padding:"40px 40px 32px",borderBottom:"1px solid rgba(201,168,76,0.15)"}}>
        <div style={{maxWidth:960,margin:"0 auto"}}>
          <div style={{fontSize:9,letterSpacing:4,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:10}}>White Label Program</div>
          <h1 style={{fontSize:30,fontWeight:700,color:C.white,fontFamily:"Georgia,serif",marginBottom:5}}>Private Label Application</h1>
          <p style={{fontSize:12,color:"rgba(255,255,255,0.4)",maxWidth:560}}>Launch your peptide brand. We handle manufacturing, labeling, and fulfillment. Every bottle ships with a QR code linked to the batch-specific Certificate of Analysis.</p>
        </div>
      </div>
      <div style={{maxWidth:960,margin:"0 auto",padding:"32px 40px 72px"}}>
        {step>=2 && step<=5 && (
          <div style={{display:"flex",marginBottom:28,borderBottom:"1px solid "+C.mist}} className="wl-stepper">
            {onboardingSteps.map((s,i)=>{
              const n=i+2; const active=step===n; const done=step>n;
              return (
                <div key={i} style={{flex:1,padding:"10px 4px",borderBottom:"2px solid "+(active?C.gold:done?"rgba(201,168,76,0.4)":"transparent"),textAlign:"center"}}>
                  <div style={{fontSize:8,letterSpacing:2,color:active?C.gold:done?C.navy:C.stone,textTransform:"uppercase",fontWeight:700,marginBottom:2}}>STEP 0{i+1}</div>
                  <div className="wl-stepper-label" style={{fontSize:10,color:active?C.navy:C.stone,fontWeight:active?700:400}}>{s}</div>
                </div>
              );
            })}
          </div>
        )}

        {step===1 && (
          <div>
            <div className="wl-grid2" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:18,marginBottom:20}}>
              <div style={{background:C.navy,padding:"28px 24px"}}>
                <div style={{width:22,height:2,background:C.gold,marginBottom:14}}/>
                <div style={{fontSize:9,letterSpacing:3,color:C.gold,textTransform:"uppercase",marginBottom:9}}>Signature Feature</div>
                <h2 style={{fontSize:18,fontWeight:700,color:C.white,fontFamily:"Georgia,serif",lineHeight:1.35,marginBottom:11}}>Batch-Specific QR Code on Every Label</h2>
                <p style={{fontSize:11,color:"rgba(255,255,255,0.45)",lineHeight:1.85,marginBottom:12}}>Every label includes a unique QR code linked to the independent Certificate of Analysis for that production lot. Lot-specific, not a generic template. We send you the COA documents to publish on your platform.</p>
                {["QR code unique to each production batch","Independent third-party lab report","Purity, sterility, endotoxins, and heavy metals","COA documents emailed for your website"].map(f=>(
                  <div key={f} style={{display:"flex",gap:8,alignItems:"center",marginBottom:6}}>
                    <div style={{color:C.gold,fontSize:9,flexShrink:0}}>—</div>
                    <div style={{fontSize:11,color:"rgba(255,255,255,0.45)"}}>{f}</div>
                  </div>
                ))}
              </div>
              <div>
                <div style={{fontSize:10,fontWeight:700,color:C.navy,letterSpacing:1,textTransform:"uppercase",marginBottom:11}}>Program Terms</div>
                {[["Minimum","10 units per SKU"],["Formats","3 mL and 10 mL vials"],["Turnaround","Production lead time confirmed at order approval"],["COA","Batch-specific PDF per lot, emailed"],["QR Code","Unique per batch, linked to COA"],["Deposit","50% deposit via ACH or Zelle required to initiate production; remaining 50% due before shipment"],["Pricing","Volume-based wholesale pricing"],["Compliance","Labels reviewed before print approval"]].map(([k,v])=>(
                  <div key={k} style={{display:"flex",gap:10,padding:"6px 0",borderBottom:"1px solid "+C.mist}}>
                    <span style={{fontSize:11,fontWeight:700,color:C.navy,minWidth:108,flexShrink:0}}>{k}</span>
                    <span style={{fontSize:11,color:C.stone}}>{v}</span>
                  </div>
                ))}
              </div>
            </div>
            <div style={{display:"flex",gap:10}}>
              <button onClick={startApplication} className="btn-polish" style={{padding:"12px 26px",background:C.navy,border:"none",color:C.white,fontSize:11,fontWeight:700,letterSpacing:2,textTransform:"uppercase",cursor:"pointer"}}>Start Application</button>
              <button onClick={()=>setPage("catalog")} className="btn-polish" style={{padding:"12px 20px",background:"transparent",border:"1px solid "+C.mist,color:C.stone,fontSize:11,cursor:"pointer"}}>View Pricing</button>
            </div>
          </div>
        )}

        {step===2 && (
          <div>
            <h2 style={{fontSize:19,fontWeight:700,fontFamily:"Georgia,serif",marginBottom:7}}>Company Information</h2>
            <p style={{fontSize:12,color:C.stone,marginBottom:18}}>Tell us about your company so we can tailor your white label proposal.</p>
            <div className="wl-grid2" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:18}}>
              {inp("co","Company Name","e.g. Apex Research LLC")}
              {inp("web","Website","yourcompany.com")}
              {inp("cn","Contact Name","Full name")}
              {inp("em","Email","you@company.com")}
              {inp("ph","Phone","Include country code")}
            </div>
            <div style={{display:"flex",gap:10}}>
              <button onClick={()=>setStep(1)} className="btn-polish" style={{padding:"10px 18px",background:"transparent",border:"1px solid "+C.mist,color:C.stone,fontSize:11,cursor:"pointer"}}>Back</button>
              <button onClick={()=>canCompanyInfo&&setStep(3)} className="btn-polish" style={{padding:"10px 24px",background:canCompanyInfo?C.navy:"#C8C0B4",border:"none",color:C.white,fontSize:11,fontWeight:700,letterSpacing:2,textTransform:"uppercase",cursor:canCompanyInfo?"pointer":"not-allowed"}}>Continue</button>
            </div>
          </div>
        )}

        {step===3 && (
          <div>
            <h2 style={{fontSize:19,fontWeight:700,fontFamily:"Georgia,serif",marginBottom:7}}>Product Interest</h2>
            <p style={{fontSize:12,color:C.stone,marginBottom:18}}>Select all product formats you're interested in white labeling.</p>
            <div className="wl-interest-grid" style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:10,marginBottom:22}}>
              {["Vials","Capsules","Nasal Sprays","Topicals","Custom Products"].map(cat=>{
                const sel = interests.includes(cat);
                return (
                  <div key={cat} onClick={()=>toggleInterest(cat)} style={{border:"2px solid "+(sel?C.gold:C.mist),padding:"14px 16px",cursor:"pointer",background:sel?"rgba(201,168,76,0.04)":C.white,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                    <span style={{fontSize:12,fontWeight:700,color:C.navy}}>{cat}</span>
                    <span style={{width:16,height:16,borderRadius:3,border:"1.5px solid "+(sel?C.gold:C.mist),background:sel?C.gold:"transparent",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}/>
                  </div>
                );
              })}
            </div>

            <div style={{fontSize:10,fontWeight:700,color:C.navy,letterSpacing:1,textTransform:"uppercase",marginBottom:10}}>Bottle Format (if applicable)</div>
            <div className="wl-grid2" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14,marginBottom:18}}>
              {["3ml","10ml"].map(sz=>{
                const info=SZ[sz]; const sel=bsz===sz;
                return (
                  <div key={sz} onClick={()=>setBsz(sz===bsz?null:sz)} style={{border:"2px solid "+(sel?C.gold:C.mist),padding:"20px",cursor:"pointer",background:sel?"rgba(201,168,76,0.04)":C.white,position:"relative",transition:"all 0.15s"}}>
                    {sel && <div style={{position:"absolute",top:9,right:9,background:C.gold,color:C.navy,fontSize:8,fontWeight:700,padding:"2px 8px"}}>SELECTED</div>}
                    <div style={{fontSize:16,fontWeight:700,fontFamily:"Georgia,serif",color:C.navy,marginBottom:6}}>{sz} Vial</div>
                    <div style={{fontSize:11,color:C.stone,marginBottom:3}}>{info.d}</div>
                    <div style={{fontSize:11,fontWeight:700,color:C.navy,marginBottom:3}}>Label: {info.la}</div>
                    <div style={{fontSize:10,color:C.stone,marginBottom:9}}>Canvas: {info.ca} (2mm bleed)</div>
                    <div style={{padding:"9px 11px",background:"rgba(201,168,76,0.07)",border:"1px solid rgba(201,168,76,0.2)"}}>
                      <div style={{fontSize:9,color:C.gold,fontWeight:700,letterSpacing:1,textTransform:"uppercase",marginBottom:3}}>QR Code Zone</div>
                      <div style={{fontSize:10,color:C.stone}}>{info.qr} at bottom-right. Leave clear or specify placement.</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{marginBottom:11}}>
              <div style={{fontSize:9,letterSpacing:1.5,color:C.stone,textTransform:"uppercase",fontWeight:700,marginBottom:4}}>Compounds Required</div>
              <textarea value={fm.sk||""} onChange={e=>setFm(f=>({...f,sk:e.target.value}))} placeholder={"BPC-157 5mg - 50 units\nS 10mg - 50 units"}
                style={{width:"100%",padding:"9px 12px",border:"1px solid "+C.mist,background:C.white,fontSize:12,color:C.navy,outline:"none",height:80,resize:"vertical",boxSizing:"border-box",fontFamily:FONT}}></textarea>
            </div>
            <div style={{marginBottom:18}}>
              {inp("br","White-Label Brand Name","Name for labels")}
            </div>
            <div style={{padding:"10px 14px",background:"#EDE9DF",border:"1px solid "+C.mist,marginBottom:18,fontSize:10,color:"#6B5E4A",lineHeight:1.7}}>
              Accepted: Adobe Illustrator (.ai), print-ready PDF (CMYK 300dpi+), high-resolution PNG. Labels must include compound name, lot number placeholder, and clear QR zone. No therapeutic or human-use claims permitted.
            </div>
            <div style={{display:"flex",gap:10}}>
              <button onClick={()=>setStep(2)} className="btn-polish" style={{padding:"10px 18px",background:"transparent",border:"1px solid "+C.mist,color:C.stone,fontSize:11,cursor:"pointer"}}>Back</button>
              <button onClick={()=>interests.length>0&&setStep(4)} className="btn-polish" style={{padding:"10px 24px",background:interests.length>0?C.navy:"#C8C0B4",border:"none",color:C.white,fontSize:11,fontWeight:700,letterSpacing:2,textTransform:"uppercase",cursor:interests.length>0?"pointer":"not-allowed"}}>Continue</button>
            </div>
          </div>
        )}

        {step===4 && (
          <div>
            <h2 style={{fontSize:19,fontWeight:700,fontFamily:"Georgia,serif",marginBottom:7}}>Monthly Volume</h2>
            <p style={{fontSize:12,color:C.stone,marginBottom:18}}>Select your estimated monthly volume across all SKUs.</p>
            <div className="wl-volume-grid" style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:14,marginBottom:22}}>
              {["10-50 units","50-100 units","100-500 units","500+ units"].map(v=>{
                const sel = volume===v;
                return (
                  <div key={v} onClick={()=>setVolume(v)} style={{border:"2px solid "+(sel?C.gold:C.mist),padding:"20px",cursor:"pointer",background:sel?"rgba(201,168,76,0.04)":C.white,textAlign:"center",position:"relative"}}>
                    {sel && <div style={{position:"absolute",top:9,right:9,background:C.gold,color:C.navy,fontSize:8,fontWeight:700,padding:"2px 8px"}}>SELECTED</div>}
                    <div style={{fontSize:16,fontWeight:700,fontFamily:"Georgia,serif",color:C.navy}}>{v}</div>
                    <div style={{fontSize:10,color:C.stone,marginTop:4}}>per month, estimated</div>
                  </div>
                );
              })}
            </div>
            <div style={{display:"flex",gap:10}}>
              <button onClick={()=>setStep(3)} className="btn-polish" style={{padding:"10px 18px",background:"transparent",border:"1px solid "+C.mist,color:C.stone,fontSize:11,cursor:"pointer"}}>Back</button>
              <button onClick={()=>volume&&setStep(5)} className="btn-polish" style={{padding:"10px 24px",background:volume?C.navy:"#C8C0B4",border:"none",color:C.white,fontSize:11,fontWeight:700,letterSpacing:2,textTransform:"uppercase",cursor:volume?"pointer":"not-allowed"}}>Continue</button>
            </div>
          </div>
        )}

        {step===5 && (
          <div>
            <h2 style={{fontSize:19,fontWeight:700,fontFamily:"Georgia,serif",marginBottom:7}}>Review & Submit</h2>
            <p style={{fontSize:12,color:C.stone,marginBottom:18}}>Confirm your details below. Our team will follow up with specifications and a formal quote.</p>

            <div style={{background:C.white,border:"1px solid "+C.mist,padding:"18px 20px",marginBottom:22}}>
              <div style={{fontSize:10,letterSpacing:1.5,fontWeight:700,color:C.navy,textTransform:"uppercase",marginBottom:12}}>Application Summary</div>
              {[
                ["Company",fm.co||"—"],
                ["Website",fm.web||"—"],
                ["Contact",fm.cn||"—"],
                ["Email",fm.em||"—"],
                ["Phone",fm.ph||"—"],
                ["Product Interest",interests.length?interests.join(", "):"—"],
                ["Bottle Format",bsz?bsz+" Vial":"—"],
                ["Monthly Volume",volume||"—"],
                ["Brand Name",fm.br||"—"],
              ].map(([k,v])=>(
                <div key={k} style={{display:"flex",gap:10,padding:"6px 0",borderBottom:"1px solid "+C.mist}}>
                  <span style={{fontSize:11,fontWeight:700,color:C.navy,minWidth:130,flexShrink:0}}>{k}</span>
                  <span style={{fontSize:11,color:C.stone}}>{v}</span>
                </div>
              ))}
            </div>

            <div style={{marginBottom:22}}>
              <div style={{fontSize:10,letterSpacing:1.5,fontWeight:700,color:C.navy,textTransform:"uppercase",marginBottom:12}}>Onboarding Timeline</div>
              <div className="wl-timeline" style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:14}}>
                {["Strategy","Label Design","Production","Fulfillment"].map((t,i)=>(
                  <div key={t} style={{textAlign:"center",padding:"14px 10px",background:C.off,border:"1px solid "+C.mist}}>
                    <div style={{width:24,height:24,borderRadius:"50%",background:C.navy,color:C.gold,fontSize:10,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 8px"}}>{i+1}</div>
                    <div style={{fontSize:11,fontWeight:700,color:C.navy}}>{t}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="wl-trust-grid" style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:10,marginBottom:22}}>
              {["Manufactured in USA","Batch Verified","White Label Available","Third Party Tested"].map((b,i)=>(
                <div key={i} style={{display:"flex",alignItems:"center",gap:6,padding:"9px 10px",background:C.off,border:"1px solid "+C.mist}}>
                  <span style={{width:4,height:4,borderRadius:"50%",background:C.gold,flexShrink:0}}/>
                  <span style={{fontSize:9,fontWeight:700,letterSpacing:0.3,color:C.navy,textTransform:"uppercase"}}>{b}</span>
                </div>
              ))}
            </div>

            <div style={{marginBottom:18}}>
              <div style={{fontSize:9,letterSpacing:1.5,color:C.stone,textTransform:"uppercase",fontWeight:700,marginBottom:4}}>Additional Notes</div>
              <textarea value={fm.nt||""} onChange={e=>setFm(f=>({...f,nt:e.target.value}))} placeholder="QR placement, bottle size, shipping requirements..."
                style={{width:"100%",padding:"9px 12px",border:"1px solid "+C.mist,background:C.white,fontSize:12,color:C.navy,outline:"none",height:60,resize:"vertical",boxSizing:"border-box",fontFamily:FONT}}></textarea>
            </div>
            <div className="wl-grid2" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:18}}>
              {[
                {label:"Logo File",desc:"Upload your brand logo for label printing",file:logoFile,set:setLogoFile,id:"logo-upload"},
                {label:"Sticker File",desc:"Upload your sticker artwork for white labeling",file:stickerFile,set:setStickerFile,id:"sticker-upload"},
              ].map(({label,desc,file,set,id})=>(
                <div key={id}>
                  <div style={{fontSize:9,letterSpacing:1.5,color:C.stone,textTransform:"uppercase",fontWeight:700,marginBottom:4}}>{label}</div>
                  <label htmlFor={id} style={{display:"block",border:"1px dashed "+(file?C.gold:C.mist),background:file?"rgba(201,168,76,0.04)":C.white,padding:"14px 14px",cursor:"pointer",textAlign:"center"}}>
                    <input id={id} type="file" accept=".pdf,.jpg,.jpeg,.png" style={{display:"none"}} onChange={e=>set(e.target.files[0]||null)}/>
                    {file ? (
                      <div>
                        <div style={{fontSize:10,fontWeight:700,color:C.navy,marginBottom:3,wordBreak:"break-all"}}>{file.name}</div>
                        <div style={{fontSize:9,color:C.stone}}>{(file.size/1024).toFixed(1)} KB — click to replace</div>
                      </div>
                    ) : (
                      <div>
                        <div style={{fontSize:11,color:C.stone,marginBottom:3}}>Click to upload</div>
                        <div style={{fontSize:9,color:"#9B8F7F"}}>PDF, JPEG, or PNG</div>
                      </div>
                    )}
                  </label>
                  <div style={{fontSize:9,color:C.stone,marginTop:4,lineHeight:1.5}}>{desc}</div>
                </div>
              ))}
            </div>
            {wlError && <p role="alert" style={{fontSize:13,color:C.red,lineHeight:1.6,marginBottom:12}}>{wlError}</p>}
            <div style={{display:"flex",gap:10}}>
              <button type="button" onClick={()=>setStep(4)} className="btn-polish" style={{padding:"10px 18px",background:"transparent",border:"1px solid "+C.mist,color:C.stone,fontSize:11,cursor:"pointer"}}>Back</button>
              <button type="button" onClick={submitApplication} disabled={wlSubmitting} className="btn-polish" style={{padding:"10px 26px",background:wlSubmitting?"#D8D2C6":C.gold,border:"none",color:C.navy,fontSize:11,fontWeight:800,letterSpacing:2,textTransform:"uppercase",cursor:wlSubmitting?"not-allowed":"pointer"}}>{wlSubmitting ? "Submitting..." : "Submit Application"}</button>
            </div>
          </div>
        )}

        {step===6 && (
          <div style={{textAlign:"center",maxWidth:480,margin:"0 auto",padding:"28px 0"}}>
            <div style={{width:50,height:50,borderRadius:"50%",background:"rgba(46,107,74,0.1)",border:"2px solid "+C.green,display:"flex",alignItems:"center",justifyContent:"center",fontSize:16,fontWeight:700,color:C.green,margin:"0 auto 16px"}}>OK</div>
            <div style={{width:30,height:2,background:C.gold,margin:"0 auto 14px"}}/>
            <h2 style={{fontSize:21,fontWeight:700,fontFamily:"Georgia,serif",color:C.navy,marginBottom:10}}>Application Received</h2>
            <p style={{fontSize:12,color:C.stone,lineHeight:1.85,marginBottom:18}}>Our wholesale team will contact you at <strong>{fm.em||"the email you provided"}</strong> to confirm specifications and issue a formal quote.</p>
            <div style={{background:C.white,border:"1px solid "+C.mist,padding:"14px 18px",marginBottom:18,textAlign:"left"}}>
              {["Artwork reviewed for spec and compliance","QR placement confirmed","Formal quote and deposit invoice issued","Production begins upon 50% ACH deposit","Production lead time confirmed at order approval","Batch-specific COA documents emailed"].map((s,i)=>(
                <div key={i} style={{display:"flex",gap:10,padding:"5px 0",borderBottom:"1px solid "+C.mist,fontSize:11,color:C.stone}}>
                  <div style={{color:C.gold,fontWeight:700,minWidth:20,fontFamily:"'Courier New',monospace"}}>0{i+1}</div>
                  <div>{s}</div>
                </div>
              ))}
            </div>
            <div style={{fontSize:11,color:C.stone,marginBottom:16}}>Questions: sales@wholesaleuspeptides.com — 602-321-8381</div>
            <div style={{display:"flex",gap:8,alignItems:"flex-start",maxWidth:700,margin:"0 auto 18px",textAlign:"left"}}>
              <div style={{color:C.gold,fontSize:9,marginTop:2,flexShrink:0,lineHeight:1}}>◆</div>
              <div style={{fontSize:10,color:C.stone,lineHeight:1.75,opacity:0.8}}>Applications are subject to internal review prior to approval. Account status, inventory availability, and compliance requirements are confirmed before production begins.</div>
            </div>
            <button onClick={()=>setPage("catalog")} className="btn-polish" style={{padding:"11px 24px",background:C.navy,border:"none",color:C.white,fontSize:11,fontWeight:700,letterSpacing:2,textTransform:"uppercase",cursor:"pointer"}}>View Catalog</button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── STANDARDS PAGE ────────────────────────────────────────────────────────────
function AboutPage() {
  return (
    <div style={{background:C.off,minHeight:"100vh"}}>
      <div style={{background:C.navy,padding:"40px 40px 32px",borderBottom:"1px solid rgba(201,168,76,0.15)"}}>
        <div style={{maxWidth:880,margin:"0 auto"}}>
          <div style={{fontSize:9,letterSpacing:4,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:10}}>Quality & Testing</div>
          <h1 style={{fontSize:32,fontWeight:800,lineHeight:1.2,color:C.white,fontFamily:"Georgia,serif"}}>Manufacturing Standards & Legal Position</h1>
        </div>
      </div>
      <div style={{maxWidth:880,margin:"0 auto",padding:"44px 40px 72px"}}>
        {[
          {t:"American Manufacturing & Compliant Facilities",    b:"Every compound produced through licensed U.S. manufacturing partners and processed in compliant domestic facilities. We do not source, repackage, or relabel foreign bulk API. Every lot carries documented domestic chain of custody."},
          {t:"Independent Testing on Applicable Lots",      b:"HPLC purity analysis, sterility testing, endotoxin testing via LAL (Limulus Amebocyte Lysate) assay, and heavy-metal screening via ICP-MS. Performed by a U.S. third-party laboratory on applicable production lots — not averaged, not based on manufacturer-supplied COAs."},
          {t:"Batch-Specific COA for White-Label Partners",      b:"White-label partners receive the full third-party COA document for every lot we fulfill under their brand — delivered as PDF for posting on partner websites. Full traceability from the QR code on the bottle to the independent lab report."},
          {t:"Research Use Only (RUO) — Legal Position",        b:"All products are Research Use Only. Not approved by the U.S. FDA for any clinical, diagnostic, or therapeutic use. Not drugs, supplements, or medical devices. Partners and purchasers are responsible for compliance with all applicable federal, state, and local laws."},
          {t:"Payment Policy",                                   b:"WholesaleUSPeptides accepts ACH bank transfer and Zelle. Credit and debit cards are not accepted. Customers are responsible for any sending limits imposed by their own financial institution. All orders are held pending until payment clears. In-stock orders are due in full before fulfillment. Custom production orders require a 50% deposit to begin production once approved, with the remaining 50% due before shipment. Net terms are not offered."},
        ].map(({t,b})=>(
          <div key={t} style={{marginBottom:24,paddingBottom:24,borderBottom:"1px solid "+C.mist}}>
            <div style={{display:"flex",gap:14,alignItems:"flex-start"}}>
              <div style={{width:3,minWidth:3,height:16,background:C.gold,marginTop:3,flexShrink:0}}/>
              <div>
                <h2 style={{fontSize:14,fontWeight:700,color:C.navy,fontFamily:"Georgia,serif",marginBottom:8}}>{t}</h2>
                <p style={{fontSize:12,color:C.stone,lineHeight:1.9}}>{b}</p>
              </div>
            </div>
          </div>
        ))}
        <div style={{background:"#EDE9DF",border:"1px solid "+C.mist,padding:"14px 18px",fontSize:11,color:"#6B5E4A",lineHeight:1.9}}>
          All products are intended solely for legitimate laboratory research by qualified professionals aged 18 and over. Not for human or veterinary use. Not FDA approved. Purchasers affirm they will handle and distribute compounds in full compliance with applicable law.
        </div>
      </div>
    </div>
  );
}

// ── BATCH VERIFICATION PAGE ───────────────────────────────────────────────────
// Historical Testing Archive: real, sanitized third-party COAs (Bioviridian Inc.).
// Every field below is transcribed from the underlying laboratory document —
// nothing here is inferred or fabricated. Panels not documented on a given COA
// are rendered as "Not Tested" rather than a passing result. Two lot numbers
// (COA6562, COA6563) are recorded exactly as printed on their source COAs even
// though they don't match their batch's other records — see each row's `anomaly`.
const COA_ARCHIVE = [
  {compound:"Ipamorelin",strength:"10mg",reportId:"COA4273",lot:"1218",received:"2026-05-06",issued:"2026-05-12",purity:"99.8%",endotoxin:"<0.05 EU/mL",heavyMetals:null,sterility:null,pdf:"/coas/ipamorelin/ipamorelin-10mg-lot1218-coa4273.pdf"},
  {compound:"BPC-157 / TB-500",strength:"20mg",reportId:"COA4274",lot:"1218",received:"2026-05-06",issued:"2026-05-12",purity:"99.9%",endotoxin:"<0.05 EU/mL",heavyMetals:null,sterility:null,pdf:"/coas/bpc-157-tb-500/bpc-157-tb-500-20mg-lot1218-coa4274.pdf"},
  {compound:"BPC-157",strength:"10mg",reportId:"COA4275",lot:"1218",received:"2026-05-06",issued:"2026-05-12",purity:"99.8%",endotoxin:"<0.05 EU/mL",heavyMetals:null,sterility:null,pdf:"/coas/bpc-157/bpc-157-10mg-lot1218-coa4275.pdf"},
  {compound:"KLOW Blend",strength:"80mg",reportId:"COA4276",lot:"1218",received:"2026-05-06",issued:"2026-05-12",purity:"99.8%",endotoxin:"<0.05 EU/mL",heavyMetals:null,sterility:null,pdf:"/coas/klow-blend/klow-blend-80mg-lot1218-coa4276.pdf"},
  {compound:"Thymosin Alpha-1",strength:"10mg",reportId:"COA4277",lot:"1218",received:"2026-05-06",issued:"2026-05-12",purity:"99.9%",endotoxin:"<0.05 EU/mL",heavyMetals:null,sterility:null,pdf:"/coas/thymosin-alpha-1/thymosin-alpha-1-10mg-lot1218-coa4277.pdf"},
  {compound:"WP-2(T) (Tirzepatide)",strength:"15mg",reportId:"COA4278",lot:"1218",received:"2026-05-06",issued:"2026-05-12",purity:"99.9%",endotoxin:"<0.05 EU/mL",heavyMetals:null,sterility:null,pdf:"/coas/glp-t/glp-t-tirzepatide-15mg-lot1218-coa4278.pdf"},
  {compound:"Tesamorelin",strength:"10mg",reportId:"COA4279",lot:"1218",received:"2026-05-06",issued:"2026-05-12",purity:"99.9%",endotoxin:"<0.05 EU/mL",heavyMetals:null,sterility:null,pdf:"/coas/tesamorelin/tesamorelin-10mg-lot1218-coa4279.pdf"},
  {compound:"NAD+",strength:"1000mg",reportId:"COA5201",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.9%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/nad-plus/nad-plus-1000mg-lot1318-coa5201.pdf"},
  {compound:"NAD+",strength:"500mg",reportId:"COA5202",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.9%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/nad-plus/nad-plus-500mg-lot1318-coa5202.pdf"},
  {compound:"WP-3(R) (Retatrutide)",strength:"30mg",reportId:"COA5203",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.9%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/glp-r/glp-r-retatrutide-30mg-lot1318-coa5203.pdf"},
  {compound:"BPC-157 / TB-500",strength:"20mg",reportId:"COA5204",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.9%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/bpc-157-tb-500/bpc-157-tb-500-20mg-lot1318-coa5204.pdf"},
  {compound:"SS-31",strength:"50mg",reportId:"COA5205",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.9%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/ss-31/ss-31-50mg-lot1318-coa5205.pdf"},
  {compound:"Epithalon",strength:"50mg",reportId:"COA5206",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.3%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/epithalon/epithalon-50mg-lot1318-coa5206.pdf"},
  {compound:"WP-2(T) (Tirzepatide)",strength:"15mg",reportId:"COA5207",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.3%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/glp-t/glp-t-tirzepatide-15mg-lot1318-coa5207.pdf"},
  {compound:"WP-1(S) (Semaglutide)",strength:"10mg",reportId:"COA5208",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.9%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/glp-s/glp-s-semaglutide-10mg-lot1318-coa5208.pdf"},
  {compound:"Tesamorelin",strength:"10mg",reportId:"COA5209",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.9%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/tesamorelin/tesamorelin-10mg-lot1318-coa5209.pdf"},
  {compound:"WP-1(S) (Semaglutide)",strength:"5mg",reportId:"COA5210",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.9%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/glp-s/glp-s-semaglutide-5mg-lot1318-coa5210.pdf"},
  {compound:"PT-141",strength:"10mg",reportId:"COA5211",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.9%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/pt-141/pt-141-10mg-lot1318-coa5211.pdf"},
  {compound:"WP-2(T) (Tirzepatide)",strength:"30mg",reportId:"COA5215",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.9%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/glp-t/glp-t-tirzepatide-30mg-lot1318-coa5215.pdf"},
  {compound:"AOD-9604",strength:"10mg",reportId:"COA5216",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.8%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/aod-9604/aod-9604-10mg-lot1318-coa5216.pdf"},
  {compound:"Thymosin Alpha-1",strength:"10mg",reportId:"COA5217",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.8%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/thymosin-alpha-1/thymosin-alpha-1-10mg-lot1318-coa5217.pdf"},
  {compound:"MOTS-C",strength:"10mg",reportId:"COA5218",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.8%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/mots-c/mots-c-10mg-lot1318-coa5218.pdf"},
  {compound:"SS-31",strength:"10mg",reportId:"COA5219",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.6%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/ss-31/ss-31-10mg-lot1318-coa5219.pdf"},
  {compound:"CJC-1295 (No DAC) / Ipamorelin",strength:"10mg",reportId:"COA5220",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.9%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/cjc-1295-ipamorelin/cjc-1295-no-dac-ipamorelin-10mg-lot1318-coa5220.pdf"},
  {compound:"Melanotan-II",strength:"10mg",reportId:"COA5221",lot:"1318",received:"2026-06-10",issued:"2026-06-15",purity:"99.9%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:null,pdf:"/coas/melanotan-ii/melanotan-ii-10mg-lot1318-coa5221.pdf"},
  {compound:"Tesamorelin",strength:"10mg",reportId:"COA6558",lot:"1418",received:"2026-07-15",issued:"2026-07-29",purity:"99.8%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:"Not Detected",pdf:"/coas/tesamorelin/tesamorelin-10mg-lot1418-coa6558.pdf"},
  {compound:"DSIP",strength:"5mg",reportId:"COA6559",lot:"1418",received:"2026-07-15",issued:"2026-07-29",purity:"99.8%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:"Not Detected",pdf:"/coas/dsip/dsip-5mg-lot1418-coa6559.pdf"},
  {compound:"KPV",strength:"10mg",reportId:"COA6560",lot:"1418",received:"2026-07-15",issued:"2026-07-29",purity:"99.8%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:"Not Detected",pdf:"/coas/kpv/kpv-10mg-lot1418-coa6560.pdf"},
  {compound:"5 Amino 1MQ",strength:"50mg",reportId:"COA6561",lot:"1418",received:"2026-07-15",issued:"2026-07-29",purity:"99.8%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:"Not Detected",pdf:"/coas/5-amino-1mq/5-amino-1mq-50mg-lot1418-coa6561.pdf"},
  {compound:"SLU-PP-332",strength:"5mg",reportId:"COA6562",lot:"1318",received:"2026-07-15",issued:"2026-07-29",purity:"99.6%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:"Not Detected",pdf:"/coas/slu-pp-332/slu-pp-332-5mg-lot1318-coa6562.pdf",anomaly:"Lot number displayed as documented on source COA."},
  {compound:"Kisspeptin-10",strength:"10mg",reportId:"COA6563",lot:"1318",received:"2026-07-15",issued:"2026-07-29",purity:"99.8%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:"Not Detected",pdf:"/coas/kisspeptin-10/kisspeptin-10-10mg-lot1318-coa6563.pdf",anomaly:"Lot number displayed as documented on source COA."},
  {compound:"WP-3(R) (Retatrutide)",strength:"10mg",reportId:"COA6564",lot:"1418",received:"2026-07-15",issued:"2026-07-29",purity:"99.8%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:"Not Detected",pdf:"/coas/glp-r/glp-r-retatrutide-10mg-lot1418-coa6564.pdf"},
  {compound:"MOTS-C",strength:"10mg",reportId:"COA6565",lot:"1418",received:"2026-07-15",issued:"2026-07-29",purity:"99.8%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:"Not Detected",pdf:"/coas/mots-c/mots-c-10mg-lot1418-coa6565.pdf"},
  {compound:"IGF-1 LR3",strength:"1mg",reportId:"COA6566",lot:"1418",received:"2026-07-15",issued:"2026-07-29",purity:"99.7%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:"Not Detected",pdf:"/coas/igf-1-lr3/igf-1-lr3-1mg-lot1418-coa6566.pdf"},
  {compound:"VIP",strength:"10mg",reportId:"COA6567",lot:"1418",received:"2026-07-15",issued:"2026-07-29",purity:"99.8%",endotoxin:"<0.05 EU/mL",heavyMetals:"<0.01 ppm",sterility:"Not Detected",pdf:"/coas/vip/vip-10mg-lot1418-coa6567.pdf"},
];
const fmtArchiveDate = iso => {
  const [y,m,d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y,m-1,d)).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
};

function COAPage() {
  const [srch, setSrch] = useState("");
  const [compoundFilter, setCompoundFilter] = useState("all");
  const [yearFilter, setYearFilter] = useState("all");
  const [panelFilter, setPanelFilter] = useState("all");
  const lastTrackedSearch = useRef("");

  const compoundOptions = useMemo(()=>Array.from(new Set(COA_ARCHIVE.map(r=>r.compound))).sort(), []);
  const yearOptions = useMemo(()=>Array.from(new Set(COA_ARCHIVE.map(r=>r.issued.slice(0,4)))).sort().reverse(), []);

  const rows = useMemo(() => {
    const term = srch.trim().toLowerCase();
    return COA_ARCHIVE
      .filter(r => compoundFilter==="all" || r.compound===compoundFilter)
      .filter(r => yearFilter==="all" || r.issued.slice(0,4)===yearFilter)
      .filter(r => {
        if (panelFilter==="all") return true;
        if (panelFilter==="sterility") return !!r.sterility;
        if (panelFilter==="heavyMetals") return !!r.heavyMetals;
        if (panelFilter==="endotoxinOnly") return !r.heavyMetals && !r.sterility;
        return true;
      })
      .filter(r => !term || r.compound.toLowerCase().includes(term) || r.reportId.toLowerCase().includes(term) || r.lot.toLowerCase().includes(term))
      .sort((a,b) => b.issued.localeCompare(a.issued) || a.compound.localeCompare(b.compound));
  }, [srch, compoundFilter, yearFilter, panelFilter]);

  useEffect(() => {
    const term = srch.trim();
    if (!term) return;
    const timer = setTimeout(() => {
      if (term.toLowerCase() !== lastTrackedSearch.current) {
        lastTrackedSearch.current = term.toLowerCase();
        trackEvent("batch_verification_search", { search_term: term, results_count: rows.length });
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [srch]);

  const selectStyle = {padding:"10px 12px",border:"1px solid "+C.mist,background:C.white,fontSize:11,color:C.navy,outline:"none",boxSizing:"border-box",width:"100%"};
  const gridCols = "1.5fr 0.7fr 1fr 1.05fr 0.8fr 1fr 1fr 1fr 0.9fr";

  return (
    <div style={{background:C.off,minHeight:"100vh"}}>
      <div style={{background:C.navy,padding:"40px 40px 32px",borderBottom:"1px solid rgba(201,168,76,0.15)"}}>
        <div style={{maxWidth:1060,margin:"0 auto"}}>
          <div style={{fontSize:9,letterSpacing:4,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:10}}>Documentation</div>
          <h1 style={{fontSize:32,fontWeight:800,lineHeight:1.2,color:C.white,fontFamily:"Georgia,serif",marginBottom:8}}>Batch Verification Center</h1>
          <p style={{fontSize:13,color:"rgba(255,255,255,0.78)",lineHeight:1.7,maxWidth:640}}>Reports in this archive list only the panels documented on that certificate. Depending on the lot, that can include HPLC purity, endotoxin (LAL), heavy metals (ICP-MS), and sterility. Panels that were not run are shown as Not Tested. White-label partners receive the batch-specific COA PDF for lots fulfilled under their brand.</p>
        </div>
      </div>
      <div style={{maxWidth:1060,margin:"0 auto",padding:"28px 40px 72px"}}>
        <div style={{marginBottom:32}}>
          <div style={{fontSize:9,letterSpacing:3,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:6}}>The Process</div>
          <h2 style={{fontSize:20,fontWeight:800,color:C.navy,fontFamily:"Georgia,serif",marginBottom:18}}>How Batch Verification Works</h2>
          <div className="coa-howitworks-grid" style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:14}}>
            {[
              {n:"01",t:"Enter Batch Number",b:"Locate the lot number printed on your bottle label or QR code."},
              {n:"02",t:"Retrieve Laboratory Results",b:"Pull the independent HPLC, sterility, LAL endotoxin, and ICP-MS heavy-metal results for that specific production lot."},
              {n:"03",t:"Verify Product Authenticity",b:"Confirm the compound, strength, and lot match the original manufacturing record."},
              {n:"04",t:"Download Certificate of Analysis (COA)",b:"Save or share the batch-specific COA PDF for your records or platform."},
            ].map(c=>(
              <div key={c.n} className="coa-howitworks-card" style={{border:"1px solid "+C.mist,background:C.white,padding:"18px 16px"}}>
                <div style={{fontSize:18,fontWeight:800,color:"rgba(201,168,76,0.4)",fontFamily:"Georgia,serif",marginBottom:10}}>{c.n}</div>
                <div style={{fontSize:12,fontWeight:700,color:C.navy,marginBottom:6,lineHeight:1.4}}>{c.t}</div>
                <div style={{fontSize:10.5,color:C.stone,lineHeight:1.6}}>{c.b}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="coa-trust-grid" style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,marginBottom:18}}>
          {["Manufactured in USA","Third Party Tested","Batch Verified","White Label Available"].map((b,i)=>(
            <div key={i} className="coa-trust-badge" style={{display:"flex",alignItems:"center",gap:6,padding:"8px 10px",background:C.white,border:"1px solid "+C.mist}}>
              <span style={{width:4,height:4,borderRadius:"50%",background:C.gold,flexShrink:0}}/>
              <span style={{fontSize:9.5,fontWeight:700,letterSpacing:0.3,color:C.navy,textTransform:"uppercase"}}>{b}</span>
            </div>
          ))}
        </div>
        <div style={{background:"#EDE9DF",border:"1px solid "+C.mist,padding:"9px 14px",marginBottom:36,fontSize:10,color:"#6B5E4A",lineHeight:1.7}}>
          <strong style={{color:C.red}}>RUO Documentation:</strong> COAs support legitimate laboratory research only. They do not constitute FDA approval for any use.
        </div>

        <div style={{marginBottom:20}}>
          <div style={{fontSize:9,letterSpacing:3,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:6}}>Historical Testing Archive</div>
          <p style={{fontSize:12,color:C.stone,lineHeight:1.8,maxWidth:760}}>This archive contains current and historical third-party laboratory reports. Testing panels have expanded over time. Each record below reflects only the analyses documented on that specific Certificate of Analysis.</p>
        </div>

        <div className="coa-filter-grid" style={{display:"grid",gridTemplateColumns:"1.4fr 1fr 1fr 1fr",gap:10,marginBottom:20}}>
          <div>
            <div style={{fontSize:9,letterSpacing:1.5,color:C.stone,textTransform:"uppercase",fontWeight:700,marginBottom:6}}>Search Compound / Report ID / Lot</div>
            <input value={srch} onChange={e=>setSrch(e.target.value)} placeholder="e.g. BPC-157, COA6558, or 1418"
              style={{width:"100%",padding:"10px 14px",border:"1px solid "+C.mist,background:C.white,fontSize:12,color:C.navy,outline:"none",boxSizing:"border-box"}}/>
          </div>
          <div>
            <div style={{fontSize:9,letterSpacing:1.5,color:C.stone,textTransform:"uppercase",fontWeight:700,marginBottom:6}}>Compound</div>
            <select value={compoundFilter} onChange={e=>setCompoundFilter(e.target.value)} style={selectStyle}>
              <option value="all">All Compounds</option>
              {compoundOptions.map(c=><option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <div style={{fontSize:9,letterSpacing:1.5,color:C.stone,textTransform:"uppercase",fontWeight:700,marginBottom:6}}>Test Year</div>
            <select value={yearFilter} onChange={e=>setYearFilter(e.target.value)} style={selectStyle}>
              <option value="all">All Years</option>
              {yearOptions.map(y=><option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div>
            <div style={{fontSize:9,letterSpacing:1.5,color:C.stone,textTransform:"uppercase",fontWeight:700,marginBottom:6}}>Testing Panel</div>
            <select value={panelFilter} onChange={e=>setPanelFilter(e.target.value)} style={selectStyle}>
              <option value="all">All Panels</option>
              <option value="sterility">Includes Sterility</option>
              <option value="heavyMetals">Includes Heavy Metals</option>
              <option value="endotoxinOnly">Endotoxin Only</option>
            </select>
          </div>
        </div>

        <div style={{border:"1px solid "+C.mist,background:C.white,overflowX:"auto"}}>
          <div style={{minWidth:900}}>
            <div style={{padding:"10px 18px",background:C.navy2,display:"grid",gridTemplateColumns:gridCols,gap:10}}>
              {["Compound","Strength","Test Date","Report ID (Lot)","Purity","Sterility","Endotoxins","Heavy Metals","COA"].map(h=>(
                <div key={h} style={{fontSize:8,letterSpacing:1.5,color:C.gold,textTransform:"uppercase",fontWeight:700}}>{h}</div>
              ))}
            </div>
            {rows.length===0 && (
              <div style={{padding:"24px 18px",fontSize:11,color:C.stone,textAlign:"center"}}>No matching records found.</div>
            )}
            {rows.map((r,i)=>(
              <div key={r.reportId} style={{padding:"10px 18px",borderBottom:"1px solid "+C.mist,background:i%2===1?C.off:C.white,display:"grid",gridTemplateColumns:gridCols,gap:10,alignItems:"center"}}>
                <div style={{fontSize:11,fontWeight:700,color:C.navy}}>{r.compound}</div>
                <div style={{fontSize:10,color:C.stone}}>{r.strength}</div>
                <div style={{fontSize:10,color:C.stone}}>{fmtArchiveDate(r.issued)}</div>
                <div style={{fontSize:9.5,color:C.stone,fontFamily:"'Courier New',monospace"}} title={r.anomaly||undefined}>
                  {r.reportId} (Lot {r.lot}){r.anomaly && <span style={{color:C.gold}}> †</span>}
                </div>
                <div style={{fontSize:10,fontWeight:700,color:C.green}}>{r.purity}</div>
                <div style={{fontSize:10,fontWeight:700,color:r.sterility?C.green:C.stone}}>{r.sterility||"Not Tested"}</div>
                <div style={{fontSize:10,fontWeight:700,color:C.green}}>{r.endotoxin}</div>
                <div style={{fontSize:10,fontWeight:700,color:r.heavyMetals?C.green:C.stone}}>{r.heavyMetals||"Not Tested"}</div>
                <a href={r.pdf} download className="btn-polish" style={{fontSize:9,color:C.gold,background:"none",border:"1px solid rgba(201,168,76,0.35)",padding:"4px 10px",cursor:"pointer",fontWeight:700,textDecoration:"none",textAlign:"center"}}>Download</a>
              </div>
            ))}
          </div>
        </div>
        {rows.some(r=>r.anomaly) && (
          <div style={{marginTop:10,fontSize:9.5,color:C.stone,lineHeight:1.6}}>
            † Lot number displayed as documented on source COA.
          </div>
        )}
        <div style={{marginTop:18,textAlign:"center",fontSize:11,color:C.stone}}>
          Full COA package for all lots available to verified wholesale partners.<br/>
          Contact sales@wholesaleuspeptides.com — 602-321-8381
        </div>
      </div>
    </div>
  );
}

// ── LEGAL PAGES ───────────────────────────────────────────────────────────────
function LegalPage({ eyebrow, title, updated, intro, sections, note }) {
  return (
    <div style={{background:C.off,minHeight:"100vh"}}>
      <div style={{background:C.navy,padding:"40px 40px 32px",borderBottom:"1px solid rgba(201,168,76,0.15)"}}>
        <div style={{maxWidth:780,margin:"0 auto"}}>
          <div style={{fontSize:9,letterSpacing:4,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:10}}>{eyebrow}</div>
          <h1 style={{fontSize:32,fontWeight:800,lineHeight:1.2,color:C.white,fontFamily:"Georgia,serif",marginBottom:8}}>{title}</h1>
          <p style={{fontSize:11,color:"rgba(255,255,255,0.4)",letterSpacing:0.5}}>Last Updated: {updated}</p>
        </div>
      </div>
      <div style={{maxWidth:780,margin:"0 auto",padding:"44px 40px 72px"}}>
        {intro && <p style={{fontSize:12,color:C.stone,lineHeight:1.9,marginBottom:30}}>{intro}</p>}
        {sections.map(({t,b})=>(
          <div key={t} style={{marginBottom:24,paddingBottom:24,borderBottom:"1px solid "+C.mist}}>
            <div style={{display:"flex",gap:14,alignItems:"flex-start"}}>
              <div style={{width:3,minWidth:3,height:16,background:C.gold,marginTop:3,flexShrink:0}}/>
              <div>
                <h2 style={{fontSize:14,fontWeight:700,color:C.navy,fontFamily:"Georgia,serif",marginBottom:8}}>{t}</h2>
                <p style={{fontSize:12,color:C.stone,lineHeight:1.9,whiteSpace:"pre-line"}}>{b}</p>
              </div>
            </div>
          </div>
        ))}
        {note && (
          <div style={{background:"#EDE9DF",border:"1px solid "+C.mist,padding:"14px 18px",fontSize:11,color:"#6B5E4A",lineHeight:1.9}}>
            {note}
          </div>
        )}
      </div>
    </div>
  );
}

const LEGAL_UPDATED = "January 1, 2026";

function PrivacyPolicyPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Privacy Policy"
      updated={LEGAL_UPDATED}
      intro="WholesaleUSPeptides.com is a B2B wholesale manufacturing platform serving qualified business purchasers — distributors, researchers, and private-label brands. This policy explains what information we collect through the platform and how it is used."
      sections={[
        {t:"Information We Collect", b:"We collect information you submit directly: full name, company name, business email, phone number, business type, products of interest, and estimated order or production volume. We also collect standard technical data automatically, such as IP address, browser/device type, and pages viewed."},
        {t:"Lead Forms", b:"Information submitted through Partner Access, Request a Quote, Contact, and White Label Application forms is used solely to verify wholesale eligibility, respond to inquiries, prepare manufacturing quotes, and process applications. We do not sell submitted business information to third parties."},
        {t:"Analytics", b:"We use Google Analytics (GA4) to understand aggregate platform usage — such as page views and conversion events like quote requests, catalog downloads, and application submissions — so we can improve the wholesale experience. Analytics data does not include information beyond what is voluntarily submitted through forms."},
        {t:"Cookies", b:"The platform uses cookies and local storage to support analytics and to remember partner-access status on returning visits. See our Cookie Policy for full detail on the categories of cookies used."},
        {t:"Contact Information", b:"Questions about this Privacy Policy or requests regarding your business information can be directed to support@wholesaleuspeptides.com."},
      ]}
      note="This Privacy Policy applies to qualified business purchasers interacting with the WholesaleUSPeptides.com wholesale manufacturing platform and does not extend rights to individual consumers, as the platform is not intended for direct-to-consumer use."
    />
  );
}

function TermsOfServicePage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Terms of Service"
      updated={LEGAL_UPDATED}
      intro="These Terms of Service govern access to and use of the WholesaleUSPeptides.com wholesale manufacturing platform. By accessing the platform, you agree to the terms below."
      sections={[
        {t:"Qualified Business Purchasers Only", b:"This platform is restricted to licensed wholesale buyers, distributors, research organizations, and private-label brands aged 18 and over. It is not intended for individual consumers. A minimum order of 3 units per SKU is enforced on all orders."},
        {t:"No Guarantee of Product Availability", b:"Product inventory, SKUs, and formulations are subject to change without notice. Submitting a quote request, partner access form, or white-label application does not guarantee product availability or order fulfillment. All orders are subject to internal review prior to acceptance."},
        {t:"Pricing Subject to Change", b:"All pricing tiers displayed on this platform are subject to change without notice. Quoted pricing is valid for a limited period and is subject to confirmation at the time an order is placed."},
        {t:"Manufacturing Timelines May Vary", b:"Quote turnaround and manufacturing lead times referenced on this platform are estimates only. Actual production and fulfillment timelines may vary based on order volume, custom formulation requirements, white-label specifications, and supply conditions."},
        {t:"Payment Terms", b:"WholesaleUSPeptides.com accepts ACH bank transfer and Zelle. Credit and debit cards are not accepted, and net terms are not offered. Customers are responsible for any sending limits imposed by their own financial institution. In-stock orders are due in full before fulfillment. Custom production orders require a 50% deposit to begin production once approved, with the remaining 50% due before shipment. Orders are held until payment clears."},
        {t:"Governing Law & Jurisdiction", b:"These Terms are governed by the laws of the United States and the state in which WholesaleUSPeptides.com's manufacturing operations are domiciled, without regard to conflict-of-law principles. Any dispute arising from use of this platform is subject to the exclusive jurisdiction of the courts located in that state."},
        {t:"Limitation of Liability", b:"WholesaleUSPeptides.com is not liable for indirect, incidental, or consequential damages arising from use of this platform, including delays in manufacturing, changes in pricing, or unavailability of product."},
      ]}
    />
  );
}

function DisclaimerPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Disclaimer"
      updated={LEGAL_UPDATED}
      intro="The following disclaimer applies to all products, pricing, and information presented on the WholesaleUSPeptides.com wholesale manufacturing platform."
      sections={[
        {t:"Research Applications Only", b:"All products offered through this platform are Research Use Only (RUO). They are not approved by the U.S. FDA for any clinical, diagnostic, or therapeutic use, and are not drugs, supplements, or medical devices."},
        {t:"Not for Direct Consumer Sale", b:"WholesaleUSPeptides.com is a wholesale platform serving qualified business purchasers — distributors, research organizations, and private-label brands. Products are not offered for sale to individual end consumers."},
        {t:"Compliance Is the Purchaser's Responsibility", b:"Purchasers and partners are solely responsible for ensuring that their use, resale, and distribution of products comply with all applicable federal, state, local, and international laws in their jurisdiction."},
        {t:"Educational Information Only", b:"Manufacturing standards, certificates of analysis, product descriptions, and other content on this platform are provided for general informational and educational purposes only. Nothing on this platform constitutes medical, legal, or regulatory advice."},
      ]}
      note="By using this platform, you acknowledge that all compounds are intended solely for legitimate research by qualified professionals aged 18 and over, and not for human or veterinary use."
    />
  );
}

function CookiePolicyPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Cookie Policy"
      updated={LEGAL_UPDATED}
      intro="This Cookie Policy explains the categories of cookies and similar technologies used across the WholesaleUSPeptides.com wholesale manufacturing platform."
      sections={[
        {t:"Analytics Cookies", b:"We use Google Analytics (GA4) cookies and identifiers to measure aggregate platform usage, including page views and conversion events such as quote requests, catalog downloads, and application submissions. This data helps us improve the wholesale experience."},
        {t:"Functional Cookies", b:"Functional cookies support core platform features, including the business-purchaser qualification gate and form session state, so the platform behaves correctly as you navigate between pages."},
        {t:"User Preferences", b:"Local storage is used to remember partner-access status on returning visits, so verified partners are not required to resubmit access forms each session."},
        {t:"Managing Cookies", b:"You can control or clear cookies through your browser settings at any time. Disabling cookies may limit certain platform features, such as retaining partner access between visits."},
      ]}
    />
  );
}

// ── AGE GATE ──────────────────────────────────────────────────────────────────
function Gate({ ok }) {
  const [no, setNo] = useState(false);
  return (
    <div style={{position:"fixed",inset:0,zIndex:9999,background:"#030D18",display:"flex",alignItems:"center",justifyContent:"center",padding:20}}>
      <div style={{maxWidth:500,width:"100%",border:"1px solid rgba(201,168,76,0.3)",padding:"48px 44px",background:"#071424",textAlign:"center",fontFamily:FONT}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:12,marginBottom:28}}>
          <div style={{width:40,height:1,background:"rgba(201,168,76,0.35)"}}/>
          <div style={{fontSize:9,letterSpacing:4,color:C.gold,textTransform:"uppercase",fontWeight:700}}>Research Use Only</div>
          <div style={{width:40,height:1,background:"rgba(201,168,76,0.35)"}}/>
        </div>
        <div style={{fontSize:22,fontWeight:800,color:C.white,marginBottom:4,fontFamily:"Georgia,serif",letterSpacing:-0.3}}>WholesaleUSPeptides.com</div>
        <div style={{fontSize:10,color:C.gold,letterSpacing:3,textTransform:"uppercase",marginBottom:26,opacity:0.75}}>Wholesale Manufacturing Platform</div>
        {!no ? (
          <>
            <p style={{fontSize:12,color:"rgba(255,255,255,0.5)",lineHeight:1.9,marginBottom:26}}>
              By entering this site, I confirm that I am 18 years of age or older and understand that products offered by WholesaleUSPeptides.com are intended solely for laboratory research purposes.
            </p>
            <button onClick={ok} className="btn-polish" style={{display:"block",width:"100%",padding:"14px 0",marginBottom:10,background:C.gold,border:"none",color:"#05111F",fontSize:11,fontWeight:800,letterSpacing:2.5,textTransform:"uppercase",cursor:"pointer"}}>
              I Understand — Enter Site
            </button>
            <button onClick={()=>setNo(true)} className="btn-polish" style={{display:"block",width:"100%",padding:"11px 0",background:"transparent",border:"1px solid rgba(255,255,255,0.35)",color:"rgba(255,255,255,0.88)",fontSize:12,cursor:"pointer"}}>
              I Do Not Qualify — Exit
            </button>
            <div style={{marginTop:22,fontSize:12,color:"rgba(255,255,255,0.78)",lineHeight:1.7}}>
              By entering you confirm compliance with all applicable federal, state, and local regulations.
            </div>
          </>
        ) : (
          <div>
            <p style={{fontSize:12,color:"rgba(255,100,100,0.7)",marginBottom:14}}>Access is restricted to qualified wholesale professionals aged 18+.</p>
            <a href="https://www.google.com" style={{fontSize:11,color:"rgba(255,255,255,0.25)"}}>Return to a safe page</a>
          </div>
        )}
      </div>
    </div>
  );
}

// ── CART DRAWER ───────────────────────────────────────────────────────────────
function CartDrawer({ cart, setCart, open, setOpen, setPage }) {
  const total = cart.reduce((s,i) => s + (unitPriceFor(i.variant,i.qty,i.p.c)||0)*i.qty, 0);
  const units = cart.reduce((s,i) => s + i.qty, 0);
  const [contact, setContact] = useState(EMPTY_ORDER_CONTACT);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [submitError, setSubmitError] = useState("");
  // A cart change means this is a new/edited order — clear any prior
  // submitted/error state so the customer can submit again, but keep
  // whatever contact info they already entered.
  useEffect(() => { setSent(false); setSubmitError(""); }, [cart]);

  const setContactField = (k, v) => setContact(c => ({ ...c, [k]: v }));
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email);
  const contactComplete = contact.name.trim() && contact.company.trim() && emailValid;
  const canSubmit = contactComplete && !submitting && !sent && cart.length > 0;

  const submitOrder = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      await submitOrderRequest(cart, total, units, contact);
      setSent(true);
      trackEvent("quote_requested", { units, value: total });
    } catch (err) {
      // Cart and contact info are left exactly as entered so the customer
      // can retry without losing their order.
      setSubmitError(formErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const upd = (pid, vid, qty) => {
    if (qty < DEFAULT_MIN_QTY) { setCart(p => p.filter(i => !(i.p.id===pid && i.variant.id===vid))); return; }
    // Defense-in-depth: block +/- from ever pushing a line into a state
    // (large-volume threshold, custom production) that requires consultation
    // instead of standard checkout.
    const item = cart.find(i => i.p.id===pid && i.variant.id===vid);
    if (item && !isPurchasable(item.variant, qty)) return;
    // The tier/unit price must always be recomputed from the new quantity —
    // never left at whatever tier applied when the line was first added.
    setCart(p => p.map(i => (i.p.id===pid && i.variant.id===vid) ? {...i,qty,tier:resolveTier(i.variant,qty)} : i));
  };
  return (
    <>
      {open && <div onClick={()=>setOpen(false)} style={{position:"fixed",inset:0,background:"rgba(3,13,24,0.72)",zIndex:800}}/>}
      <div className="cart-drawer" role="dialog" aria-modal="true" aria-label="Wholesale order" style={{position:"fixed",top:0,right:0,height:"100vh",background:C.white,zIndex:900,transform:open?"translateX(0)":"translateX(100%)",transition:"transform 0.3s ease",display:"flex",flexDirection:"column",fontFamily:FONT,boxShadow:"-4px 0 32px rgba(0,0,0,0.22)"}}>
        <div style={{padding:"15px 22px",borderBottom:"1px solid "+C.mist,display:"flex",justifyContent:"space-between",alignItems:"center",background:C.navy}}>
          <div>
            <div style={{fontSize:9,letterSpacing:3,color:C.gold,textTransform:"uppercase",marginBottom:2}}>Wholesale Order</div>
            <div style={{fontSize:15,color:C.white,fontFamily:"Georgia,serif"}}>Quote — {units} units</div>
          </div>
          <button type="button" onClick={()=>setOpen(false)} aria-label="Close order" style={{background:"none",border:"none",fontSize:22,color:"rgba(255,255,255,0.85)",cursor:"pointer",lineHeight:1}}>x</button>
        </div>
        <div style={{padding:"10px 22px 0"}}>
          <div style={{padding:"8px 12px",background:"#EDE9DF",border:"1px solid "+C.mist,fontSize:10,color:"#6B5E4A",lineHeight:1.6}}>
            <strong style={{color:C.red}}>RUO:</strong> Laboratory research purposes only. Not for human or veterinary use. Not FDA approved. ACH or Zelle payment accepted. Orders held until payment clears.
          </div>
        </div>
        <div style={{flex:1,overflowY:"auto",padding:"12px 22px"}}>
          {cart.length===0 ? (
            <div style={{padding:"20px 0 8px"}}>
              <div style={{textAlign:"center",marginBottom:22}}>
                <div style={{fontSize:20,fontWeight:800,fontFamily:"Georgia,serif",color:C.navy,marginBottom:8,lineHeight:1.2}}>Request Wholesale Pricing</div>
                <div style={{fontSize:12,color:C.stone,lineHeight:1.6,maxWidth:300,margin:"0 auto"}}>Receive pricing tiers, MOQ requirements, white label options, and manufacturing timelines.</div>
              </div>

              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:18}}>
                {["Batch Verified","Manufactured in USA","White Label Available","Third-Party Tested"].map((b,i)=>(
                  <div key={i} style={{display:"flex",alignItems:"center",gap:6,padding:"8px 10px",background:C.off,border:"1px solid "+C.mist}}>
                    <span style={{width:4,height:4,borderRadius:"50%",background:C.gold,flexShrink:0}}/>
                    <span style={{fontSize:9.5,fontWeight:700,letterSpacing:0.3,color:C.navy,textTransform:"uppercase"}}>{b}</span>
                  </div>
                ))}
              </div>

              <div style={{textAlign:"center",fontSize:11,color:C.gold,fontWeight:600,marginBottom:20}}>
                Our wholesale team will follow up with you.
              </div>

              <div style={{background:C.off,border:"1px solid "+C.mist,padding:"14px 16px",marginBottom:20}}>
                <div style={{fontSize:10,letterSpacing:1.5,fontWeight:700,color:C.navy,textTransform:"uppercase",marginBottom:10}}>After submission you'll receive:</div>
                {["Wholesale pricing tiers","Product availability","White label options","Production timelines","Minimum order requirements"].map((t,i)=>(
                  <div key={i} style={{display:"flex",alignItems:"flex-start",gap:8,marginBottom:i<4?7:0}}>
                    <span style={{color:C.gold,fontSize:11,marginTop:1}}>•</span>
                    <span style={{fontSize:11.5,color:C.ink,lineHeight:1.5}}>{t}</span>
                  </div>
                ))}
              </div>

              <div style={{textAlign:"center"}}>
                <div style={{fontSize:11,color:C.mist,marginBottom:10}}>Add compounds from the catalog to begin.</div>
                {setPage && (
                  <button onClick={()=>{ setOpen(false); setPage("catalog"); }} className="btn-polish" style={{background:C.navy,color:C.gold,border:"none",padding:"11px 22px",fontSize:11,fontWeight:700,letterSpacing:1,textTransform:"uppercase",cursor:"pointer"}}>Browse Catalog</button>
                )}
              </div>
            </div>
          ) : cart.map(({p,variant,qty,tier})=>{
            const up = unitPriceFor(variant, qty, p.c);
            return (
            <div key={p.id+"-"+variant.id} style={{display:"flex",gap:12,paddingBottom:14,marginBottom:14,borderBottom:"1px solid "+C.mist}}>
              <div style={{width:54,height:54,background:"#F8F7F3",flexShrink:0,overflow:"hidden",display:"flex",alignItems:"center",justifyContent:"center"}}>
                <MasterImage file={masterFileFor(p.c)} alt={p.n} sizes="54px" style={{width:"100%",height:"100%",objectFit:"contain",padding:"4px",boxSizing:"border-box"}}/>
              </div>
              <div style={{flex:1}}>
                <div style={{fontSize:12,fontWeight:700,color:C.navy}}>{p.n}</div>
                <div style={{fontSize:10,color:C.stone,marginBottom:6}}>{variant.s} — {hasPrice(up)?fmt(up)+"/unit":NO_PRICE_LABEL}</div>
                <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                  <div style={{display:"flex",alignItems:"center",gap:5}}>
                    <button type="button" aria-label={`Decrease quantity of ${p.n}`} onClick={()=>upd(p.id,variant.id,qty-1)} style={{width:32,height:32,background:C.off,border:"1px solid "+C.mist,cursor:"pointer",color:C.navy,fontSize:16,display:"flex",alignItems:"center",justifyContent:"center"}}>-</button>
                    <span style={{fontSize:13,color:C.navy,minWidth:22,textAlign:"center"}}>{qty}</span>
                    <button type="button" aria-label={`Increase quantity of ${p.n}`} onClick={()=>upd(p.id,variant.id,qty+1)} style={{width:32,height:32,background:C.off,border:"1px solid "+C.mist,cursor:"pointer",color:C.navy,fontSize:16,display:"flex",alignItems:"center",justifyContent:"center"}}>+</button>
                  </div>
                  <div style={{fontSize:12,fontWeight:700,color:C.navy}}>{hasPrice(up)?fmt(up*qty):NO_PRICE_LABEL}</div>
                </div>
              </div>
              <button onClick={()=>setCart(prev=>prev.filter(i=>!(i.p.id===p.id && i.variant.id===variant.id)))} style={{background:"none",border:"none",color:C.mist,cursor:"pointer",fontSize:18,alignSelf:"flex-start",lineHeight:1}}>x</button>
            </div>
          );})}
        </div>
        {cart.length>0 && (
          <div style={{padding:"16px 22px",borderTop:"1px solid "+C.mist}}>
            {/* Line subtotals */}
            <div style={{marginBottom:14}}>
              {cart.map(({p,variant,qty,tier})=>{
                const up=unitPriceFor(variant,qty,p.c);
                return (
                  <div key={p.id+"-"+variant.id} style={{display:"flex",justifyContent:"space-between",fontSize:11,color:C.stone,padding:"4px 0",borderBottom:"1px solid "+C.mist}}>
                    <span style={{maxWidth:200,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{p.n} {variant.s} x{qty}</span>
                    <span style={{fontWeight:600,color:C.navy,flexShrink:0,marginLeft:8}}>{hasPrice(up)?fmt(up*qty):NO_PRICE_LABEL}</span>
                  </div>
                );
              })}
            </div>
            {/* Subtotal */}
            <div style={{display:"flex",justifyContent:"space-between",padding:"6px 0",borderBottom:"1px solid "+C.mist,fontSize:12,color:C.stone}}>
              <span>Subtotal ({units} units)</span>
              <span style={{fontWeight:600,color:C.navy}}>{hasPrice(total)?fmt(total):NO_PRICE_LABEL}</span>
            </div>
            {/* Tax */}
            <div style={{display:"flex",justifyContent:"space-between",padding:"6px 0",borderBottom:"1px solid "+C.mist,fontSize:12,color:C.stone}}>
              <span>Tax</span>
              <span style={{fontSize:11,color:C.stone,fontStyle:"italic"}}>Calculated at checkout</span>
            </div>
            {/* Shipping */}
            <div style={{display:"flex",justifyContent:"space-between",padding:"6px 0",borderBottom:"1px dashed "+C.mist,fontSize:12,color:C.stone}}>
              <span>Shipping</span>
              <span style={{fontSize:11,color:C.stone,fontStyle:"italic"}}>Calculated at checkout</span>
            </div>
            {/* Order total */}
            <div style={{display:"flex",justifyContent:"space-between",padding:"10px 0",marginTop:2}}>
              <span style={{fontSize:15,fontFamily:"Georgia,serif",fontWeight:700,color:C.navy}}>Order Total</span>
              <div style={{textAlign:"right"}}>
                <div style={{fontSize:18,fontWeight:800,color:C.navy}}>{hasPrice(total)?fmt(total):NO_PRICE_LABEL}</div>
                <div style={{fontSize:9,color:C.stone,marginTop:1}}>+ tax & shipping</div>
              </div>
            </div>
            {/* Payment due — every line in this cart is an in-stock item
                (custom-production SKUs cannot be added here), so the full
                order total is due before fulfillment. */}
            <div style={{padding:"10px 14px",background:C.off,border:"1px solid "+C.mist,marginBottom:12}}>
              <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:C.stone}}>
                <span>In-Stock Items — Due in Full</span>
                <span style={{fontWeight:700,color:C.navy}}>{hasPrice(total)?fmt(total):NO_PRICE_LABEL}</span>
              </div>
            </div>
            <div style={{padding:"7px 12px",background:C.navy,marginBottom:10,fontSize:9,color:C.gold,fontWeight:700,letterSpacing:1,textAlign:"center"}}>ACH · Zelle — No Credit or Debit Cards</div>

            {!sent && (
              <div style={{marginBottom:12}}>
                <div style={{fontSize:9,letterSpacing:1.5,fontWeight:700,color:C.navy,textTransform:"uppercase",marginBottom:8}}>Your Information</div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:8}}>
                  <input aria-label="Full name" autoComplete="name" placeholder="Full Name" value={contact.name} onChange={e=>setContactField("name",e.target.value)} style={cartInputStyle} disabled={submitting}/>
                  <input aria-label="Company name" autoComplete="organization" placeholder="Company Name" value={contact.company} onChange={e=>setContactField("company",e.target.value)} style={cartInputStyle} disabled={submitting}/>
                </div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                  <input aria-label="Business email" type="email" autoComplete="email" placeholder="Business Email" value={contact.email} onChange={e=>setContactField("email",e.target.value)} style={cartInputStyle} disabled={submitting}/>
                  <input aria-label="Phone" autoComplete="tel" placeholder="Phone (optional)" value={contact.phone} onChange={e=>setContactField("phone",e.target.value)} style={cartInputStyle} disabled={submitting}/>
                </div>
              </div>
            )}

            {submitError && (
              <div style={{padding:"9px 12px",background:"rgba(139,46,46,0.08)",border:"1px solid "+C.red,color:C.red,fontSize:10,lineHeight:1.6,marginBottom:10}}>
                {submitError} Your order and contact information have been kept — just click submit again.
              </div>
            )}

            <button onClick={submitOrder} disabled={!canSubmit} style={{width:"100%",padding:"12px 0",background:sent?C.navy:(canSubmit?C.navy:"#8E96A1"),border:"none",color:C.white,fontSize:12,fontWeight:700,letterSpacing:1.4,textTransform:"uppercase",cursor:canSubmit?"pointer":"not-allowed",marginBottom:7}}>
              {sent ? "Request Submitted" : submitting ? "Submitting..." : "Submit For Review"}
            </button>
            <div style={{fontSize:9,color:C.stone,textAlign:"center",lineHeight:1.6,marginBottom:8}}>Orders are reviewed before fulfillment. Payment initiation does not guarantee approval. Business information, inventory availability, and compliance requirements are verified prior to processing.</div>
            <div style={{fontSize:9,color:C.stone,textAlign:"center",lineHeight:1.6}}>Tax and shipping calculated before final invoice.</div>
          </div>
        )}
      </div>
    </>
  );
}

function ContactPage({ onQuote, setPage }) {
  return (
    <div style={{background:C.off,minHeight:"60vh"}}>
      <div className="page-pad" style={{background:C.navy,padding:"40px 40px 32px",borderBottom:"1px solid rgba(201,168,76,0.15)"}}>
        <div style={{maxWidth:960,margin:"0 auto"}}>
          <div style={{fontSize:11,letterSpacing:3,color:C.gold,textTransform:"uppercase",fontWeight:700,marginBottom:10}}>Wholesale Sales</div>
          <h1 style={{fontSize:32,fontWeight:800,color:C.white,fontFamily:"Georgia,serif",marginBottom:8}}>Contact</h1>
          <p style={{fontSize:14,color:"rgba(255,255,255,0.78)",lineHeight:1.7,maxWidth:560,margin:0}}>Bulk orders, white label, and batch documentation for qualified wholesale buyers.</p>
        </div>
      </div>
      <div className="page-pad contact-grid" style={{maxWidth:960,margin:"0 auto",padding:"36px 40px 72px",display:"grid",gridTemplateColumns:"0.9fr 1.1fr",gap:28,alignItems:"start"}}>
        <div>
          <h2 style={{fontFamily:"Georgia,serif",fontSize:22,color:C.navy,marginTop:0}}>Talk with sales</h2>
          <p style={{fontSize:15,lineHeight:1.7}}><a href={`mailto:${SALES_EMAIL}`}>{SALES_EMAIL}</a></p>
          <p style={{fontSize:15,lineHeight:1.7}}><a href={`tel:${SALES_PHONE_TEL}`}>{SALES_PHONE}</a></p>
          <p style={{fontSize:13,color:C.stone,lineHeight:1.7}}>Privacy requests: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></p>
          <p style={{fontSize:13,color:C.stone,lineHeight:1.7}}>Research use only. Not for human or veterinary use. Payment methods shown at checkout are ACH and Zelle.</p>
          <div style={{display:"flex",flexDirection:"column",gap:8,marginTop:18,maxWidth:280}}>
            <button type="button" onClick={onQuote} className="btn-polish" style={{padding:"12px 16px",background:C.gold,border:"none",color:C.navy,fontWeight:800,letterSpacing:1,textTransform:"uppercase",cursor:"pointer"}}>Request a Quote</button>
            <button type="button" onClick={()=>setPage("catalog")} className="btn-polish" style={{padding:"12px 16px",background:C.navy,border:"none",color:C.white,fontWeight:700,cursor:"pointer"}}>View Catalog</button>
            <button type="button" onClick={()=>setPage("wl")} className="btn-polish" style={{padding:"12px 16px",background:"transparent",border:"1px solid "+C.navy,color:C.navy,fontWeight:700,cursor:"pointer"}}>White Label Program</button>
          </div>
        </div>
        <div style={{background:C.white,border:"1px solid "+C.mist,padding:24}}>
          <ContactForm idPrefix="contact-page"/>
        </div>
      </div>
    </div>
  );
}

function NotFoundPage({ setPage }) {
  return (
    <div className="page-pad" style={{background:C.off,minHeight:"50vh",padding:"72px 24px",textAlign:"center"}}>
      <h1 style={{fontFamily:"Georgia,serif",color:C.navy,fontSize:36,marginBottom:8}}>Page not found</h1>
      <p style={{color:C.stone,fontSize:15,maxWidth:460,margin:"0 auto 24px",lineHeight:1.7}}>That address is not on this site.</p>
      <div style={{display:"flex",gap:10,justifyContent:"center",flexWrap:"wrap"}}>
        <button type="button" onClick={()=>setPage("home")} style={{padding:"12px 18px",background:C.gold,border:"none",color:C.navy,fontWeight:800,cursor:"pointer"}}>Home</button>
        <button type="button" onClick={()=>setPage("catalog")} style={{padding:"12px 18px",background:C.navy,border:"none",color:C.white,fontWeight:700,cursor:"pointer"}}>Catalog</button>
        <button type="button" onClick={()=>setPage("contact")} style={{padding:"12px 18px",background:"transparent",border:"1px solid "+C.navy,color:C.navy,fontWeight:700,cursor:"pointer"}}>Contact</button>
      </div>
    </div>
  );
}

export default function App() {
  const [gated, setGated] = useState(() => {
    try { return sessionStorage.getItem("wsp_ruo_ack") !== "1"; } catch { return true; }
  });
  const [cart,  setCart]  = useState([]);
  const [copen, setCopen] = useState(false);
  const [page,  setPageState] = useState(() => pageIdFromPath(window.location.pathname));
  const [partnerAccess, setPartnerAccess] = useState(() => {
    try { return JSON.parse(localStorage.getItem(PARTNER_ACCESS_KEY)); } catch { return null; }
  });
  const [partnerModalOpen, setPartnerModalOpen] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [quotePreset, setQuotePreset] = useState("");
  const headerRef = useRef(null);
  const [consultationRequest, setConsultationRequest] = useState(null);
  const [navOpen, setNavOpen] = useState(false);
  const [productsMenuOpen, setProductsMenuOpen] = useState(false);
  const [catalogCategory, setCatalogCategory] = useState(null);
  const partnerUnlocked = !!partnerAccess?.unlocked;
  const unlockPartnerAccess = (lead) => {
    const record = { unlocked: true, lead, unlockedAt: new Date().toISOString() };
    localStorage.setItem(PARTNER_ACCESS_KEY, JSON.stringify(record));
    setPartnerAccess(record);
  };
  const count = cart.reduce((s,i)=>s+i.qty,0);

  const setPage = (id) => {
    // Any normal navigation lands on the catalog unfiltered — only
    // goToCatalogCategory below sets a filtered arrival.
    setCatalogCategory(null);
    setPageState(id);
    setNavOpen(false);
    setProductsMenuOpen(false);
    const path = (PAGES[id] || PAGES.home).path;
    if (path && window.location.pathname !== path) window.history.pushState({page:id}, "", path);
    window.scrollTo(0, 0);
  };
  const openQuote = (products = "") => {
    setQuotePreset(products || "");
    setQuoteModalOpen(true);
    setNavOpen(false);
  };
  const acknowledgeGate = () => {
    try { sessionStorage.setItem("wsp_ruo_ack", "1"); } catch { /* private mode */ }
    setGated(false);
  };

  // Used by both the homepage quick-link cards and the header's "All
  // Products" menu: navigates to the catalog pre-filtered to the given
  // category. Kept separate from setPage (rather than calling it) so its
  // category isn't clobbered by setPage's own reset-to-unfiltered line
  // above.
  const goToCatalogCategory = (cat) => {
    setCatalogCategory(cat);
    setPageState("catalog");
    setNavOpen(false);
    setProductsMenuOpen(false);
    const path = PAGES.catalog.path;
    if (window.location.pathname !== path) window.history.pushState({page:"catalog"}, "", path);
  };

  // Single source of truth for the "All Products" menu, shared verbatim
  // between the desktop dropdown and the mobile panel below so the two
  // can never drift apart. "View Full Catalog" reuses the exact same
  // unfiltered navigation as every other plain nav link.
  const productMenuItems = [
    { label: "Peptides", href: "/catalog", onSelect: () => goToCatalogCategory("Peptides") },
    { label: "Bio Regulators", href: "/catalog", onSelect: () => goToCatalogCategory("Bio Regulators") },
    { label: "Sprays, Creams & Capsules", href: "/catalog", onSelect: () => goToCatalogCategory(SPRAYS_CREAMS_CAPSULES) },
    { label: "Custom Production", href: "/catalog", onSelect: () => goToCatalogCategory(CUSTOM_PRODUCTION_FILTER) },
    { label: "View Full Catalog", href: "/catalog", onSelect: () => setPage("catalog") },
  ];
  const desktopLink = (active) => ({
    background: "none",
    border: "none",
    padding: "0 13px",
    height: 62,
    display: "inline-flex",
    alignItems: "center",
    fontSize: 12,
    fontWeight: 600,
    color: active ? C.gold : "rgba(255,255,255,0.82)",
    borderBottom: active ? "2px solid " + C.gold : "2px solid transparent",
    cursor: "pointer",
    whiteSpace: "nowrap",
    letterSpacing: 0.2,
    boxSizing: "border-box",
  });
  const mobileLink = (active) => ({
    background: "none",
    border: "none",
    borderBottom: "1px solid rgba(255,255,255,0.08)",
    padding: "14px 20px",
    minHeight: 48,
    display: "block",
    textAlign: "left",
    fontSize: 16,
    fontWeight: 600,
    color: active ? C.gold : "rgba(255,255,255,0.9)",
  });

  useEffect(() => {
    const onPop = () => setPageState(pageIdFromPath(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Standard hygiene for an app that drives its own navigation via
  // history.pushState: stop the browser from trying to auto-restore a
  // scroll offset on back/forward through these entries, since we manage
  // scroll ourselves. (Measured directly: this alone does not explain or
  // fix the quick-link scroll bug below — the browser's own
  // pushState-triggered restoration was ruled out as its cause.)
  useEffect(() => {
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
  }, []);

  // This is a client-rendered page swap, not a real navigation, so the
  // browser keeps whatever scroll position it had on the home page —
  // which is why a quick-link click from deep in the "What We Supply"
  // section was landing users partway (or further) down the catalog
  // instead of at its top. Scoped to catalogCategory specifically so it
  // only fires for these quick links, not for setPage's normal catalog
  // navigation (nav bar, footer CTAs, etc.), which isn't reported broken.
  //
  // A single scrollTo(0,0) in useLayoutEffect (which runs before paint)
  // is not enough on its own: a real quick-link click is reached by
  // physically scrolling down the page first, and on touch devices that
  // scroll gesture's momentum/deceleration can still be settling when the
  // tap lands. That in-flight momentum keeps adjusting the scroll offset
  // for a few frames after our own call, overriding it — confirmed here
  // by instrumenting a click and logging every scrollY change: the
  // position briefly snapped back to its exact pre-click value a couple
  // of frames after being reset to 0. Re-asserting the scroll position on
  // each of the next several frames (instead of once) wins that race
  // without guessing at a fixed delay, and stops on its own once the
  // window has passed.
  useLayoutEffect(() => {
    if (!catalogCategory) return;
    window.scrollTo(0, 0);
    let framesLeft = 12; // ~200ms at 60fps — comfortably outlasts residual scroll momentum
    let handle = requestAnimationFrame(function reassert() {
      window.scrollTo(0, 0);
      if (--framesLeft > 0) handle = requestAnimationFrame(reassert);
    });
    return () => cancelAnimationFrame(handle);
  }, [catalogCategory]);

  useEffect(() => {
    if (typeof window.gtag !== "function") return;
    const cfg = PAGES[page] || PAGES.home;
    window.gtag("event", "page_view", {
      page_path: cfg.path,
      page_title: cfg.title,
      page_location: window.location.origin + cfg.path,
    });
  }, [page]);

  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const apply = () => document.documentElement.style.setProperty("--site-header-height", `${el.offsetHeight}px`);
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(el);
    return () => observer.disconnect();
  }, [gated, page]);

  useEffect(() => {
    const cfg = PAGES[page] || PAGES.notFound;
    const fullTitle = cfg.seoTitle.includes("WholesaleUSPeptides.com") ? cfg.seoTitle : `${cfg.seoTitle} | WholesaleUSPeptides.com`;
    const noindex = ["orderStatus","adminLogin","adminOrders","adminOrderDetail","notFound"].includes(page);
    const url = !cfg.path || noindex ? SITE_URL + "/" : SITE_URL + (cfg.path === "/" ? "/" : cfg.path);
    const image = SITE_URL + "/images/og-cover.jpg";
    document.title = fullTitle;
    upsertMeta("name", "description", cfg.description);
    upsertMeta("name", "robots", noindex ? "noindex, nofollow" : "index, follow");
    upsertCanonical(url);
    upsertMeta("property", "og:type", "website");
    upsertMeta("property", "og:site_name", "WholesaleUSPeptides.com");
    upsertMeta("property", "og:title", fullTitle);
    upsertMeta("property", "og:description", cfg.description);
    upsertMeta("property", "og:url", url);
    upsertMeta("property", "og:image", image);
    upsertMeta("name", "twitter:card", "summary_large_image");
    upsertMeta("name", "twitter:title", fullTitle);
    upsertMeta("name", "twitter:description", cfg.description);
    upsertMeta("name", "twitter:image", image);
    upsertJsonLd("breadcrumb-jsonld", (!cfg.path || page === "home" || noindex) ? null : {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL + "/" },
        { "@type": "ListItem", position: 2, name: cfg.title, item: SITE_URL + cfg.path },
      ],
    });
    upsertJsonLd("catalog-jsonld", page === "catalog" ? catalogJsonLd() : null);
  }, [page]);

  // Order-status and admin pages are standalone experiences (their own
  // header, no site nav/footer/cart) and are never gated behind the RUO
  // entry screen — a customer checking their order or an admin signing in
  // isn't "browsing the catalog."
  if (page === "orderStatus") return <OrderStatusPage/>;
  if (page === "adminLogin") return <AdminLoginPage/>;
  if (page === "adminOrders") return <AdminOrdersListPage/>;
  if (page === "adminOrderDetail") return <AdminOrderDetailPage/>;

  const addToCart = (p, variant, qty) => {
    // Defense-in-depth: a Custom Production variant or a quantity that
    // crosses the large-volume threshold must never reach the cart, even if
    // this is ever called from somewhere other than the gated "Add to
    // Order" button (which already only renders when isPurchasable).
    if (!isPurchasable(variant, qty)) return;
    setCart(prev => {
      const ex = prev.find(i=>i.p.id===p.id && i.variant.id===variant.id);
      if (ex) {
        const mergedQty = ex.qty + qty;
        if (!isPurchasable(variant, mergedQty)) return prev;
        // The tier/unit price must always be recomputed from the resulting
        // quantity — never carried over from whichever tier applied to the
        // smaller quantity already in the cart.
        return prev.map(i=>(i.p.id===p.id && i.variant.id===variant.id)?{...i,qty:mergedQty,tier:resolveTier(variant,mergedQty)}:i);
      }
      return [...prev,{p,variant,qty,tier:resolveTier(variant,qty)}];
    });
    setCopen(true);
  };

  return (
    <div style={{fontFamily:FONT,background:C.off,minHeight:"100vh"}}>
      <a className="skip-link" href="#main">Skip to content</a>
      {gated && <Gate ok={acknowledgeGate}/>}
      <div {...(gated ? { inert: "" } : {})}>
      <CartDrawer cart={cart} setCart={setCart} open={copen} setOpen={setCopen} setPage={setPage}/>
      <PartnerAccessModal open={partnerModalOpen} onClose={()=>setPartnerModalOpen(false)} unlocked={partnerUnlocked} onUnlock={unlockPartnerAccess} setPage={setPage}/>
      <ContactModal open={contactModalOpen} onClose={()=>setContactModalOpen(false)}/>
      <QuoteRequestModal open={quoteModalOpen} onClose={()=>setQuoteModalOpen(false)} initialProducts={quotePreset}/>
      <ConsultationModal open={!!consultationRequest} onClose={()=>setConsultationRequest(null)} context={consultationRequest}/>
      <PersistentQuoteCTA onClick={()=>openQuote()}/>
      <header ref={headerRef} className="site-header">
      <div style={{background:C.navy2,color:C.gold,textAlign:"center",padding:"9px 12px",fontSize:11,letterSpacing:1.4,fontWeight:600,textTransform:"uppercase"}}>
        Wholesale Manufacturing — American Manufacturing — Independent Testing — RUO Only
      </div>
      <nav className="site-nav" aria-label="Primary" style={{background:C.navy,padding:"0 16px",display:"flex",alignItems:"center",gap:8,height:62,borderBottom:"1px solid rgba(201,168,76,0.15)"}}>
        <SpaLink href="/" onNavigate={()=>setPage("home")} className="nav-brand" style={{background:"none",textAlign:"left",minWidth:0,flex:"1 1 auto"}}>
          <div className="nav-brand-name" style={{fontSize:14,fontWeight:800,color:C.white,fontFamily:"Georgia,serif"}}>WholesaleUSPeptides.com</div>
          <div className="nav-brand-sub" style={{fontSize:8,letterSpacing:2,color:C.gold,textTransform:"uppercase",marginTop:2}}>Wholesale Manufacturing & White Label</div>
        </SpaLink>
        <div className="nav-links" style={{display:"flex",position:"relative",flexShrink:0}}>
          <SpaLink href="/" onNavigate={()=>setPage("home")} aria-current={page==="home"?"page":undefined} style={desktopLink(page==="home")}>Home</SpaLink>
          <button
            type="button"
            onClick={()=>setProductsMenuOpen(o=>!o)}
            aria-haspopup="true" aria-expanded={productsMenuOpen}
            style={{...desktopLink(page==="catalog"||productsMenuOpen), gap:5}}>
            All Products
            <span aria-hidden="true" style={{fontSize:8,transform:productsMenuOpen?"rotate(180deg)":"none",transition:"transform 0.15s"}}>▾</span>
          </button>
          <SpaLink href="/white-label" onNavigate={()=>setPage("wl")} aria-current={page==="wl"?"page":undefined} style={desktopLink(page==="wl")}>White Label</SpaLink>
          <SpaLink href="/standards" onNavigate={()=>setPage("about")} aria-current={page==="about"?"page":undefined} style={desktopLink(page==="about")}>Standards</SpaLink>
          <SpaLink href="/batch-verification" onNavigate={()=>setPage("coa")} aria-current={page==="coa"?"page":undefined} style={desktopLink(page==="coa")}>Batch Verification</SpaLink>
          <SpaLink href="/contact" onNavigate={()=>setPage("contact")} aria-current={page==="contact"?"page":undefined} style={desktopLink(page==="contact")}>Contact</SpaLink>
          {productsMenuOpen && (
            <>
              <div onClick={()=>setProductsMenuOpen(false)} style={{position:"fixed",inset:0,zIndex:690}}/>
              <div className="products-dropdown" style={{position:"absolute",top:"100%",left:0,background:C.white,minWidth:240,boxShadow:"0 16px 34px rgba(5,17,31,0.22)",border:"1px solid "+C.mist,zIndex:750,display:"flex",flexDirection:"column",padding:"6px 0"}}>
                {productMenuItems.map(({label,href,onSelect})=>(
                  <SpaLink key={label} href={href} onNavigate={onSelect} style={{padding:"12px 18px",textAlign:"left",fontSize:14,fontWeight:600,color:C.navy,display:"block"}}
                    onMouseEnter={e=>e.currentTarget.style.background=C.off} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                    {label}
                  </SpaLink>
                ))}
              </div>
            </>
          )}
        </div>
        <div style={{display:"flex",alignItems:"center",gap:8,flexShrink:0}}>
          <button type="button" className="nav-mobile-toggle" onClick={()=>setNavOpen(o=>!o)} aria-label={navOpen?"Close navigation menu":"Open navigation menu"} aria-expanded={navOpen} style={{background:"none",border:"1px solid rgba(201,168,76,0.5)",color:C.gold,fontSize:18,width:40,height:40,cursor:"pointer",lineHeight:1}}>
            {navOpen ? "×" : "☰"}
          </button>
          <button type="button" className="nav-cta" onClick={()=>setCopen(true)}>
            <span className="nav-cta-full">{count>0?"Order ("+count+")":"Request Pricing"}</span>
            <span className="nav-cta-short">{count>0?String(count):"Pricing"}</span>
          </button>
        </div>
      </nav>
      </header>
      {navOpen && (
        <div className="nav-mobile-panel" role="dialog" aria-modal="true" aria-label="Site menu">
          <SpaLink href="/" onNavigate={()=>setPage("home")} style={mobileLink(page==="home")}>Home</SpaLink>
          <div style={{padding:"14px 20px 4px",fontSize:11,letterSpacing:1.5,color:C.gold,textTransform:"uppercase",fontWeight:700}}>All Products</div>
          {productMenuItems.map(({label,href,onSelect})=>(
            <SpaLink key={label} href={href} onNavigate={onSelect} style={mobileLink(false)}>{label}</SpaLink>
          ))}
          <SpaLink href="/white-label" onNavigate={()=>setPage("wl")} style={mobileLink(page==="wl")}>White Label</SpaLink>
          <SpaLink href="/standards" onNavigate={()=>setPage("about")} style={mobileLink(page==="about")}>Standards</SpaLink>
          <SpaLink href="/batch-verification" onNavigate={()=>setPage("coa")} style={mobileLink(page==="coa")}>Batch Verification</SpaLink>
          <SpaLink href="/contact" onNavigate={()=>setPage("contact")} style={mobileLink(page==="contact")}>Contact</SpaLink>
        </div>
      )}
      <main id="main">
      {page==="home"    && <><Hero setPage={setPage} onRequestQuote={()=>openQuote()}/><WhyPartners/><WhoWeServe/><UnlockPartnerCTA partnerUnlocked={partnerUnlocked} onUnlockClick={()=>setPartnerModalOpen(true)} setPage={setPage}/><StatsStrip/><TrustBanner/><LabTestingSection/><HomeSections setPage={setPage} goToCatalogCategory={goToCatalogCategory}/></>}
      {page==="catalog" && <Catalog addToCart={addToCart} openCart={()=>setCopen(true)} partnerUnlocked={partnerUnlocked} onUnlockClick={()=>setPartnerModalOpen(true)} onRequestConsultation={(type,ctx)=>setConsultationRequest({type,...ctx})} onRequestAvailability={(p,variant)=>openQuote(`${p.n} ${variant.s}`)} initialCategory={catalogCategory}/>}
      {page==="wl"      && <WLPage setPage={setPage}/>}
      {page==="about"   && <AboutPage/>}
      {page==="coa"     && <COAPage/>}
      {page==="privacy"   && <PrivacyPolicyPage/>}
      {page==="terms"     && <TermsOfServicePage/>}
      {page==="disclaimer"&& <DisclaimerPage/>}
      {page==="cookies"   && <CookiePolicyPage/>}
      {page==="contact" && <ContactPage setPage={setPage} onQuote={()=>openQuote()}/>}
      {page==="notFound" && <NotFoundPage setPage={setPage}/>}
      <Footer setPage={setPage}/>
      </main>
      </div>
    </div>
  );
}
