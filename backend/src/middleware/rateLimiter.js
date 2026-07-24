const rateMap = new Map();

/**
 * Simple in-memory sliding window rate limiter
 * @param {number} maxRequests Max requests per window
 * @param {number} windowMs Window duration in milliseconds
 */
function rateLimiter(maxRequests = 100, windowMs = 60000) {
  return (req, res, next) => {
    const key = req.header("X-Api-Key") || req.ip || "unknown";
    const now = Date.now();

    if (!rateMap.has(key)) {
      rateMap.set(key, []);
    }

    const timestamps = rateMap.get(key).filter(ts => now - ts < windowMs);
    timestamps.push(now);
    rateMap.set(key, timestamps);

    res.setHeader("X-RateLimit-Limit", maxRequests);
    res.setHeader("X-RateLimit-Remaining", Math.max(0, maxRequests - timestamps.length));

    if (timestamps.length > maxRequests) {
      return res.status(429).json({
        error: {
          code: "TOO_MANY_REQUESTS",
          description: "Rate limit exceeded. Please try again shortly."
        }
      });
    }

    next();
  };
}

module.exports = rateLimiter;
