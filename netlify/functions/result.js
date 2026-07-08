import Stripe from "stripe";
import { getRecord, json, setRecord } from "./_shared.js";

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
    const record = resultId ? await getRecord(resultId) : null;
    if (!record) {
      return json(404, { error: "Result not found." });
    }

    if (!record.paid && stripe && sessionId) {
      const session = await stripe.checkout.sessions.retrieve(String(sessionId));
      if (session.payment_status === "paid" && session.metadata?.resultId === resultId) {
        record.paid = true;
        record.stripeSessionId = session.id;
        record.paidAt = new Date().toISOString();
        await setRecord(resultId, record);
      }
    }

    if (!record.paid) return json(200, { paid: false });
    return json(200, { paid: true, result: record.result });
  } catch (error) {
    console.error("Result verification error:", error);
    return json(500, { error: error.message || "Could not verify payment." });
  }
}
