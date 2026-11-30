import { createClient } from "@supabase/supabase-js";

// Used client-side ONLY for admin authentication (Supabase Auth). Order
// data is never read or written through this client — every order
// read/write goes through this app's own /api endpoints, which
// authenticate with the server-only SUPABASE_SECRET_KEY. This client only
// ever holds the publishable key, which is safe to ship to the browser.
//
// createClient() throws synchronously if the URL/key are missing, and
// this module is imported (transitively, via the admin/order-status page
// components) from the App.jsx bundle that also serves the public
// marketing site — so a missing or misconfigured Supabase env var must
// never be allowed to crash module evaluation and take the whole site
// down with it. Exported as null in that case; every call site below
// checks for it and degrades to an error message instead.
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const supabase = url && key ? createClient(url, key) : null;

const AUTH_CHECK_TIMEOUT_MS = 4000;

// A saved project URL can still be dead (deleted, paused, or a wrong ref).
// Confirm the Auth server answers and that Google or Apple is actually
// enabled before the gate offers those buttons. Otherwise the visitor
// would be sent to a host the browser cannot find.
export async function checkSupabaseAuth() {
  if (!url || !key) return { status: "down", google: false, apple: false };
  const base = String(url).replace(/\/+$/, "");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), AUTH_CHECK_TIMEOUT_MS);
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  try {
    const [health, settings] = await Promise.all([
      fetch(`${base}/auth/v1/health`, { signal: ctrl.signal, headers }),
      fetch(`${base}/auth/v1/settings`, { signal: ctrl.signal, headers }),
    ]);
    if (!health.ok || !settings.ok) return { status: "down", google: false, apple: false };
    const body = await settings.json();
    const external = body && body.external ? body.external : {};
    const google = external.google === true;
    const apple = external.apple === true;
    if (!google && !apple) return { status: "down", google: false, apple: false };
    return { status: "ready", google, apple };
  } catch {
    return { status: "down", google: false, apple: false };
  } finally {
    clearTimeout(timer);
  }
}
