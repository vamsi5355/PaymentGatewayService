const express = require("express");
const pool = require("../config/db");
const authenticate = require("../middleware/auth");
const { generateRefundId } = require("../utils/idGenerator");
const { dispatchWebhook } = require("../services/WebhookService");
const { logAuditAction } = require("../utils/auditLogger");

const router = express.Router();

/* =========================================
   CREATE REFUND (Full or Partial)
========================================= */
router.post("/api/v1/refunds", authenticate, async (req, res) => {
  const { payment_id, amount, reason } = req.body;

  if (!payment_id) {
    return res.status(400).json({
      error: {
        code: "BAD_REQUEST_ERROR",
        description: "payment_id is required"
      }
    });
  }

  try {
    // 1. Fetch Payment
    const paymentResult = await pool.query(
      "SELECT * FROM payments WHERE id = $1 AND merchant_id = $2",
      [payment_id, req.merchant.id]
    );

    if (paymentResult.rows.length === 0) {
      return res.status(404).json({
        error: {
          code: "NOT_FOUND_ERROR",
          description: "Payment not found"
        }
      });
    }

    const payment = paymentResult.rows[0];

    // 2. Validate Payment Status
    if (payment.status !== "success") {
      return res.status(400).json({
        error: {
          code: "INVALID_REFUND_REQUEST",
          description: "Only successful payments can be refunded"
        }
      });
    }

    // 3. Calculate Existing Refunds
    const existingRefunds = await pool.query(
      "SELECT * FROM refunds WHERE payment_id = $1",
      [payment_id]
    );

    const totalRefunded = existingRefunds.rows.reduce(
      (sum, r) => sum + (r.amount || 0),
      0
    );

    const remainingRefundable = payment.amount - totalRefunded;

    if (remainingRefundable <= 0) {
      return res.status(400).json({
        error: {
          code: "REFUND_LIMIT_EXCEEDED",
          description: "Payment has already been fully refunded"
        }
      });
    }

    // Default amount to full remaining refundable if not specified
    const refundAmount = amount ? parseInt(amount) : remainingRefundable;

    if (isNaN(refundAmount) || refundAmount <= 0) {
      return res.status(400).json({
        error: {
          code: "BAD_REQUEST_ERROR",
          description: "Invalid refund amount"
        }
      });
    }

    if (refundAmount > remainingRefundable) {
      return res.status(400).json({
        error: {
          code: "REFUND_LIMIT_EXCEEDED",
          description: `Refund amount (${refundAmount}) exceeds maximum remaining refundable amount (${remainingRefundable})`
        }
      });
    }

    // 4. Create Refund Record
    const refundId = generateRefundId();

    await pool.query(
      `
      INSERT INTO refunds
      (id, payment_id, order_id, merchant_id, amount, currency, status, reason, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, 'processed', $7, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `,
      [
        refundId,
        payment.id,
        payment.order_id,
        req.merchant.id,
        refundAmount,
        payment.currency || "INR",
        reason || "Customer request"
      ]
    );

    // Write audit log
    await logAuditAction(req.merchant.id, "REFUND_PROCESSED", req.ip, {
      refund_id: refundId,
      payment_id: payment.id,
      amount: refundAmount,
      reason
    });

    // Dispatch webhook
    await dispatchWebhook(req.merchant.id, "refund.processed", {
      refund_id: refundId,
      payment_id: payment.id,
      order_id: payment.order_id,
      amount: refundAmount,
      currency: payment.currency || "INR",
      status: "processed",
      reason: reason || "Customer request"
    });

    return res.status(201).json({
      id: refundId,
      entity: "refund",
      payment_id: payment.id,
      order_id: payment.order_id,
      amount: refundAmount,
      currency: payment.currency || "INR",
      status: "processed",
      reason: reason || "Customer request",
      created_at: new Date().toISOString()
    });

  } catch (err) {
    return res.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        description: "Failed to process refund"
      }
    });
  }
});

/* =========================================
   GET ALL REFUNDS (Authenticated)
========================================= */
router.get("/api/v1/refunds", authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `
      SELECT r.*, p.method, p.vpa, p.card_last4
      FROM refunds r
      JOIN payments p ON r.payment_id = p.id
      WHERE r.merchant_id = $1
      ORDER BY r.created_at DESC
      `,
      [req.merchant.id]
    );

    return res.status(200).json({
      count: result.rows.length,
      refunds: result.rows
    });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        description: "Failed to fetch refunds"
      }
    });
  }
});

/* =========================================
   GET SINGLE REFUND (Authenticated)
========================================= */
router.get("/api/v1/refunds/:id", authenticate, async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query(
      "SELECT * FROM refunds WHERE id = $1 AND merchant_id = $2",
      [id, req.merchant.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: {
          code: "NOT_FOUND_ERROR",
          description: "Refund not found"
        }
      });
    }

    return res.status(200).json(result.rows[0]);
  } catch (err) {
    return res.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        description: "Failed to fetch refund details"
      }
    });
  }
});

module.exports = router;
