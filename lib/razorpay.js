import crypto from "crypto";

/**
 * Minimal Razorpay client. There is deliberately no mock mode: an unconfigured
 * deployment reports that online payments are unavailable. The previous
 * fallbacks (a placeholder key id and "no secret means valid") let any institute
 * admin upgrade a plan for free by posting an order id starting with
 * `order_mock_`, so they are gone.
 */

export function isRazorpayConfigured() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

function authHeader() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new Error("Razorpay is not configured");
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
}

export async function createRazorpayOrder({ amountPaise, currency = "INR", receipt, notes = {} }) {
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: authHeader(),
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency,
      receipt: receipt || `rec_${Date.now()}`,
      notes,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.description || "Failed to create Razorpay order");
  }
  return data;
}

/**
 * Reads an order back from Razorpay so the verify route can check the amount
 * and the institute it was raised for instead of trusting the browser.
 */
export async function fetchRazorpayOrder(orderId) {
  const res = await fetch(
    `https://api.razorpay.com/v1/orders/${encodeURIComponent(String(orderId || ""))}`,
    { headers: { Authorization: authHeader() } }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.description || "Could not load the Razorpay order");
  }
  return data;
}

export function verifyRazorpaySignature({ orderId, paymentId, signature }) {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret || !orderId || !paymentId || !signature) return false;

  const expected = crypto
    .createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
