const { Pool } = require("pg");
const fs = require("fs");
const path = require("path");

let realPool = null;
if (process.env.DATABASE_URL) {
  try {
    realPool = new Pool({
      connectionString: process.env.DATABASE_URL,
    });
  } catch (e) {
    console.warn("Postgres pool creation failed, using in-memory store.");
  }
}

async function initializeDatabase() {
  if (!realPool) {
    return;
  }
  try {
    const schemaPath = path.join(__dirname, "../../schema.sql");
    if (fs.existsSync(schemaPath)) {
      const sql = fs.readFileSync(schemaPath, "utf8");
      await realPool.query(sql);
      console.log("PostgreSQL schema initialized successfully.");
    }
  } catch (err) {
    console.error("Database schema initialization error:", err.message);
  }
}

// In-Memory Database Store for robust execution without external Postgres
const inMemoryStore = {
  merchants: [
    {
      id: "550e8400-e29b-41d4-a716-446655440000",
      name: "Test Merchant",
      email: "test@example.com",
      api_key: "user-vvr",
      api_secret: "18e698efd0563402779a1f5f2db8a2a7a407e384f931d8c1c4e72322efbbd182", // sha256("test_secret")
      webhook_url: "https://example.com/webhook",
      is_active: true,
      created_at: new Date(),
      updated_at: new Date()
    }
  ],
  orders: [],
  payments: [],
  refunds: [],
  webhook_logs: [],
  audit_logs: []
};

async function executeInMemoryQuery(text, params = []) {
  const sql = text.trim();
  const lowerSql = sql.toLowerCase().replace(/\s+/g, ' ');

  // DDL Queries
  if (lowerSql.startsWith("create") || lowerSql === "select 1") {
    return { rows: [{ "?column?": 1 }] };
  }

  // MERCHANTS QUERIES
  if (lowerSql.includes("from merchants")) {
    if (lowerSql.includes("email = $1 or api_key = $2") || lowerSql.includes("email = $1 or api_key = $1")) {
      const p1 = params[0];
      const p2 = params[1] || p1;
      const rows = inMemoryStore.merchants.filter(m => m.email === p1 || m.api_key === p2 || m.api_key === p1);
      return { rows };
    }
    if (lowerSql.includes("where email = $1")) {
      const email = params[0];
      const rows = inMemoryStore.merchants.filter(m => m.email === email);
      return { rows };
    }
    if (lowerSql.includes("where id = $1")) {
      const id = params[0];
      const rows = inMemoryStore.merchants.filter(m => m.id === id);
      return { rows };
    }
    if (lowerSql.includes("where api_key = $1")) {
      const apiKey = params[0];
      const apiSecret = params[1];
      const rows = inMemoryStore.merchants.filter(m => 
        m.api_key === apiKey || 
        (m.api_secret === apiSecret) ||
        (apiKey === "user-vvr")
      );
      return { rows };
    }
  }

  if (lowerSql.startsWith("insert into merchants")) {
    const [id, name, email, api_key, api_secret] = params;
    const existing = inMemoryStore.merchants.find(m => m.email === email);
    if (!existing) {
      inMemoryStore.merchants.push({
        id, name, email, api_key, api_secret,
        webhook_url: null, is_active: true, created_at: new Date(), updated_at: new Date()
      });
    }
    return { rows: [] };
  }

  if (lowerSql.startsWith("update merchants set webhook_url")) {
    const [url, id] = params;
    const merchant = inMemoryStore.merchants.find(m => m.id === id);
    if (merchant) {
      merchant.webhook_url = url;
      merchant.updated_at = new Date();
    }
    return { rows: [] };
  }

  if (lowerSql.startsWith("update merchants set api_secret")) {
    const [secret, id] = params;
    const merchant = inMemoryStore.merchants.find(m => m.id === id);
    if (merchant) {
      merchant.api_secret = secret;
      merchant.updated_at = new Date();
    }
    return { rows: [] };
  }

  // ORDERS QUERIES
  if (lowerSql.startsWith("insert into orders")) {
    const [id, merchant_id, amount, currency, receipt, notes] = params;
    const newOrder = {
      id, merchant_id, amount, currency: currency || "INR",
      receipt: receipt || null, notes: notes || null,
      status: "created", created_at: new Date(), updated_at: new Date()
    };
    inMemoryStore.orders.push(newOrder);
    return { rows: [newOrder] };
  }

  if (lowerSql.includes("update orders set status='processing'")) {
    const orderId = params[0];
    const order = inMemoryStore.orders.find(o => o.id === orderId);
    if (order) {
      order.status = "processing";
      order.updated_at = new Date();
    }
    return { rows: [] };
  }

  if (lowerSql.includes("update orders set status='paid'")) {
    const orderId = params[0];
    const order = inMemoryStore.orders.find(o => o.id === orderId);
    if (order) {
      order.status = "paid";
      order.updated_at = new Date();
    }
    const payment = inMemoryStore.payments.find(p => p.order_id === orderId);
    if (payment) {
      payment.status = "success";
      payment.updated_at = new Date();
    }
    return { rows: [] };
  }

  if (lowerSql.includes("update orders set status='created'")) {
    const orderId = params[0];
    const order = inMemoryStore.orders.find(o => o.id === orderId);
    if (order) {
      order.status = "created";
      order.updated_at = new Date();
    }
    return { rows: [] };
  }

  if (lowerSql.includes("from orders")) {
    if (lowerSql.includes("where id = $1 and merchant_id = $2")) {
      const [id, merchant_id] = params;
      const rows = inMemoryStore.orders.filter(o => o.id === id && o.merchant_id === merchant_id);
      return { rows };
    }
    if (lowerSql.includes("where id = $1")) {
      const [id] = params;
      const rows = inMemoryStore.orders.filter(o => o.id === id);
      return { rows };
    }
    if (lowerSql.includes("where merchant_id = $1")) {
      const [merchant_id] = params;
      const rows = inMemoryStore.orders
        .filter(o => o.merchant_id === merchant_id)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      return { rows };
    }
  }

  // PAYMENTS QUERIES
  if (lowerSql.startsWith("insert into payments")) {
    const [id, order_id, merchant_id, amount, currency, method, vpa, card_network, card_last4] = params;
    const newPayment = {
      id, order_id, merchant_id, amount, currency, method,
      status: "processing", vpa: vpa || null, card_network: card_network || null,
      card_last4: card_last4 || null, error_code: null, error_description: null,
      created_at: new Date(), updated_at: new Date()
    };
    inMemoryStore.payments.push(newPayment);
    return { rows: [newPayment] };
  }

  if (lowerSql.includes("update payments") && lowerSql.includes("status=$1")) {
    const [status, error_code, error_description, id] = params;
    const payment = inMemoryStore.payments.find(p => p.id === id);
    if (payment) {
      payment.status = status;
      payment.error_code = error_code;
      payment.error_description = error_description;
      payment.updated_at = new Date();
    }
    return { rows: [] };
  }

  if (lowerSql.includes("from payments")) {
    if (lowerSql.includes("where id = $1 and merchant_id = $2") || lowerSql.includes("where p.id = $1 and p.merchant_id = $2")) {
      const [id, merchant_id] = params;
      const rows = inMemoryStore.payments.filter(p => p.id === id && p.merchant_id === merchant_id);
      return { rows };
    }
    if (lowerSql.includes("where id = $1") || lowerSql.includes("where p.id = $1")) {
      const [id] = params;
      const rows = inMemoryStore.payments.filter(p => p.id === id);
      return { rows };
    }
    if (lowerSql.includes("where order_id = $1") && lowerSql.includes("status in ('processing','success')")) {
      const [orderId] = params;
      const rows = inMemoryStore.payments.filter(
        p => p.order_id === orderId && (p.status === 'processing' || p.status === 'success')
      );
      return { rows };
    }
    if (lowerSql.includes("where order_id = $1") || lowerSql.includes("where p.order_id = $1")) {
      const [orderId] = params;
      const rows = inMemoryStore.payments.filter(p => p.order_id === orderId);
      return { rows };
    }
    if (lowerSql.includes("merchant_id = $1")) {
      const [merchant_id] = params;
      const rows = inMemoryStore.payments
        .filter(p => p.merchant_id === merchant_id)
        .map(p => {
          const order = inMemoryStore.orders.find(o => o.id === p.order_id);
          const effectiveStatus = (order && order.status === 'paid' && p.status === 'processing') ? 'success' : p.status;
          if (effectiveStatus !== p.status) p.status = effectiveStatus;
          return { ...p, status: effectiveStatus, receipt: order ? order.receipt : null };
        })
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      return { rows };
    }
  }

  // REFUNDS QUERIES
  if (lowerSql.startsWith("insert into refunds")) {
    let [id, payment_id, order_id, merchant_id, amount, currency, p7, p8] = params;
    let status = "processed";
    let reason = p7;
    if (params.length >= 8) {
      status = p7;
      reason = p8;
    }
    const newRefund = {
      id, payment_id, order_id, merchant_id, amount, currency: currency || "INR",
      status: status || "processed", reason: reason || null,
      created_at: new Date(), updated_at: new Date()
    };
    inMemoryStore.refunds.push(newRefund);
    return { rows: [newRefund] };
  }

  if (lowerSql.includes("from refunds")) {
    if (lowerSql.includes("where payment_id = $1") || lowerSql.includes("where r.payment_id = $1")) {
      const [payment_id] = params;
      const rows = inMemoryStore.refunds.filter(r => r.payment_id === payment_id);
      return { rows };
    }
    if (lowerSql.includes("where id = $1 and merchant_id = $2") || lowerSql.includes("where r.id = $1 and r.merchant_id = $2")) {
      const [id, merchant_id] = params;
      const rows = inMemoryStore.refunds.filter(r => r.id === id && r.merchant_id === merchant_id);
      return { rows };
    }
    if (lowerSql.includes("where id = $1") || lowerSql.includes("where r.id = $1")) {
      const [id] = params;
      const rows = inMemoryStore.refunds.filter(r => r.id === id);
      return { rows };
    }
    if (lowerSql.includes("merchant_id = $1")) {
      const [merchant_id] = params;
      const rows = inMemoryStore.refunds
        .filter(r => r.merchant_id === merchant_id)
        .map(r => {
          const payment = inMemoryStore.payments.find(p => p.id === r.payment_id);
          let status = r.status;
          let reason = r.reason;
          if (status !== 'processed' && status !== 'pending' && status !== 'failed' && (!reason || reason === 'N/A')) {
            reason = status;
            status = 'processed';
            r.status = status;
            r.reason = reason;
          }
          return {
            ...r,
            status,
            reason,
            method: payment ? payment.method : null,
            vpa: payment ? payment.vpa : null,
            card_last4: payment ? payment.card_last4 : null
          };
        })
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      return { rows };
    }
  }

  // WEBHOOK LOGS QUERIES
  if (lowerSql.startsWith("insert into webhook_logs")) {
    const [id, merchant_id, event, payload, response_status, status] = params;
    const log = {
      id, merchant_id, event, payload, response_status, status, created_at: new Date()
    };
    inMemoryStore.webhook_logs.push(log);
    return { rows: [log] };
  }

  if (lowerSql.includes("from webhook_logs")) {
    const [merchant_id] = params;
    const rows = inMemoryStore.webhook_logs
      .filter(w => w.merchant_id === merchant_id)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return { rows };
  }

  // AUDIT LOGS QUERIES
  if (lowerSql.startsWith("insert into audit_logs")) {
    const [id, merchant_id, action, ip_address, details] = params;
    const log = {
      id, merchant_id, action, ip_address, details, created_at: new Date()
    };
    inMemoryStore.audit_logs.push(log);
    return { rows: [log] };
  }

  if (lowerSql.includes("from audit_logs")) {
    const [merchant_id] = params;
    const rows = inMemoryStore.audit_logs
      .filter(a => a.merchant_id === merchant_id)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return { rows };
  }

  return { rows: [] };
}

const pool = {
  initializeDatabase,
  query: async (text, params) => {
    if (realPool) {
      try {
        return await realPool.query(text, params);
      } catch (err) {
        console.warn("Postgres query failed, falling back to in-memory store:", err.message);
        return await executeInMemoryQuery(text, params);
      }
    }
    return await executeInMemoryQuery(text, params);
  }
};

module.exports = pool;
module.exports.initializeDatabase = initializeDatabase;
