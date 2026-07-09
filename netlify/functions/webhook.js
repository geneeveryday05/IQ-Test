import Stripe from "stripe";
import { json } from "./_shared.js";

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
      console.log("checkout completed", {
        sessionId: stripeEvent.data.object.id,
        resultId: stripeEvent.data.object.metadata?.resultId
      });
    }

    return json(200, { received: true });
  } catch (error) {
    console.error("Webhook error:", error);
    return json(400, { error: "Webhook verification failed." });
  }
}
