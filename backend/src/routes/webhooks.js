const express = require("express");
const pool = require("../config/db");
const authenticate = require("../middleware/auth");
const { dispatchWebhook } = require("../services/WebhookService");
const { logAuditAction } = require("../utils/auditLogger");

const router = express.Router();

/* =========================================
   UPDATE WEBHOOK URL (Authenticated)
========================================= */
router.put("/api/v1/merchant/webhook", authenticate, async (req, res) => {
  const { webhook_url } = req.body;

  if (webhook_url && typeof webhook_url !== "string") {
    return res.status(400).json({
      error: {
        code: "BAD_REQUEST_ERROR",
        description: "webhook_url must be a valid URL string"
      }
    });
  }

  try {
    await pool.query(
      "UPDATE merchants SET webhook_url = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2",
      [webhook_url || null, req.merchant.id]
    );

    await logAuditAction(req.merchant.id, "UPDATE_WEBHOOK_URL", req.ip, { webhook_url });

    return res.status(200).json({
      message: "Webhook URL updated successfully",
      webhook_url: webhook_url || null
    });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        description: "Failed to update webhook URL"
      }
    });
  }
});

/* =========================================
   GET WEBHOOK DELIVERY LOGS (Authenticated)
========================================= */
router.get("/api/v1/webhooks/logs", authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM webhook_logs WHERE merchant_id = $1 ORDER BY created_at DESC",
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
        description: "Failed to fetch webhook logs"
      }
    });
  }
});

/* =========================================
   SEND TEST WEBHOOK EVENT (Authenticated)
========================================= */
router.post("/api/v1/webhooks/test", authenticate, async (req, res) => {
  try {
    await dispatchWebhook(req.merchant.id, "payment.success", {
      payment_id: "pay_test_sample_123",
      order_id: "order_test_sample_123",
      amount: 50000,
      currency: "INR",
      method: "upi",
      status: "success",
      test_event: true
    });

    return res.status(200).json({
      message: "Test webhook event dispatched successfully! Check webhook logs tab."
    });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        description: "Failed to send test webhook"
      }
    });
  }
});

module.exports = router;
