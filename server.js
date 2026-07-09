import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import express from "express";
import Stripe from "stripe";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const port = Number(process.env.PORT || 5173);
const baseUrl = process.env.PUBLIC_BASE_URL || `http://127.0.0.1:${port}`;
const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

const dataDir = path.join(__dirname, "data");
const resultsPath = path.join(dataDir, "results.json");

async function readResults() {
  try {
    const raw = await fs.readFile(resultsPath, "utf8");
    return JSON.parse(raw);
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
}

async function writeResults(results) {
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(resultsPath, JSON.stringify(results, null, 2));
}

function publicResult(record) {
  if (!record?.paid) return { paid: false };
  return {
    paid: true,
    result: record.result
  };
}

app.post("/api/webhook", express.raw({ type: "application/json" }), async (req, res) => {
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) {
    res.sendStatus(204);
    return;
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      req.headers["stripe-signature"],
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch {
    res.sendStatus(400);
    return;
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const resultId = session.metadata?.resultId;
    if (resultId) {
      const results = await readResults();
      if (results[resultId]) {
        results[resultId].paid = true;
        results[resultId].stripeSessionId = session.id;
        results[resultId].paidAt = new Date().toISOString();
        await writeResults(results);
      }
    }
  }

  res.json({ received: true });
});

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "outputs")));

app.post("/api/results", async (req, res) => {
  const { answers, result } = req.body;
  if (!Array.isArray(answers) || !result) {
    res.status(400).json({ error: "Invalid result payload." });
    return;
  }

  const resultId = crypto.randomUUID();
  const results = await readResults();
  results[resultId] = {
    id: resultId,
    answers,
    result,
    paid: false,
    createdAt: new Date().toISOString()
  };
  await writeResults(results);
  res.json({ resultId });
});

app.post("/api/create-checkout-session", async (req, res) => {
  try {
    if (!stripe || !process.env.STRIPE_PRICE_ID) {
      res.status(500).json({ error: "Stripe is not configured. Check .env." });
      return;
    }

    const { resultId, method = "card" } = req.body;
    if (!resultId) {
      res.status(400).json({ error: "Result ID is required." });
      return;
    }

    const checkoutParams = {
      mode: "payment",
      line_items: [
        {
          price: process.env.STRIPE_PRICE_ID,
          quantity: 1
        }
      ],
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

    res.json({ url: session.url });
  } catch (error) {
    console.error("Checkout session error:", error);
    res.status(500).json({
      error: error.message || "Could not create Checkout session."
    });
  }
});

app.get("/api/result", async (req, res) => {
  try {
    const resultId = String(req.query.resultId || "");
    if (!resultId) {
      res.status(400).json({ error: "Result ID is required." });
      return;
    }

    if (stripe && req.query.session_id) {
      const session = await stripe.checkout.sessions.retrieve(String(req.query.session_id));
      if (session.payment_status === "paid" && session.metadata?.resultId === resultId) {
        res.json({ paid: true });
        return;
      }
    }

    res.json({ paid: false });
  } catch (error) {
    console.error("Result verification error:", error);
    res.status(500).json({
      error: error.message || "Could not verify payment."
    });
  }
});

app.listen(port, () => {
  console.log(`IQ診断 server running at ${baseUrl}`);
});
