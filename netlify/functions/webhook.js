import Stripe from "stripe";
import { getRecord, json, setRecord } from "./_shared.js";

const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

export async function handler(event) {
  if (event.httpMethod !== "POST") {
    return json(405, { error: "Method not allowed." });
  }

  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) {
    return json(204, {});
  }

  try {
    const body = event.isBase64Encoded
      ? Buffer.from(event.body || "", "base64")
      : event.body || "";
    const signature = event.headers["stripe-signature"];
    const stripeEvent = stripe.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    );

    if (stripeEvent.type === "checkout.session.completed") {
      const session = stripeEvent.data.object;
      const resultId = session.metadata?.resultId;
      const record = resultId ? await getRecord(resultId) : null;
      if (record) {
        record.paid = true;
        record.stripeSessionId = session.id;
        record.paidAt = new Date().toISOString();
        await setRecord(resultId, record);
      }
    }

    return json(200, { received: true });
  } catch (error) {
    console.error("Webhook error:", error);
    return json(400, { error: "Webhook verification failed." });
  }
}
