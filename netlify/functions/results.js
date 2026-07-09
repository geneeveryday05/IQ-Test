import crypto from "node:crypto";
import { json, setRecord } from "./_shared.js";

export async function handler(event) {
  if (event.httpMethod !== "POST") {
    return json(405, { error: "Method not allowed." });
  }

  try {
    const payload = JSON.parse(event.body || "{}");
    const { answers, result } = payload;
    console.log("results function called", {
      answers: Array.isArray(answers) ? answers.length : null,
      hasResult: Boolean(result)
    });
    if (!Array.isArray(answers) || !result) {
      return json(400, { error: "Invalid result payload." });
    }

    const resultId = crypto.randomUUID();
    await setRecord(resultId, {
      id: resultId,
      answers,
      result,
      paid: false,
      createdAt: new Date().toISOString()
    });

    console.log("result saved", { resultId });
    return json(200, { resultId });
  } catch (error) {
    console.error("Save result error:", error);
    return json(500, { error: error.message || "Could not save result." });
  }
}
