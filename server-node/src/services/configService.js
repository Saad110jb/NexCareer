const SystemConfig = require("../models/SystemConfig");

let flagCache = null;

/**
 * Retrieve current feature flags, returning cached values if present.
 * If not cached, queries DB or creates the default configuration.
 * @returns {Promise<Object>} Object containing the four feature flags.
 */
const getFlags = async () => {
  if (flagCache) {
    return flagCache;
  }

  try {
    let config = await SystemConfig.findOne({ key: "default" });
    if (!config) {
      config = new SystemConfig({ key: "default" });
      await config.save();
    }
    flagCache = {
      AI_CHAT: config.AI_CHAT,
      ASSESSMENT_LAB: config.ASSESSMENT_LAB,
      EXTERNAL_COURSES: config.EXTERNAL_COURSES,
      PAYMENTS: config.PAYMENTS,
      JWT_SALT_VERSION: config.JWT_SALT_VERSION || 1
    };
    return flagCache;
  } catch (error) {
    console.error("[ConfigService] Failed to load feature flags:", error.message);
    // Return standard defaults in case of error
    return {
      AI_CHAT: true,
      ASSESSMENT_LAB: true,
      EXTERNAL_COURSES: true,
      PAYMENTS: false,
      JWT_SALT_VERSION: 1
    };
  }
};

/**
 * Update system flags in both database and in-memory cache.
 * @param {Object} updates - Partial update payload, e.g. { PAYMENTS: true }
 * @returns {Promise<Object>} The updated feature flags.
 */
const updateFlags = async (updates) => {
  try {
    // Whitelist updates
    const allowedKeys = ["AI_CHAT", "ASSESSMENT_LAB", "EXTERNAL_COURSES", "PAYMENTS", "JWT_SALT_VERSION"];
    const filteredUpdates = {};
    for (const key of allowedKeys) {
      if (updates[key] !== undefined) {
        if (key === "JWT_SALT_VERSION") {
          filteredUpdates[key] = Number(updates[key]);
        } else {
          filteredUpdates[key] = Boolean(updates[key]);
        }
      }
    }

    let config = await SystemConfig.findOneAndUpdate(
      { key: "default" },
      { $set: filteredUpdates },
      { returnDocument: "after", upsert: true }
    );

    flagCache = {
      AI_CHAT: config.AI_CHAT,
      ASSESSMENT_LAB: config.ASSESSMENT_LAB,
      EXTERNAL_COURSES: config.EXTERNAL_COURSES,
      PAYMENTS: config.PAYMENTS,
      JWT_SALT_VERSION: config.JWT_SALT_VERSION || 1
    };
    return flagCache;
  } catch (error) {
    console.error("[ConfigService] Failed to update feature flags:", error.message);
    throw error;
  }
};

/**
 * Clear the in-memory cache to force a database reload on next read.
 */
const clearCache = () => {
  flagCache = null;
};

/**
 * Retrieve the current JWT salt version.
 * @returns {Promise<Number>}
 */
const getSaltVersion = async () => {
  const flags = await getFlags();
  return flags.JWT_SALT_VERSION || 1;
};

/**
 * Increment the JWT salt version, invalidating active tokens.
 * @returns {Promise<Number>} The new salt version.
 */
const incrementSaltVersion = async () => {
  try {
    let config = await SystemConfig.findOne({ key: "default" });
    if (!config) {
      config = new SystemConfig({ key: "default" });
    }
    config.JWT_SALT_VERSION = (config.JWT_SALT_VERSION || 1) + 1;
    await config.save();

    flagCache = {
      AI_CHAT: config.AI_CHAT,
      ASSESSMENT_LAB: config.ASSESSMENT_LAB,
      EXTERNAL_COURSES: config.EXTERNAL_COURSES,
      PAYMENTS: config.PAYMENTS,
      JWT_SALT_VERSION: config.JWT_SALT_VERSION
    };
    return config.JWT_SALT_VERSION;
  } catch (error) {
    console.error("[ConfigService] Failed to increment salt version:", error.message);
    throw error;
  }
};

module.exports = {
  getFlags,
  updateFlags,
  clearCache,
  getSaltVersion,
  incrementSaltVersion
};
