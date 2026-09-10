const { generateChallenge, evaluateSubmission } = require("../services/assessmentService");
const { getRandomDummyChallenge } = require("../data/dummyChallenges");

/**
 * Maps internal service errors to clean, user-facing messages.
 * Never exposes internal API names, keys, or technical details.
 */
function friendlyError(err, context = "generate") {
  const msg = err.message || "";
  const action = context === "evaluate" ? "evaluate your code" : "generate a challenge";

  if (msg === "NO_QUOTA") {
    return `Unable to ${action} right now — the daily AI limit has been reached. Please try again tomorrow.`;
  }
  if (msg === "NO_MODEL") {
    return `Unable to ${action} right now — the AI service is temporarily unavailable. Please try again in a moment.`;
  }
  if (msg === "PARSE_ERROR") {
    return `Unable to ${action} right now — unexpected AI response. Please try again.`;
  }

  // Catch-all: never leak internal error text to the user
  return `Unable to ${action} right now. Please try again in a moment.`;
}

/**
 * Packages a challenge object (AI-generated OR dummy) into the client payload.
 * Hides the hidden_test_input and model_answer inside a base64 token.
 */
function buildClientPayload(challenge) {
  return {
    title:              challenge.title,
    subtitle:           challenge.subtitle,
    task_details:       challenge.task_details,
    function_signature: challenge.function_signature,
    starter_code:       challenge.starter_code,
    input_example:      challenge.input_example,
    tags:               challenge.tags,
    isDummy:            !!challenge._isDummy,
    _challengeToken: Buffer.from(JSON.stringify({
      title:              challenge.title,
      task_details:       challenge.task_details,
      function_signature: challenge.function_signature,
      hidden_test_input:  challenge.hidden_test_input,
      expected_output:    challenge.expected_output,
      model_answer:       challenge.model_answer || null,
      tags:               challenge.tags,
    })).toString("base64"),
  };
}

const AssessmentLabController = {

  /**
   * POST /api/assessment/generate
   * Body: { tags: string[], language: string }
   *
   * Tries AI generation first; falls back to dummy challenge on any failure.
   */
  generate: async (req, res) => {
    const tags     = Array.isArray(req.body.tags) ? req.body.tags : [];
    const language = (req.body.language || "python").toLowerCase();

    try {
      const challenge = await generateChallenge(tags, language);
      return res.status(200).json(buildClientPayload(challenge));
    } catch (aiErr) {
      // AI failed — silently fall back to a pre-written dummy challenge
      console.warn("[Assessment] AI unavailable, using dummy challenge:", aiErr.message);
      try {
        const dummy = getRandomDummyChallenge(language);
        dummy._isDummy = true;
        return res.status(200).json(buildClientPayload(dummy));
      } catch (dummyErr) {
        console.error("[Assessment] Dummy fallback also failed:", dummyErr.message);
        return res.status(503).json({ message: friendlyError(aiErr, "generate") });
      }
    }
  },

  /**
   * POST /api/assessment/evaluate
   * Body: { _challengeToken: string, code: string }
   *
   * Decodes token and evaluates the submission. For dummy challenges the
   * model_answer stored in the token is included in the response.
   */
  evaluate: async (req, res) => {
    try {
      const { _challengeToken, code } = req.body;

      if (!_challengeToken) {
        return res.status(400).json({ message: "Missing challenge session. Please generate a new challenge first." });
      }
      if (!code || !code.trim()) {
        return res.status(400).json({ message: "No code submitted. Please write your solution before clicking Run." });
      }

      let challenge;
      try {
        challenge = JSON.parse(Buffer.from(_challengeToken, "base64").toString("utf-8"));
      } catch {
        return res.status(400).json({ message: "Invalid challenge session. Please generate a new challenge." });
      }

      // Try AI evaluation first
      try {
        const result = await evaluateSubmission(challenge, code);
        // Always include model_answer in the response if available
        result.model_answer = challenge.model_answer || null;
        return res.status(200).json(result);
      } catch (aiErr) {
        // AI evaluation unavailable — do a basic string comparison fallback
        console.warn("[Assessment] AI evaluation unavailable, using simple check:", aiErr.message);

        const submitted  = code.trim().replace(/\s+/g, " ");
        const modelAns   = (challenge.model_answer || "").trim().replace(/\s+/g, " ");
        const isExact    = submitted === modelAns;

        return res.status(200).json({
          success:             isExact,
          score:               isExact ? 100 : null,
          console_output:      isExact
            ? "✔ Your solution matches the expected answer."
            : "⚠ Could not auto-grade. Review the model answer below.",
          skill_score_updates: (challenge.tags || []).map((tag) => ({
            tag,
            adjustment: isExact ? 1.0 : 0.5,
          })),
          feedback: isExact
            ? "Perfect — your solution matches the model answer exactly!"
            : "Automated grading is temporarily unavailable. Check the model answer to review your approach.",
          model_answer: challenge.model_answer || null,
        });
      }
    } catch (err) {
      console.error("[Assessment] Evaluation failed:", err.message);
      return res.status(503).json({ message: friendlyError(err, "evaluate") });
    }
  },

  /**
   * POST /api/assessment/chat
   * Body: { message: string, careerGoal?: string, skillGaps?: string[] }
   *
   * Connects to the LoRA fine-tuned chat model on Python FastAPI engine (port 8000).
   */
  chat: async (req, res) => {
    try {
      const { message, careerGoal, skillGaps } = req.body;
      if (!message || !message.trim()) {
        return res.status(400).json({ message: "Please enter a message for NexAI Guide." });
      }

      const axios = require("axios");
      try {
        const aiRes = await axios.post("http://127.0.0.1:8000/api/chat", {
          message,
          careerGoal: careerGoal || "AI & ML Engineer",
          skillGaps: skillGaps || []
        }, { timeout: 120000 });

        if (aiRes.data && aiRes.data.reply) {
          return res.status(200).json({ reply: aiRes.data.reply });
        }
      } catch (aiErr) {
        console.warn("[AssessmentLab] FastAPI chat call failed or timed out, returning fallback:", aiErr.message);
      }

      // Contextual fallback response
      return res.status(200).json({
        reply: `As an aspiring ${careerGoal || "Software Engineer"}, focusing on hands-on project implementations and bridging identified skill gaps will give you the strongest growth leverage.`
      });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
};

module.exports = AssessmentLabController;
