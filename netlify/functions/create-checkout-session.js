import Stripe from "stripe";
import { getBaseUrl, json } from "./_shared.js";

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

    const { resultId, method = "card" } = JSON.parse(event.body || "{}");
    if (!resultId) {
      return json(400, { error: "Result ID is required." });
    }

    const baseUrl = getBaseUrl(event);
    const checkoutParams = {
      mode: "payment",
      line_items: [{ price: process.env.STRIPE_PRICE_ID, quantity: 1 }],
      success_url: `${baseUrl}/?checkout=success&resultId=${encodeURIComponent(resultId)}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/?checkout=cancel&resultId=${encodeURIComponent(resultId)}`,
      metadata: { resultId, requestedMethod: method }
    };

    if (method === "paypay") {
      checkoutParams.payment_method_types = ["paypay"];
    } else {
      checkoutParams.automatic_payment_methods = { enabled: true };
    }

    const session = await stripe.checkout.sessions.create(checkoutParams);

    return json(200, { url: session.url });
  } catch (error) {
    console.error("Checkout session error:", error);
    return json(500, { error: error.message || "Could not create Checkout session." });
  }
}
