const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config();

process.env.TEST_MODE = process.env.TEST_MODE || "true";
process.env.TEST_PROCESSING_DELAY = process.env.TEST_PROCESSING_DELAY || "1000";

const pool = require("./backend/src/config/db");
const seedTestMerchant = require("./backend/src/seed");

const rateLimiter = require("./backend/src/middleware/rateLimiter");
const authRoutes = require("./backend/src/routes/auth");
const orderRoutes = require("./backend/src/routes/orders");
const paymentRoutes = require("./backend/src/routes/payments");
const refundRoutes = require("./backend/src/routes/refunds");
const webhookRoutes = require("./backend/src/routes/webhooks");
const monitoringRoutes = require("./backend/src/routes/monitoring");
const authenticate = require("./backend/src/middleware/auth");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(
  cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Api-Key", "X-Api-Secret"],
    credentials: true
  })
);

app.use(express.json());

// Global Rate Limiter: 600 requests per minute to support multi-tab dashboard polling
app.use("/api/", rateLimiter(600, 60000));

/* Secure Test */
app.get("/secure-test", authenticate, (req, res) => {
  res.json({
    message: "Authenticated successfully",
    merchant: req.merchant.email,
  });
});

/* Test Merchant Credentials Route */
app.get("/api/v1/test/merchant", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, email, api_key FROM merchants WHERE email = 'test@example.com'"
    );
    return res.json(result.rows[0] || { id: "550e8400-e29b-41d4-a716-446655440000", email: "test@example.com", api_key: "user-vvr" });
  } catch (err) {
    return res.json({ id: "550e8400-e29b-41d4-a716-446655440000", email: "test@example.com", api_key: "user-vvr" });
  }
});

/* Route Handlers */
app.use(authRoutes);
app.use(orderRoutes);
app.use(paymentRoutes);
app.use(refundRoutes);
app.use(webhookRoutes);
app.use(monitoringRoutes);

/* Error Handling Middleware */
app.use((err, req, res, next) => {
  console.error("Global Exception:", err);
  return res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      description: err.message || "An unexpected error occurred"
    }
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = require("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", async () => {
    console.log(`Payment Gateway 2.0 running on http://0.0.0.0:${PORT}`);
    try {
      if (pool.initializeDatabase) {
        await pool.initializeDatabase();
      }
      await seedTestMerchant();
    } catch (e) {
      console.warn("Database init/seeding warning:", e.message);
    }
  });
}

startServer();
