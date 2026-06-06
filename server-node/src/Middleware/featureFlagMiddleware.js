const configService = require("../services/configService");

/**
 * Middleware to restrict access to endpoints based on feature flags.
 * @param {string} flagName - Name of the feature flag to check, e.g. "AI_CHAT"
 */
const checkFlag = (flagName) => {
  return async (req, res, next) => {
    try {
      const flags = await configService.getFlags();
      if (!flags[flagName]) {
        return res.status(403).json({
          message: `Access Denied: The '${flagName}' feature is currently disabled by system administrators.`
        });
      }
      next();
    } catch (error) {
      console.error(`[FeatureFlagMiddleware] Error checking flag ${flagName}:`, error.message);
      // Fallback: allow request if service fails to prevent total outage
      next();
    }
  };
};

module.exports = {
  checkFlag
};
