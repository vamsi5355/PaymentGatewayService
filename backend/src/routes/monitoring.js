const express = require("express");
const pool = require("../config/db");
const authenticate = require("../middleware/auth");

const router = express.Router();
const startTime = Date.now();

/* =========================================
   HEALTH CHECK (Public)
========================================= */
router.get("/health", async (req, res) => {
  let dbStatus = "connected";
  try {
    await pool.query("SELECT 1");
  } catch (err) {
    dbStatus = "degraded";
  }

  const uptimeSeconds = Math.floor((Date.now() - startTime) / 1000);

  return res.status(200).json({
    status: dbStatus === "connected" ? "healthy" : "degraded",
    gateway: "Payment Gateway 2.0 Engine",
    version: "2.0.0",
    database: dbStatus,
    uptime_seconds: uptimeSeconds,
    memory_usage: process.memoryUsage(),
    timestamp: new Date().toISOString()
  });
});

/* =========================================
   METRICS & ANALYTICS (Authenticated)
========================================= */
router.get("/api/v1/metrics", authenticate, async (req, res) => {
  try {
    const merchantId = req.merchant.id;

    // Fetch orders, payments, refunds
    const ordersRes = await pool.query(
      "SELECT id, amount, status FROM orders WHERE merchant_id = $1",
      [merchantId]
    );

    const paymentsRes = await pool.query(
      "SELECT id, amount, status, method FROM payments WHERE merchant_id = $1",
      [merchantId]
    );

    const refundsRes = await pool.query(
      "SELECT id, amount, status FROM refunds WHERE merchant_id = $1",
      [merchantId]
    );

    const orders = ordersRes.rows;
    const payments = paymentsRes.rows;
    const refunds = refundsRes.rows;

    const totalOrders = orders.length;
    const paidOrders = orders.filter(o => o.status === "paid").length;

    const totalPayments = payments.length;
    const successfulPayments = payments.filter(p => p.status === "success");
    const failedPayments = payments.filter(p => p.status === "failed");

    const totalVolumePaise = successfulPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const totalRefundedPaise = refunds.reduce((sum, r) => sum + (r.amount || 0), 0);

    const upiCount = payments.filter(p => p.method === "upi").length;
    const cardCount = payments.filter(p => p.method === "card").length;

    const successRate = totalPayments > 0
      ? Math.round((successfulPayments.length / totalPayments) * 100)
      : 100;

    return res.status(200).json({
      metrics: {
        total_volume_inr: (totalVolumePaise / 100).toFixed(2),
        total_refunded_inr: (totalRefundedPaise / 100).toFixed(2),
        net_revenue_inr: ((totalVolumePaise - totalRefundedPaise) / 100).toFixed(2),
        total_orders: totalOrders,
        paid_orders: paidOrders,
        total_payments: totalPayments,
        successful_payments: successfulPayments.length,
        failed_payments: failedPayments.length,
        total_refunds: refunds.length,
        success_rate_percent: successRate,
        payment_methods: {
          upi: upiCount,
          card: cardCount
        }
      }
    });

  } catch (err) {
    return res.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        description: "Failed to generate metrics"
      }
    });
  }
});

/* =========================================
   AUDIT LOGS (Authenticated)
========================================= */
router.get("/api/v1/audit-logs", authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM audit_logs WHERE merchant_id = $1 ORDER BY created_at DESC",
      [req.merchant.id]
    );

    return res.status(200).json({
      count: result.rows.length,
      logs: result.rows
    });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        description: "Failed to fetch audit logs"
      }
    });
  }
});

module.exports = router;
