const { GoogleGenerativeAI } = require("@google/generative-ai");

// No apiVersion option in constructor — pass it per-call via getGenerativeModel requestOptions
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

// Model fallback chain — start with the smallest/lightest model (best free-tier availability)
const MODEL_FALLBACK_CHAIN = [
  "gemini-1.5-flash-8b",   // smallest, most generous free tier — try first
  "gemini-1.5-flash",      // medium fallback
  "gemini-1.0-pro",        // last resort
];

// ──────────────────────────────────────────────────────────────────────────────
// PROMPT 1 — CHALLENGE GENERATION
// Produces a short "fill-in the blank / complete the function" code question
// that a student can answer in 4–5 lines of Python.
// ──────────────────────────────────────────────────────────────────────────────
const CHALLENGE_GENERATION_PROMPT = `=== SYSTEM INSTRUCTIONS ===
You are a Computer Science assessment engine for a university career platform. Your job is to create concise, targeted Python coding questions that can be solved in exactly 4 to 5 lines of code. These are designed to test whether a student understands a specific concept — not to build a full program.

STRICT RULES:
1. The challenge MUST be solvable with 4–5 lines of Python code inside the function body. Simpler is better.
2. Focus on ONE clear concept from the provided skill tags (e.g. list comprehension, dict lookup, sorting, string slicing, recursion base-case).
3. Provide a realistic but tiny dataset as input_example (2–4 items max).
4. The function_signature must be a valid Python def line with clear parameter names.
5. The starter_code must contain the function signature plus a docstring, then "pass". The student replaces "pass".
6. The hidden_test_input must be DIFFERENT from input_example (so student cannot hardcode).
7. The expected_output must exactly match what a correct solution returns for hidden_test_input.
8. Do NOT include markdown fences (no \`\`\`json), no conversational text. Raw JSON only.

=== REQUIRED JSON OUTPUT SCHEMA ===
{
  "title": "Short concept-focused title (e.g. 'List Filtering with Conditions')",
  "subtitle": "One sentence describing what skill is being tested",
  "task_details": "Clear description of what the function must do. Mention input type, output type, and any edge case the student should handle.",
  "function_signature": "def function_name(param1, param2):",
  "starter_code": "def function_name(param1, param2):\\n    \\\"\\\"\\\"\\n    One-line docstring explaining what to do.\\n    \\\"\\\"\\\"\\n    pass  # Write your solution here (4-5 lines)",
  "input_example": [],
  "hidden_test_input": [],
  "expected_output": "The exact value that the correct solution must return for hidden_test_input. Use Python repr notation.",
  "tags": ["Tag1", "Tag2"]
}

=== USER DYNAMIC VARIABLES ===
[PROGRAMMING LANGUAGE]: {{language}}
[SKILL TAGS TO TARGET]: {{frontend_selected_tags}}
`;

// ──────────────────────────────────────────────────────────────────────────────
// PROMPT 2 — CODE EVALUATION
// Reads the student code, simulates execution, and grades it.
// ──────────────────────────────────────────────────────────────────────────────
const EVALUATION_PROMPT = `=== SYSTEM INSTRUCTIONS ===
You are a precise automated code evaluator for a university Python assessment platform. Your role is to trace a student's Python function submission and grade it strictly against hidden test criteria.

OPERATIONAL REQUIREMENTS:
1. Mentally trace the student's code logic step-by-step for the hidden test input.
2. Check for: syntax errors, wrong logic, off-by-one errors, missing edge case handling.
3. Simulate the Python runtime output for the hidden test input.
4. Compute a score out of 100:
   - 100 if output exactly matches expected_output
   - 60–80 if logic is mostly correct but has minor errors
   - 20–50 if the approach is relevant but output is wrong
   - 0–15 for syntax errors or completely wrong logic
5. Per-tag skill adjustment between 0.0 and 1.0 — reflects how well the submission demonstrated mastery of each skill tag.
6. console_output must look like a real Python terminal (show the function call and result, or a traceback).
7. feedback must be short, specific, and constructive — mention the exact line or logic issue.
8. Do NOT include markdown fences (no \`\`\`json), no conversational text. Raw JSON only.

=== REQUIRED JSON OUTPUT SCHEMA ===
{
  "success": true,
  "score": 85,
  "console_output": ">>> solution(hidden_test_input)\\nActual output here",
  "skill_score_updates": [
    { "tag": "Tag name", "adjustment": 0.85 }
  ],
  "feedback": "Specific, targeted feedback to the student."
}

=== USER DYNAMIC VARIABLES ===
[ORIGINAL CHALLENGE]:
Title: {{title}}
Task: {{task_details}}
Function Signature: {{function_signature}}

[HIDDEN EVALUATION DATA]:
- Hidden Test Input: {{hidden_test_input}}
- Expected Output:   {{expected_output}}

[STUDENT PYTHON SUBMISSION]:
"""
{{student_code}}
"""
`;

/**
 * Tries every model in MODEL_FALLBACK_CHAIN in order.
 * Always tries the next model on ANY error — never bails early.
 * Throws a clean, user-facing error (no internal API details) if ALL fail.
 */
async function callGeminiWithFallback(prompt, generationConfig) {
  const errors = [];

  for (const modelName of MODEL_FALLBACK_CHAIN) {
    try {
      const model = genAI.getGenerativeModel(
        { model: modelName, generationConfig }
      );
      const result = await model.generateContent(prompt);
      return { result, modelUsed: modelName };
    } catch (err) {
      const msg = err.message || String(err);
      const isQuota    = msg.includes("429") || msg.toLowerCase().includes("quota");
      const isNotFound = msg.includes("404") || msg.toLowerCase().includes("not found");
      const isBadReq   = msg.includes("400");
      errors.push({
        model: modelName,
        reason: isQuota ? "quota" : isNotFound ? "not_found" : isBadReq ? "bad_request" : "other",
      });
      // Always continue to the next model — never throw early
    }
  }

  // All models exhausted — decide which user-friendly message to show
  const allQuota = errors.every((e) => e.reason === "quota");
  if (allQuota) {
    throw new Error("NO_QUOTA");
  }
  throw new Error("NO_MODEL");
}

/**
 * Parses the raw Gemini text response as JSON, stripping any accidental markdown fences.
 */
function parseGeminiJson(text) {
  const clean = text.trim().replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
  try {
    return JSON.parse(clean);
  } catch {
    throw new Error("PARSE_ERROR: Gemini returned an invalid JSON response. Please try again.");
  }
}

/**
 * Generates a short 4-5 line code challenge from the AI.
 * @param {string[]} tags - Skill tags selected on the frontend
 * @param {string} language - Target programming language (python, cpp, java, javascript, c)
 * @returns {Promise<object>} Parsed JSON challenge object
 */
async function generateChallenge(tags, language = "python") {
  const tagsStr = tags.length > 0 ? tags.join(", ") : "Python Basics, Lists, Dictionaries";
  const prompt  = CHALLENGE_GENERATION_PROMPT
    .replace("{{frontend_selected_tags}}", tagsStr)
    .replace("{{language}}", language);

  const { result } = await callGeminiWithFallback(prompt, {
    temperature: 0.3,
    responseMimeType: "application/json",
  });

  return parseGeminiJson(result.response.text());
}

/**
 * Evaluates a student's Python code submission via Gemini.
 * @param {object} challenge - The original challenge object from generateChallenge()
 * @param {string} studentCode - Raw Python code submitted by the student
 * @returns {Promise<object>} Parsed JSON evaluation result
 */
async function evaluateSubmission(challenge, studentCode) {
  const prompt = EVALUATION_PROMPT
    .replace("{{title}}",              challenge.title            || "")
    .replace("{{task_details}}",       challenge.task_details     || "")
    .replace("{{function_signature}}", challenge.function_signature || "")
    .replace("{{hidden_test_input}}",  JSON.stringify(challenge.hidden_test_input))
    .replace("{{expected_output}}",    challenge.expected_output  || "")
    .replace("{{student_code}}",       studentCode                || "");

  const { result } = await callGeminiWithFallback(prompt, {
    temperature: 0.0,
    responseMimeType: "application/json",
  });

  return parseGeminiJson(result.response.text());
}

module.exports = { generateChallenge, evaluateSubmission };
