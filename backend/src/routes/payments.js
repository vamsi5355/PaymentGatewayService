const express = require("express");
const crypto = require("crypto");
const pool = require("../config/db");
const authenticate = require("../middleware/auth");
const { generatePaymentId } = require("../utils/idGenerator");
const {
  validateVPA,
  validateCardNumber,
  validateExpiry,
  detectCardNetwork
} = require("../services/ValidationService");
const { dispatchWebhook } = require("../services/WebhookService");
const { logAuditAction } = require("../utils/auditLogger");

const router = express.Router();

/* =========================================
   GET ALL PAYMENTS (Authenticated)
========================================= */
router.get("/api/v1/payments", authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `
      SELECT p.*, o.receipt
      FROM payments p
      JOIN orders o ON p.order_id = o.id
      WHERE p.merchant_id = $1
      ORDER BY p.created_at DESC
      `,
      [req.merchant.id]
    );

    return res.status(200).json({
      count: result.rows.length,
      payments: result.rows
    });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        description: "Failed to fetch payments"
      }
    });
  }
});

/* =========================================
   GET SINGLE PAYMENT (Authenticated)
========================================= */
router.get("/api/v1/payments/:id", authenticate, async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query(
      "SELECT * FROM payments WHERE id = $1 AND merchant_id = $2",
      [id, req.merchant.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: {
          code: "NOT_FOUND_ERROR",
          description: "Payment not found"
        }
      });
    }

    return res.status(200).json(result.rows[0]);
  } catch (err) {
    return res.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        description: "Failed to fetch payment details"
      }
    });
  }
});

/* =========================================
   VERIFY PAYMENT (Authenticated Signature / Status Check)
========================================= */
router.post("/api/v1/payments/:id/verify", authenticate, async (req, res) => {
  const { id } = req.params;
  const { signature, order_id } = req.body;

  try {
    const result = await pool.query(
      "SELECT * FROM payments WHERE id = $1 AND merchant_id = $2",
      [id, req.merchant.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: {
          code: "NOT_FOUND_ERROR",
          description: "Payment record not found"
        }
      });
    }

    const payment = result.rows[0];

    // Optional HMAC signature check if signature provided
    if (signature && order_id) {
      const expectedSignature = crypto
        .createHmac("sha256", req.merchant.api_secret)
        .update(`${order_id}|${id}`)
        .digest("hex");

      if (signature !== expectedSignature) {
        return res.status(400).json({
          verified: false,
          error: {
            code: "INVALID_SIGNATURE",
            description: "Payment verification signature mismatch"
          }
        });
      }
    }

    const isSuccess = payment.status === "success";

    return res.status(200).json({
      verified: isSuccess,
      payment_id: payment.id,
      order_id: payment.order_id,
      amount: payment.amount,
      status: payment.status,
      method: payment.method,
      created_at: payment.created_at
    });

  } catch (err) {
    return res.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        description: "Payment verification failed"
      }
    });
  }
});

/* =========================================
   CREATE PAYMENT (Authenticated)
========================================= */
router.post("/api/v1/payments", authenticate, async (req, res) => {
  return processPayment(req, res, req.merchant.id);
});

/* =========================================
   CREATE PAYMENT (Public Checkout)
========================================= */
router.post("/api/v1/payments/public", async (req, res) => {
  const { order_id } = req.body;

  if (!order_id) {
    return res.status(400).json({
      error: {
        code: "BAD_REQUEST_ERROR",
        description: "order_id is required"
      }
    });
  }

  const orderResult = await pool.query(
    "SELECT * FROM orders WHERE id = $1",
    [order_id]
  );

  if (orderResult.rows.length === 0) {
    return res.status(404).json({
      error: {
        code: "NOT_FOUND_ERROR",
        description: "Order not found"
      }
    });
  }

  const order = orderResult.rows[0];
  return processPayment(req, res, order.merchant_id);
});

/* =========================================
   CORE PAYMENT PROCESSING
========================================= */
async function processPayment(req, res, merchantId) {
  const { order_id, method, vpa, card } = req.body;

  if (!order_id || !method) {
    return res.status(400).json({
      error: {
        code: "BAD_REQUEST_ERROR",
        description: "Missing order_id or method"
      }
    });
  }

  const orderResult = await pool.query(
    "SELECT * FROM orders WHERE id = $1",
    [order_id]
  );

  if (orderResult.rows.length === 0) {
    return res.status(404).json({
      error: {
        code: "NOT_FOUND_ERROR",
        description: "Order not found"
      }
    });
  }

  const order = orderResult.rows[0];

  // Prevent paying already completed order
  if (order.status === "paid") {
    return res.status(400).json({
      error: {
        code: "BAD_REQUEST_ERROR",
        description: "Order is already paid"
      }
    });
  }

  // Idempotency check: check if processing or success payment exists
  const existingPayment = await pool.query(
    "SELECT * FROM payments WHERE order_id = $1 AND status IN ('processing','success')",
    [order.id]
  );

  if (existingPayment.rows.length > 0) {
    return res.status(400).json({
      error: {
        code: "DUPLICATE_PAYMENT_ERROR",
        description: "Payment for this order is already in progress or completed"
      }
    });
  }

  /* ========= VALIDATIONS ========= */
  if (method === "upi") {
    if (!vpa || !validateVPA(vpa)) {
      return res.status(400).json({
        error: {
          code: "INVALID_VPA",
          description: "Invalid Virtual Payment Address format"
        }
      });
    }
  } else if (method === "card") {
    if (!card) {
      return res.status(400).json({
        error: {
          code: "BAD_REQUEST_ERROR",
          description: "Card payload is required"
        }
      });
    }

    const { number, expiry_month, expiry_year } = card;

    if (!validateCardNumber(number)) {
      return res.status(400).json({
        error: {
          code: "INVALID_CARD_NUMBER",
          description: "Luhn card checksum verification failed"
        }
      });
    }

    if (!validateExpiry(expiry_month, expiry_year)) {
      return res.status(400).json({
        error: {
          code: "EXPIRED_CARD",
          description: "Card has expired or invalid expiration date"
        }
      });
    }
  } else {
    return res.status(400).json({
      error: {
        code: "UNSUPPORTED_METHOD",
        description: "Payment method must be 'upi' or 'card'"
      }
    });
  }

  /* ========= LOCK ORDER & CREATE PAYMENT ========= */
  await pool.query(
    "UPDATE orders SET status='processing', updated_at=CURRENT_TIMESTAMP WHERE id=$1",
    [order.id]
  );

  const paymentId = generatePaymentId();
  const cardNetwork = method === "card" ? detectCardNetwork(card.number) : null;
  const last4 = method === "card" ? card.number.replace(/\D/g, "").slice(-4) : null;

  await pool.query(
    `
    INSERT INTO payments
    (id, order_id, merchant_id, amount, currency, method, status, vpa, card_network, card_last4)
    VALUES ($1, $2, $3, $4, $5, $6, 'processing', $7, $8, $9)
    `,
    [
      paymentId,
      order.id,
      merchantId,
      order.amount,
      order.currency,
      method,
      method === "upi" ? vpa : null,
      cardNetwork,
      last4
    ]
  );

  await logAuditAction(merchantId, "PAYMENT_ATTEMPT", req.ip, {
    payment_id: paymentId,
    order_id: order.id,
    amount: order.amount,
    method
  });

  /* ========= SIMULATION / PROCESSING ========= */
  let delay = 1000;
  let success = true;

  if (process.env.TEST_MODE !== "false") {
    delay = parseInt(process.env.TEST_PROCESSING_DELAY || "1000");
    success = process.env.TEST_PAYMENT_SUCCESS !== "false";
  } else {
    delay = Math.floor(Math.random() * 2000) + 1000;
    success = method === "upi" ? Math.random() < 0.92 : Math.random() < 0.96;
  }

  await new Promise(resolve => setTimeout(resolve, delay));

  const finalStatus = success ? "success" : "failed";

  await pool.query(
    `
    UPDATE payments
    SET status=$1,
        error_code=$2,
        error_description=$3,
        updated_at=CURRENT_TIMESTAMP
    WHERE id=$4
    `,
    [
      finalStatus,
      success ? null : "PAYMENT_FAILED",
      success ? null : "Transaction declined by bank processor",
      paymentId
    ]
  );

  if (success) {
    await pool.query(
      "UPDATE orders SET status='paid', updated_at=CURRENT_TIMESTAMP WHERE id=$1",
      [order.id]
    );

    await dispatchWebhook(merchantId, "payment.success", {
      payment_id: paymentId,
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      method,
      status: "success"
    });
  } else {
    await pool.query(
      "UPDATE orders SET status='created', updated_at=CURRENT_TIMESTAMP WHERE id=$1",
      [order.id]
    );

    await dispatchWebhook(merchantId, "payment.failed", {
      payment_id: paymentId,
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      method,
      status: "failed",
      error_code: "PAYMENT_FAILED"
    });
  }

  return res.status(201).json({
    id: paymentId,
    order_id: order.id,
    merchant_id: merchantId,
    amount: order.amount,
    currency: order.currency,
    method,
    status: finalStatus,
    vpa: method === "upi" ? vpa : undefined,
    card_network: cardNetwork,
    card_last4: last4,
    created_at: new Date().toISOString()
  });
}

module.exports = router;
