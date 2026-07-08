import Stripe from "stripe";
import { getBaseUrl, getRecord, json } from "./_shared.js";

const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

export async function handler(event) {
  if (event.httpMethod !== "POST") {
    return json(405, { error: "Method not allowed." });
  }

  try {
    if (!stripe || !process.env.STRIPE_PRICE_ID) {
      return json(500, { error: "Stripe is not configured." });
    }

    const { resultId } = JSON.parse(event.body || "{}");
    const record = resultId ? await getRecord(resultId) : null;
    if (!record) {
      return json(404, { error: "Result not found." });
    }

    const baseUrl = getBaseUrl(event);
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{ price: process.env.STRIPE_PRICE_ID, quantity: 1 }],
      success_url: `${baseUrl}/?checkout=success&resultId=${encodeURIComponent(resultId)}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/?checkout=cancel&resultId=${encodeURIComponent(resultId)}`,
      metadata: { resultId }
    });

    return json(200, { url: session.url });
  } catch (error) {
    console.error("Checkout session error:", error);
    return json(500, { error: error.message || "Could not create Checkout session." });
  }
}
