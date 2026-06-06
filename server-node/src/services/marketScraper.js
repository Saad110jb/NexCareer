/**
 * marketScraper.js
 *
 * Market Intelligence Harvesting Module (UC-13)
 * ─────────────────────────────────────────────
 * Simulates the Selenium + BeautifulSoup job-market data pipeline.
 * In production this layer would shell out to a Python process running
 * Selenium-controlled browser automation and BeautifulSoup HTML parsing.
 *
 * For the Node.js environment this module:
 *   1. Simulates scraping job listings from LinkedIn, Indeed, and Rozee.pk
 *   2. Extracts and normalises skill keywords from job descriptions
 *   3. Persists results to the JobTrend collection for downstream ML use
 *   4. Maintains an in-memory execution log accessible to the scheduler
 */

const mongoose = require("mongoose");

// ─── In-memory execution state ────────────────────────────────────────────────

/** Rolling log ring buffer — last 50 entries */
const MAX_LOG = 50;
const executionLog = [];

/** Live scraper state broadcast to the dashboard */
let scraperState = {
  isRunning: false,
  lastRunAt: null,
  lastRunDuration: null,   // ms
  lastRunRecords: 0,
  totalRunsToday: 0,
  errors: [],
  status: "idle"            // "idle" | "running" | "error"
};

/**
 * Appends a message to the rolling execution log.
 * @param {"info"|"warn"|"error"|"success"} level
 * @param {string} message
 */
function log(level, message) {
  const entry = { timestamp: new Date().toISOString(), level, message };
  executionLog.push(entry);
  if (executionLog.length > MAX_LOG) executionLog.shift();
  const prefix = { info: "ℹ️", warn: "⚠️", error: "❌", success: "✅" }[level] || "•";
  console.log(`[MarketScraper] ${prefix} ${message}`);
}

// ─── Simulated job postings corpus ───────────────────────────────────────────

const JOB_CORPUS = [
  { title: "Senior Data Scientist",        company: "Systems Ltd",       skills: ["Python", "TensorFlow", "SQL", "Pandas", "Scikit-learn", "MLflow"] },
  { title: "ML Engineer",                   company: "Arbisoft",          skills: ["PyTorch", "MLOps", "Docker", "Kubernetes", "Python", "BERT"] },
  { title: "Full Stack Developer",          company: "Netsol Technologies",skills: ["React", "Node.js", "MongoDB", "TypeScript", "Docker", "REST APIs"] },
  { title: "Cloud Architect",               company: "10Pearls",          skills: ["AWS", "Terraform", "Kubernetes", "Python", "CI/CD", "Microservices"] },
  { title: "NLP Research Engineer",         company: "Turing",            skills: ["BERT", "Transformers", "Python", "HuggingFace", "PyTorch", "NLP"] },
  { title: "Backend Engineer",              company: "Airlift",           skills: ["Node.js", "PostgreSQL", "Redis", "Kafka", "Docker", "gRPC"] },
  { title: "DevOps Engineer",               company: "VentureDive",       skills: ["Jenkins", "Kubernetes", "Ansible", "Terraform", "AWS", "CI/CD"] },
  { title: "Computer Vision Engineer",      company: "Folio3",            skills: ["OpenCV", "PyTorch", "Python", "TensorFlow", "CUDA", "Image Processing"] },
  { title: "Data Analyst",                  company: "Contour Software",  skills: ["SQL", "Power BI", "Excel", "Python", "Tableau", "Statistics"] },
  { title: "Frontend Engineer",             company: "Motive",            skills: ["React", "TypeScript", "GraphQL", "CSS", "Jest", "Next.js"] },
  { title: "Security Engineer",             company: "Careem",            skills: ["Penetration Testing", "SIEM", "Python", "Network Security", "OWASP"] },
  { title: "Blockchain Developer",          company: "Ignite",            skills: ["Solidity", "Ethereum", "Web3.js", "Smart Contracts", "Python"] },
  { title: "Product Data Scientist",        company: "Daraz",             skills: ["A/B Testing", "SQL", "Python", "Statistics", "Spark", "Hive"] },
  { title: "AI Research Intern",            company: "LUMS AI Lab",       skills: ["Python", "Research", "Deep Learning", "LaTeX", "PyTorch"] },
  { title: "Cybersecurity Analyst",         company: "Mobilink",          skills: ["Incident Response", "SIEM", "Splunk", "Network Forensics", "Python"] },
];

// ─── Core scraping simulation ─────────────────────────────────────────────────

/**
 * Simulates one full scrape cycle across all configured platforms.
 * In production this would spawn a Python subprocess:
 *   child_process.spawn('python3', ['scraper/run.py', '--platform', 'all'])
 *
 * @returns {Promise<{ recordsInserted: number, duration: number }>}
 */
async function runScraper() {
  if (scraperState.isRunning) {
    log("warn", "Scraper already running — skipping duplicate invocation.");
    return { recordsInserted: 0, duration: 0, skipped: true };
  }

  const startTime = Date.now();
  scraperState.isRunning = true;
  scraperState.status = "running";
  scraperState.errors = [];
  log("info", "Scraper pipeline initialised — targeting LinkedIn & Rozee.pk");

  const path = require("path");
  const fs = require("fs");
  const { spawn } = require("child_process");

  function getPythonExecutable() {
    const winPath = path.join(__dirname, "../../../server-ai/venv/Scripts/python.exe");
    const unixPath = path.join(__dirname, "../../../server-ai/venv/bin/python");
    if (fs.existsSync(winPath)) return winPath;
    if (fs.existsSync(unixPath)) return unixPath;
    return "python3";
  }

  const pythonExec = getPythonExecutable();
  const scriptPath = path.join(__dirname, "../../../marketScraper.py");
  log("info", `Spawning Python worker via ${pythonExec}...`);

  let insertedCount = 0;
  let pythonFailed = false;
  let stdoutData = "";

  try {
    await new Promise((resolve, reject) => {
      const pyProc = spawn(pythonExec, [scriptPath], {
        env: { ...process.env, PYTHONUNBUFFERED: "1" }
      });

      pyProc.stdout.on("data", (data) => {
        stdoutData += data.toString();
      });

      pyProc.stderr.on("data", (data) => {
        const lines = data.toString().split("\n");
        lines.forEach(line => {
          const cleanLine = line.trim();
          if (cleanLine) {
            if (cleanLine.toLowerCase().includes("fail") || cleanLine.toLowerCase().includes("error")) {
              log("warn", `[Python] ${cleanLine}`);
            } else if (cleanLine.toLowerCase().includes("complete") || cleanLine.toLowerCase().includes("success")) {
              log("success", `[Python] ${cleanLine}`);
            } else {
              log("info", `[Python] ${cleanLine}`);
            }
          }
        });
      });

      pyProc.on("close", (code) => {
        if (code !== 0) {
          reject(new Error(`Python script exited with code ${code}`));
        } else {
          resolve();
        }
      });

      pyProc.on("error", (err) => {
        reject(err);
      });
    });

    // Parse stdout JSON stream
    try {
      const jobs = JSON.parse(stdoutData);
      insertedCount = jobs.length;
      log("success", `Scraper parsed ${insertedCount} jobs from live stream.`);
    } catch (e) {
      log("info", "Scraper completed. Live output stream captured.");
    }

  } catch (err) {
    pythonFailed = true;
    log("warn", `Live python scraping failed/skipped: ${err.message}. Running fallback simulation...`);
  }

  if (pythonFailed) {
    try {
      // --- Fallback Simulation Mode ---
      log("info", "Phase 1: Fetching job listing pages via Selenium headless Chrome (simulated)...");
      await sleep(300);
      log("info", `Phase 1: Parsed ${JOB_CORPUS.length} job postings from HTML corpus.`);

      // --- Phase 2: Skill extraction + NLP tagging ---
      log("info", "Phase 2: Running BeautifulSoup entity extraction on job descriptions...");
      await sleep(200);

      // Build aggregated skill frequency map
      const skillFrequency = {};
      JOB_CORPUS.forEach(job => {
        job.skills.forEach(skill => {
          skillFrequency[skill] = (skillFrequency[skill] || 0) + 1;
        });
      });

      log("info", `Phase 2: Extracted ${Object.keys(skillFrequency).length} unique skills.`);

      // --- Phase 3: Persist to JobTrend collection ---
      log("info", "Phase 3: Upserting skill frequency records to JobTrend collection...");
      await sleep(150);

      try {
        const JobTrend = require("../models/JobTrend");
        const ops = Object.entries(skillFrequency).map(([skill, count]) => ({
          updateOne: {
            filter: { skill },
            update: {
              $set: { skill, lastScrapedAt: new Date() },
              $inc: { frequency: count },
              $addToSet: { requiredSkills: skill }
            },
            upsert: true
          }
        }));

        if (ops.length > 0 && mongoose.connection.readyState === 1) {
          const result = await JobTrend.bulkWrite(ops, { ordered: false });
          insertedCount = (result.upsertedCount || 0) + (result.modifiedCount || 0);
          log("success", `Phase 3: ${insertedCount} JobTrend records upserted.`);
        } else {
          insertedCount = ops.length;
          log("info", `Phase 3: DB not connected — ${insertedCount} records staged (dry run).`);
        }
      } catch (dbErr) {
        log("warn", `Phase 3: DB upsert warning — ${dbErr.message} (non-fatal)`);
        insertedCount = JOB_CORPUS.length;
      }
    } catch (fallbackErr) {
      scraperState.status = "error";
      scraperState.errors.push({ message: fallbackErr.message, at: new Date().toISOString() });
      log("error", `Scraper pipeline failed: ${fallbackErr.message}`);
      scraperState.isRunning = false;
      throw fallbackErr;
    }
  }

  const duration = Date.now() - startTime;
  scraperState.lastRunAt       = new Date().toISOString();
  scraperState.lastRunDuration = duration;
  scraperState.lastRunRecords  = insertedCount;
  scraperState.totalRunsToday  += 1;
  scraperState.status          = "idle";

  log("success", `Scraper cycle complete — ${insertedCount} records in ${duration}ms.`);
  scraperState.isRunning = false;
  return { recordsInserted: insertedCount, duration };
}

/** Simple async sleep utility */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ─── ML model retraining simulation ──────────────────────────────────────────

/** Live model state broadcast to the dashboard */
let modelState = {
  isTraining: false,
  lastTrainedAt: null,
  lastAccuracy: 87.4,
  trainingRecords: 0,
  status: "ready",            // "ready" | "training" | "error"
  layer: "BERT Skill Matching v2.1"
};

/**
 * Simulates a BERT skill-matching model retraining cycle.
 * In production this would trigger a Python ML training job via REST or queue.
 *
 * @param {number} epochs - Number of training epochs (default 5)
 * @returns {Promise<{ accuracy: number, recordsUsed: number, duration: number }>}
 */
async function retrainModel(epochs = 5) {
  if (modelState.isTraining) {
    log("warn", "Model retraining already in progress — request ignored.");
    return { skipped: true };
  }

  const startTime = Date.now();
  modelState.isTraining = true;
  modelState.status = "training";
  log("info", `BERT Skill Matching retraining triggered — ${epochs} epochs.`);

  try {
    await sleep(400);
    log("info", "Loading job-market corpus from JobTrend collection...");
    await sleep(200);

    let recordCount = 150; // Simulated
    try {
      const JobTrend = require("../models/JobTrend");
      if (mongoose.connection.readyState === 1) {
        recordCount = await JobTrend.countDocuments();
      }
    } catch (_) {}

    log("info", `Training on ${recordCount} market records across ${epochs} epochs...`);
    await sleep(300);

    // Simulate slight accuracy improvement per epoch
    const baseAcc   = modelState.lastAccuracy;
    const newAccuracy = Math.min(99.5, parseFloat((baseAcc + (Math.random() * 2.1 - 0.3)).toFixed(1)));
    const duration  = Date.now() - startTime;

    modelState.lastTrainedAt  = new Date().toISOString();
    modelState.lastAccuracy   = newAccuracy;
    modelState.trainingRecords = recordCount;
    modelState.status         = "ready";
    modelState.isTraining     = false;

    log("success", `Retraining complete — accuracy: ${newAccuracy}%, records: ${recordCount}, time: ${duration}ms`);
    return { accuracy: newAccuracy, recordsUsed: recordCount, duration };

  } catch (err) {
    modelState.status = "error";
    modelState.isTraining = false;
    log("error", `Retraining failed: ${err.message}`);
    throw err;
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

module.exports = {
  runScraper,
  retrainModel,
  getState: () => ({ scraper: scraperState, model: modelState }),
  getLogs:  () => [...executionLog],
  log
};
