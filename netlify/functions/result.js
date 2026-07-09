import Stripe from "stripe";
import { json } from "./_shared.js";

const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

export async function handler(event) {
  if (event.httpMethod !== "GET") {
    return json(405, { error: "Method not allowed." });
  }

  try {
    const resultId = event.queryStringParameters?.resultId;
    const sessionId = event.queryStringParameters?.session_id;
    if (!resultId) {
      return json(400, { error: "Result ID is required." });
    }

    if (stripe && sessionId) {
      const session = await stripe.checkout.sessions.retrieve(String(sessionId));
      if (session.payment_status === "paid" && session.metadata?.resultId === resultId) {
        return json(200, { paid: true });
      }
    }

    return json(200, { paid: false });
  } catch (error) {
    console.error("Result verification error:", error);
    return json(500, { error: error.message || "Could not verify payment." });
  }
}
