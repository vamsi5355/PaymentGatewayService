# Payment Gateway 2.0 — Production-Inspired Engine & Merchant Platform

A professional, production-grade payment processing gateway inspired by industry standards (Razorpay / Stripe). Built using **Node.js, Express, PostgreSQL, and React**, featuring **multi-method payment processing (UPI & Card with Luhn validation), Refunds Engine, Webhook Notifications, Audit Logging, HMAC Signature Verification, and JWT/API-Key Authentication**.

---

## 🏗️ System Architecture

```
                                  ┌─────────────────────────────┐
                                  │   Merchant Console (React)  │
                                  └──────────────┬──────────────┘
                                                 │
                                     JWT / API Key Headers
                                                 │
                                                 ▼
┌──────────────────────────────┐  HTTP Requests  ┌─────────────────────────────┐
│  Customer Hosted Checkout    ├────────────────►│  Payment Gateway Engine     │
│  Page (UPI / Card / Status)  │                 │  (Node.js / Express API)    │
└──────────────────────────────┘                 └──────────────┬──────────────┘
                                                                │
                                                  Pessimistic Queries /
                                                  Audit & Webhook Logs
                                                                │
                                                                ▼
                                                 ┌─────────────────────────────┐
                                                 │   PostgreSQL Database       │
                                                 │ (or In-Memory Hybrid Store) │
                                                 └─────────────────────────────┘
```

---

## 🛠️ Technology Stack

- **Backend**: Node.js, Express.js
- **Frontend**: React 18, Vite, Tailwind CSS, Lucide Icons
- **Database**: PostgreSQL (with automatic hybrid fallback for single-command zero-config running)
- **Security**: JSON Web Tokens (JWT), HMAC-SHA256, Crypto API, Rate-Limiter Middleware

---

## 🔐 Credentials & Test Merchant

On server boot, a test merchant is automatically seeded:

- **Merchant ID**: `550e8400-e29b-41d4-a716-446655440000`
- **Email**: `test@example.com`
- **API Key**: `user-vvr`
- **API Secret**: `test_secret`

---

## 📡 API Reference

### 1. Authentication & Security
- `POST /api/v1/auth/login` — Login with API Key/Secret or email to receive JWT.
- `GET /api/v1/auth/me` — Fetch current merchant profile.
- `POST /api/v1/auth/regenerate-keys` — Regenerate API secret safely.

### 2. Orders Management
- `POST /api/v1/orders` — Create a payment order (Requires Auth).
- `GET /api/v1/orders` — List merchant orders (Requires Auth).
- `GET /api/v1/orders/:id` — Get order details (Requires Auth).
- `GET /api/v1/orders/:id/public` — Public endpoint for checkout rendering (No Auth required).

### 3. Payments Engine
- `POST /api/v1/payments/public` — Execute UPI / Card payment.
- `GET /api/v1/payments` — Fetch all payment transactions.
- `GET /api/v1/payments/:id` — Get single payment detail.
- `POST /api/v1/payments/:id/verify` — Verify payment HMAC signature.

### 4. Refunds Engine
- `POST /api/v1/refunds` — Process full/partial refund for successful payment.
- `GET /api/v1/refunds` — List merchant refunds.
- `GET /api/v1/refunds/:id` — Fetch refund record.

### 5. Webhooks & Monitoring
- `PUT /api/v1/merchant/webhook` — Configure webhook endpoint URL.
- `GET /api/v1/webhooks/logs` — Inspect webhook delivery attempts.
- `POST /api/v1/webhooks/test` — Dispatch sample webhook test event.
- `GET /api/v1/metrics` — Aggregate volume, success rate, and method breakdown.
- `GET /api/v1/audit-logs` — Fetch security audit events.
- `GET /health` — Gateway system health & database state.

---

## 🚀 Running the Project

To start the full-stack server (Backend API + React Frontend):

```bash
# Install dependencies (if needed)
npm install

# Start development server on port 3000
npm run dev
```

Visit the app in your browser at `http://localhost:3000`.
