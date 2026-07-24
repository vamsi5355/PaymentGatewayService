const pool = require("../config/db");
const { generateAuditLogId } = require("./idGenerator");

async function logAuditAction(merchantId, action, ipAddress = "127.0.0.1", details = {}) {
  try {
    const logId = generateAuditLogId();
    await pool.query(
      `
      INSERT INTO audit_logs (id, merchant_id, action, ip_address, details, created_at)
      VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
      `,
      [logId, merchantId, action, ipAddress, JSON.stringify(details)]
    );
  } catch (err) {
    console.warn("Failed to write audit log:", err.message);
  }
}

module.exports = { logAuditAction };
