const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../src/.env") });
const { GoogleGenerativeAI } = require("@google/generative-ai");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

async function runTest() {
  const model = genAI.getGenerativeModel({ model: "gemini-embedding-001" });
  try {
    const result = await model.embedContent({
      content: { parts: [{ text: "Hello world from gemini-embedding-001" }] },
      outputDimensionality: 768
    });
    console.log(`Success! Embedding length: ${result.embedding.values.length}`);
  } catch (err) {
    console.error("Failed with gemini-embedding-001:", err);
  }
}

runTest();
