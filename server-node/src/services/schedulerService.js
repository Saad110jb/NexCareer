/**
 * schedulerService.js
 *
 * Automated Runner Pipeline (UC-13 / Task 4)
 * ───────────────────────────────────────────
 * Uses node-cron to schedule recurring background execution of the
 * marketScraper.js harvesting module.  The active cron expression is
 * configurable at runtime via the Super Admin "Update Schedule" endpoint
 * without requiring a server restart.
 *
 * Default schedule: every 6 hours  →  "0 * / 6 * * *"
 */

const cron = require("node-cron");
const marketScraper = require("./marketScraper");

// ─── Scheduler state ──────────────────────────────────────────────────────────

/** Currently active cron expression */
let currentExpression = "0 */6 * * *";   // every 6 h

/** node-cron task handle (allows stop/restart) */
let activeTask = null;

/** Human-readable label for current frequency */
const FREQ_LABELS = {
  "*/15 * * * *": "Every 15 minutes",
  "0 * * * *":    "Hourly",
  "0 */3 * * *":  "Every 3 hours",
  "0 */6 * * *":  "Every 6 hours",
  "0 */12 * * *": "Every 12 hours",
  "0 0 * * *":    "Daily (midnight)",
};

// ─── Core functions ───────────────────────────────────────────────────────────

/**
 * Starts (or restarts) the cron job with the supplied expression.
 * @param {string} expression - A valid 5-field cron expression
 * @returns {{ started: boolean, expression: string, label: string }}
 */
function startScheduler(expression) {
  if (!cron.validate(expression)) {
    throw new Error(`Invalid cron expression: "${expression}"`);
  }

  // Stop existing task if running
  if (activeTask) {
    activeTask.stop();
    activeTask = null;
    marketScraper.log("info", `Scheduler stopped previous job (was: ${currentExpression})`);
  }

  currentExpression = expression;

  activeTask = cron.schedule(expression, async () => {
    marketScraper.log("info", `[CRON] Scheduled scraper trigger — expression: ${expression}`);
    try {
      await marketScraper.runScraper();
    } catch (err) {
      marketScraper.log("error", `[CRON] Scheduled run failed: ${err.message}`);
    }
  });

  const label = FREQ_LABELS[expression] || `Custom (${expression})`;
  marketScraper.log("success", `Scheduler started — ${label} [${expression}]`);
  console.log(`[Scheduler] ✅ Cron job active: ${label} (${expression})`);

  return { started: true, expression, label };
}

/**
 * Stops the active cron job without clearing the stored expression.
 */
function stopScheduler() {
  if (activeTask) {
    activeTask.stop();
    activeTask = null;
    marketScraper.log("info", "Scheduler manually stopped.");
  }
}

/**
 * Returns current scheduler status for the dashboard.
 */
function getSchedulerStatus() {
  return {
    isActive:   !!activeTask,
    expression: currentExpression,
    label:      FREQ_LABELS[currentExpression] || `Custom (${currentExpression})`,
    availableFrequencies: Object.entries(FREQ_LABELS).map(([expr, label]) => ({ expr, label }))
  };
}

/**
 * Initialises the scheduler at server startup.
 * Called from app.js after MongoDB connects.
 */
function initScheduler() {
  marketScraper.log("info", "Initialising automated scraper scheduler...");
  try {
    startScheduler(currentExpression);
  } catch (err) {
    console.error("[Scheduler] ❌ Failed to start:", err.message);
  }
}

module.exports = {
  initScheduler,
  startScheduler,
  stopScheduler,
  getSchedulerStatus,
  FREQ_LABELS
};
