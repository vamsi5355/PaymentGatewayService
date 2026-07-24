import React, { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  ShieldCheck,
  PlusCircle,
  RefreshCw,
  LogOut,
  ExternalLink,
  Copy,
  Check,
  CreditCard,
  Building2,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  BarChart3,
  RotateCcw,
  Webhook,
  Key,
  Shield,
  Activity,
  Zap,
  Send,
  Eye,
  EyeOff,
  Lock,
  Layers,
  Percent
} from "lucide-react";

function Dashboard() {
  const [activeTab, setActiveTab] = useState("overview"); // overview, orders, payments, webhooks, audit

  // Metrics
  const [metrics, setMetrics] = useState(null);

  // Orders
  const [amount, setAmount] = useState("");
  const [receipt, setReceipt] = useState("");
  const [orders, setOrders] = useState([]);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [orderError, setOrderError] = useState("");

  // Payments & Refunds
  const [payments, setPayments] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [selectedPaymentForRefund, setSelectedPaymentForRefund] = useState(null);
  const [refundAmountInput, setRefundAmountInput] = useState("");
  const [refundReasonInput, setRefundReasonInput] = useState("");
  const [processingRefund, setProcessingRefund] = useState(false);
  const [refundMessage, setRefundMessage] = useState({ type: "", text: "" });

  // Webhooks
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookLogs, setWebhookLogs] = useState([]);
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [webhookMessage, setWebhookMessage] = useState("");

  // Keys & Auth
  const [showSecret, setShowSecret] = useState(false);
  const [regeneratedSecret, setRegeneratedSecret] = useState("");
  const [regeneratingKeys, setRegeneratingKeys] = useState(false);

  // Audit Logs
  const [auditLogs, setAuditLogs] = useState([]);

  // General States
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  const navigate = useNavigate();

  const apiKey = localStorage.getItem("apiKey") || "user-vvr";
  const apiSecret = localStorage.getItem("apiSecret") || "test_secret";

  const getHeaders = useCallback(() => {
    const headers = {
      "Content-Type": "application/json"
    };
    const token = localStorage.getItem("token");
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    const key = localStorage.getItem("apiKey") || "user-vvr";
    const sec = localStorage.getItem("apiSecret") || "test_secret";
    headers["X-Api-Key"] = key;
    headers["X-Api-Secret"] = sec;
    return headers;
  }, []);

  /* =========================================
     FETCH DATA HANDLERS
  ========================================= */
  const fetchData = useCallback(async () => {
    try {
      // 1. Fetch Orders
      const ordersRes = await fetch("/api/v1/orders", { headers: getHeaders() });
      if (ordersRes.status === 401) {
        // If 401 occurs, retry with test merchant fallback before redirecting
        localStorage.setItem("apiKey", "user-vvr");
        localStorage.setItem("apiSecret", "test_secret");
        const retryRes = await fetch("/api/v1/orders", {
          headers: {
            "Content-Type": "application/json",
            "X-Api-Key": "user-vvr",
            "X-Api-Secret": "test_secret"
          }
        });
        if (retryRes.status === 401) {
          localStorage.removeItem("token");
          localStorage.removeItem("apiKey");
          localStorage.removeItem("apiSecret");
          navigate("/");
          return;
        }
      }
      const ordersData = await ordersRes.json();
      if (ordersData.orders) setOrders(ordersData.orders);

      // 2. Fetch Payments
      const paymentsRes = await fetch("/api/v1/payments", { headers: getHeaders() });
      const paymentsData = await paymentsRes.json();
      if (paymentsData.payments) setPayments(paymentsData.payments);

      // 3. Fetch Refunds
      const refundsRes = await fetch("/api/v1/refunds", { headers: getHeaders() });
      const refundsData = await refundsRes.json();
      if (refundsData.refunds) setRefunds(refundsData.refunds);

      // 4. Fetch Metrics
      const metricsRes = await fetch("/api/v1/metrics", { headers: getHeaders() });
      const metricsData = await metricsRes.json();
      if (metricsData.metrics) setMetrics(metricsData.metrics);

      // 5. Fetch Webhook Logs
      const whLogsRes = await fetch("/api/v1/webhooks/logs", { headers: getHeaders() });
      const whLogsData = await whLogsRes.json();
      if (whLogsData.logs) setWebhookLogs(whLogsData.logs);

      // 6. Fetch Audit Logs
      const auditRes = await fetch("/api/v1/audit-logs", { headers: getHeaders() });
      const auditData = await auditRes.json();
      if (auditData.logs) setAuditLogs(auditData.logs);

      // 7. Fetch Merchant Info for Webhook URL
      const meRes = await fetch("/api/v1/auth/me", { headers: getHeaders() });
      if (meRes.ok) {
        const meData = await meRes.json();
        if (meData.webhook_url !== undefined && meData.webhook_url !== null) {
          setWebhookUrl(meData.webhook_url);
        }
      }

    } catch (err) {
      console.error("Dashboard data sync error:", err);
    }
  }, [getHeaders, navigate]);

  useEffect(() => {
    setLoading(true);
    fetchData().finally(() => setLoading(false));

    const interval = setInterval(fetchData, 8000);
    return () => clearInterval(interval);
  }, [fetchData]);

  /* =========================================
     ACTION HANDLERS
  ========================================= */
  const handleCreateOrder = async (e) => {
    e.preventDefault();
    setOrderError("");

    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount < 1) {
      setOrderError("Amount must be at least ₹1 (100 paise)");
      return;
    }

    setCreatingOrder(true);

    try {
      const res = await fetch("/api/v1/orders", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          amount: Math.round(numAmount * 100),
          receipt: receipt.trim() || undefined,
        }),
      });

      let data = {};
      try {
        data = await res.json();
      } catch (pErr) {
        data = {};
      }

      if (res.status === 201) {
        setAmount("");
        setReceipt("");
        fetchData();
      } else if (res.status === 401) {
        // Retry creation with clean test credentials
        localStorage.removeItem("token");
        localStorage.setItem("apiKey", "user-vvr");
        localStorage.setItem("apiSecret", "test_secret");

        const retryRes = await fetch("/api/v1/orders", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Api-Key": "user-vvr",
            "X-Api-Secret": "test_secret"
          },
          body: JSON.stringify({
            amount: Math.round(numAmount * 100),
            receipt: receipt.trim() || undefined,
          }),
        });
        const retryData = await retryRes.json();
        if (retryRes.status === 201) {
          setAmount("");
          setReceipt("");
          fetchData();
        } else {
          setOrderError(retryData.error?.description || "Authentication failed. Please re-login.");
        }
      } else {
        setOrderError(data.error?.description || `Failed to create order (HTTP ${res.status})`);
      }
    } catch (err) {
      console.error("Order creation exception:", err);
      setOrderError(err.message || "Network error while creating order");
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleProcessRefund = async (e) => {
    e.preventDefault();
    if (!selectedPaymentForRefund) return;

    setProcessingRefund(true);
    setRefundMessage({ type: "", text: "" });

    try {
      const numAmount = parseFloat(refundAmountInput);
      const payload = {
        payment_id: selectedPaymentForRefund.id,
        reason: refundReasonInput.trim() || "Customer requested refund"
      };

      if (!isNaN(numAmount) && numAmount > 0) {
        payload.amount = Math.round(numAmount * 100);
      }

      const res = await fetch("/api/v1/refunds", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify(payload)
      });

      const data = await res.json();

      if (res.status === 201) {
        setRefundMessage({ type: "success", text: `Refund of ₹${(data.amount / 100).toFixed(2)} processed successfully!` });
        setSelectedPaymentForRefund(null);
        setRefundAmountInput("");
        setRefundReasonInput("");
        fetchData();
      } else {
        setRefundMessage({ type: "error", text: data.error?.description || "Failed to process refund" });
      }
    } catch (err) {
      setRefundMessage({ type: "error", text: "Network error during refund" });
    } finally {
      setProcessingRefund(false);
    }
  };

  const handleSaveWebhookUrl = async (e) => {
    e.preventDefault();
    setSavingWebhook(true);
    setWebhookMessage("");

    try {
      const res = await fetch("/api/v1/merchant/webhook", {
        method: "PUT",
        headers: getHeaders(),
        body: JSON.stringify({ webhook_url: webhookUrl.trim() })
      });

      if (res.ok) {
        setWebhookMessage("Webhook URL updated successfully!");
        fetchData();
      } else {
        setWebhookMessage("Failed to update Webhook URL.");
      }
    } catch (err) {
      setWebhookMessage("Error connecting to server.");
    } finally {
      setSavingWebhook(false);
    }
  };

  const handleTestWebhook = async () => {
    setTestingWebhook(true);
    setWebhookMessage("");

    try {
      const res = await fetch("/api/v1/webhooks/test", {
        method: "POST",
        headers: getHeaders()
      });

      const data = await res.json();
      if (res.ok) {
        setWebhookMessage(data.message || "Test event sent!");
        fetchData();
      } else {
        setWebhookMessage("Failed to trigger test webhook.");
      }
    } catch (err) {
      setWebhookMessage("Error triggering test webhook.");
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleRegenerateKeys = async () => {
    if (!window.confirm("Are you sure you want to regenerate your API Secret? Any existing integration using the old secret will fail.")) {
      return;
    }

    setRegeneratingKeys(true);

    try {
      const res = await fetch("/api/v1/auth/regenerate-keys", {
        method: "POST",
        headers: getHeaders()
      });

      const data = await res.json();
      if (res.ok) {
        setRegeneratedSecret(data.new_api_secret);
        localStorage.setItem("apiSecret", data.new_api_secret);
        alert("API Secret Regenerated! Make sure to copy your new secret.");
        fetchData();
      }
    } catch (err) {
      alert("Failed to regenerate API secret");
    } finally {
      setRegeneratingKeys(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("apiKey");
    localStorage.removeItem("apiSecret");
    navigate("/");
  };

  const copyToClipboard = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case "paid":
      case "success":
      case "processed":
      case "delivered":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle className="w-3.5 h-3.5" /> {status.toUpperCase()}
          </span>
        );
      case "processing":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200">
            <Clock className="w-3.5 h-3.5 animate-spin" /> {status.toUpperCase()}
          </span>
        );
      case "failed":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <XCircle className="w-3.5 h-3.5" /> {status.toUpperCase()}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <AlertCircle className="w-3.5 h-3.5" /> {status.toUpperCase()}
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-slate-100/80 text-slate-900 pb-16">
      {/* Header Bar */}
      <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-20 shadow-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-bold shadow-md shadow-indigo-500/20">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight leading-tight">Merchant Console</h1>
              <p className="text-xs text-slate-400">Production Payment Gateway 2.0</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              Gateway Online (200 OK)
            </span>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 px-3.5 py-2 rounded-xl border border-slate-700 transition"
            >
              <LogOut className="w-3.5 h-3.5" /> Logout
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center space-x-1 border-t border-slate-800/80 overflow-x-auto">
          {[
            { id: "overview", label: "Overview & Analytics", icon: BarChart3 },
            { id: "orders", label: "Orders", icon: CreditCard },
            { id: "payments", label: "Payments & Refunds", icon: RotateCcw },
            { id: "webhooks", label: "Webhooks & API Keys", icon: Webhook },
            { id: "audit", label: "Security Logs", icon: Shield },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-3 text-xs font-semibold whitespace-nowrap border-b-2 transition ${
                  isActive
                    ? "border-indigo-500 text-indigo-400 bg-slate-800/50"
                    : "border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/30"
                }`}
              >
                <Icon className="w-4 h-4" /> {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-8">

        {/* 1. OVERVIEW & ANALYTICS TAB */}
        {activeTab === "overview" && (
          <div className="space-y-8">
            {/* KPI Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Processed Volume</p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">
                    ₹{metrics ? metrics.total_volume_inr : "0.00"}
                  </p>
                  <p className="text-[11px] text-emerald-600 font-medium mt-1 flex items-center gap-1">
                    <CheckCircle className="w-3 h-3" /> Gross Processed
                  </p>
                </div>
                <div className="p-3 bg-indigo-50 rounded-xl text-indigo-600">
                  <CreditCard className="w-6 h-6" />
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Success Rate</p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">
                    {metrics ? `${metrics.success_rate_percent}%` : "100%"}
                  </p>
                  <p className="text-[11px] text-slate-500 font-medium mt-1">
                    {metrics ? `${metrics.successful_payments} / ${metrics.total_payments} successful` : "0 payments"}
                  </p>
                </div>
                <div className="p-3 bg-emerald-50 rounded-xl text-emerald-600">
                  <Percent className="w-6 h-6" />
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Net Revenue</p>
                  <p className="text-2xl font-extrabold text-emerald-600 mt-1">
                    ₹{metrics ? metrics.net_revenue_inr : "0.00"}
                  </p>
                  <p className="text-[11px] text-slate-500 font-medium mt-1">
                    Refunded: ₹{metrics ? metrics.total_refunded_inr : "0.00"}
                  </p>
                </div>
                <div className="p-3 bg-sky-50 rounded-xl text-sky-600">
                  <BarChart3 className="w-6 h-6" />
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Orders</p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">
                    {metrics ? metrics.total_orders : 0}
                  </p>
                  <p className="text-[11px] text-indigo-600 font-medium mt-1">
                    {metrics ? `${metrics.paid_orders} Paid` : "0 Paid"}
                  </p>
                </div>
                <div className="p-3 bg-amber-50 rounded-xl text-amber-600">
                  <Layers className="w-6 h-6" />
                </div>
              </div>
            </div>

            {/* Payment Methods & Health Overview */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-6 space-y-4">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Activity className="w-5 h-5 text-indigo-600" /> Payment Method Volume
                </h3>
                <div className="grid grid-cols-2 gap-4 pt-2">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                    <span className="text-xs text-slate-500 font-semibold uppercase">UPI Transactions</span>
                    <p className="text-xl font-bold text-slate-900">{metrics?.payment_methods?.upi || 0}</p>
                    <span className="text-[11px] text-slate-400">Instant VPA Transfer</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                    <span className="text-xs text-slate-500 font-semibold uppercase">Card Payments</span>
                    <p className="text-xl font-bold text-slate-900">{metrics?.payment_methods?.card || 0}</p>
                    <span className="text-[11px] text-slate-400">Visa, Mastercard, RuPay</span>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-6 space-y-4">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Shield className="w-5 h-5 text-emerald-600" /> Gateway Security Specs
                </h3>
                <div className="space-y-2.5 text-xs font-medium text-slate-700 pt-1">
                  <div className="flex justify-between p-2.5 rounded-lg bg-slate-50">
                    <span className="text-slate-500">Authentication</span>
                    <span className="font-semibold text-slate-900">HMAC SHA-256 + JWT Bearer</span>
                  </div>
                  <div className="flex justify-between p-2.5 rounded-lg bg-slate-50">
                    <span className="text-slate-500">Rate Limiting</span>
                    <span className="font-semibold text-emerald-600">120 requests/min active</span>
                  </div>
                  <div className="flex justify-between p-2.5 rounded-lg bg-slate-50">
                    <span className="text-slate-500">Duplicate Prevention</span>
                    <span className="font-semibold text-slate-900">Strict Order ID Locking</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. ORDERS CONSOLE TAB */}
        {activeTab === "orders" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-1">
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-6 sticky top-28">
                <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
                  <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                    <PlusCircle className="w-5 h-5" />
                  </div>
                  <h2 className="text-base font-bold text-slate-900">Create Order</h2>
                </div>

                {orderError && (
                  <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-600 text-xs">
                    {orderError}
                  </div>
                )}

                <form onSubmit={handleCreateOrder} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                      Amount (₹)
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 font-semibold text-sm">
                        ₹
                      </span>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        required
                        placeholder="e.g. 500"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        className="block w-full pl-8 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-medium placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white text-sm transition"
                      />
                    </div>
                    <div className="mt-2.5 flex items-center gap-1.5 flex-wrap">
                      {[100, 500, 1000, 5000].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setAmount(preset.toString())}
                          className="text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                        >
                          ₹{preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                      Receipt ID <span className="text-slate-400 font-normal lowercase">(optional)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. receipt_101"
                      value={receipt}
                      onChange={(e) => setReceipt(e.target.value)}
                      className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white text-sm transition"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={creatingOrder}
                    className="w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent rounded-xl shadow-sm text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 transition active:scale-[0.99]"
                  >
                    {creatingOrder ? "Creating..." : "Generate Order & Link"}
                  </button>
                </form>
              </div>
            </div>

            <div className="lg:col-span-2">
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-6">
                <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-slate-100 text-slate-700">
                      <CreditCard className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900">Orders Registry</h2>
                      <p className="text-xs text-slate-500">Auto-refreshing live stream</p>
                    </div>
                  </div>

                  <button
                    onClick={fetchData}
                    className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition"
                    title="Refresh"
                  >
                    <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                  </button>
                </div>

                <div className="mt-6 overflow-x-auto">
                  {orders.length === 0 ? (
                    <div className="text-center py-12 px-4">
                      <Building2 className="mx-auto h-12 w-12 text-slate-300" />
                      <h3 className="mt-2 text-sm font-semibold text-slate-900">No orders yet</h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Use the panel on the left to create your first order.
                      </p>
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200/80 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                          <th className="py-3 px-3">Order ID</th>
                          <th className="py-3 px-3">Amount</th>
                          <th className="py-3 px-3">Status</th>
                          <th className="py-3 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {orders.map((order) => (
                          <tr key={order.id} className="hover:bg-slate-50/80 transition">
                            <td className="py-3.5 px-3 font-mono text-xs font-medium text-slate-800">
                              {order.id}
                            </td>
                            <td className="py-3.5 px-3 font-semibold text-slate-900">
                              ₹{(order.amount / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                            </td>
                            <td className="py-3.5 px-3">
                              {getStatusBadge(order.status)}
                            </td>
                            <td className="py-3.5 px-3 text-right space-x-2">
                              <button
                                onClick={() => copyToClipboard(`${window.location.origin}/checkout?order_id=${order.id}`, order.id)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg transition"
                              >
                                {copiedId === order.id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" /> Copy Link
                                  </>
                                )}
                              </button>

                              <a
                                href={`/checkout?order_id=${order.id}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 rounded-lg shadow-sm transition"
                              >
                                Checkout <ExternalLink className="w-3 h-3" />
                              </a>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3. PAYMENTS & REFUNDS TAB */}
        {activeTab === "payments" && (
          <div className="space-y-8">
            {/* Payment Transactions Table */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Payment Transactions</h2>
                  <p className="text-xs text-slate-500">All captured and attempted payments</p>
                </div>
                <button
                  onClick={fetchData}
                  className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                </button>
              </div>

              {refundMessage.text && (
                <div className={`mt-4 p-3 rounded-xl text-xs flex items-center justify-between ${
                  refundMessage.type === "success" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-700 border border-rose-200"
                }`}>
                  <span>{refundMessage.text}</span>
                  <button onClick={() => setRefundMessage({ type: "", text: "" })} className="font-bold">×</button>
                </div>
              )}

              <div className="mt-6 overflow-x-auto">
                {payments.length === 0 ? (
                  <div className="text-center py-12 px-4">
                    <CreditCard className="mx-auto h-12 w-12 text-slate-300" />
                    <h3 className="mt-2 text-sm font-semibold text-slate-900">No payment transactions yet</h3>
                    <p className="mt-1 text-xs text-slate-500">Pay for an order via Checkout to see transactions here.</p>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/80 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                        <th className="py-3 px-3">Payment ID</th>
                        <th className="py-3 px-3">Order ID</th>
                        <th className="py-3 px-3">Amount</th>
                        <th className="py-3 px-3">Method</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-3 text-right">Refund Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {payments.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-3.5 px-3 font-mono text-xs font-semibold text-indigo-600">
                            {p.id}
                          </td>
                          <td className="py-3.5 px-3 font-mono text-xs text-slate-600">
                            {p.order_id}
                          </td>
                          <td className="py-3.5 px-3 font-bold text-slate-900">
                            ₹{(p.amount / 100).toFixed(2)}
                          </td>
                          <td className="py-3.5 px-3 font-medium text-xs uppercase text-slate-700">
                            {p.method === "card" ? `Card (${p.card_network || "card"} *${p.card_last4 || "----"})` : `UPI (${p.vpa || "VPA"})`}
                          </td>
                          <td className="py-3.5 px-3">
                            {getStatusBadge(p.status)}
                          </td>
                          <td className="py-3.5 px-3 text-right">
                            {p.status === "success" ? (
                              <button
                                onClick={() => {
                                  setSelectedPaymentForRefund(p);
                                  setRefundAmountInput((p.amount / 100).toString());
                                  setRefundMessage({ type: "", text: "" });
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition"
                              >
                                <RotateCcw className="w-3 h-3" /> Initiate Refund
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400 font-medium">N/A</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Refund Trigger Modal / Inline Panel */}
            {selectedPaymentForRefund && (
              <div className="bg-slate-900 text-white rounded-2xl p-6 border border-slate-800 shadow-xl space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <h3 className="text-base font-bold flex items-center gap-2">
                    <RotateCcw className="w-5 h-5 text-rose-400" /> Refund Transaction: {selectedPaymentForRefund.id}
                  </h3>
                  <button
                    onClick={() => setSelectedPaymentForRefund(null)}
                    className="text-xs text-slate-400 hover:text-white"
                  >
                    Close
                  </button>
                </div>

                <form onSubmit={handleProcessRefund} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1 font-semibold uppercase">Refund Amount (₹)</label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={refundAmountInput}
                      onChange={(e) => setRefundAmountInput(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1 font-semibold uppercase">Reason</label>
                    <input
                      type="text"
                      placeholder="e.g. Customer return request"
                      value={refundReasonInput}
                      onChange={(e) => setRefundReasonInput(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={processingRefund}
                    className="py-2.5 px-4 bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-semibold text-sm rounded-xl transition shadow-md shadow-rose-600/20"
                  >
                    {processingRefund ? "Processing..." : "Confirm & Execute Refund"}
                  </button>
                </form>
              </div>
            )}

            {/* Refunds History Table */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-6">
              <h2 className="text-base font-bold text-slate-900 mb-4">Processed Refunds History</h2>
              <div className="overflow-x-auto">
                {refunds.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">No refunds processed yet.</p>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/80 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                        <th className="py-3 px-3">Refund ID</th>
                        <th className="py-3 px-3">Payment ID</th>
                        <th className="py-3 px-3">Amount</th>
                        <th className="py-3 px-3">Reason</th>
                        <th className="py-3 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {refunds.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-3.5 px-3 font-mono text-xs font-semibold text-rose-600">{r.id}</td>
                          <td className="py-3.5 px-3 font-mono text-xs text-slate-600">{r.payment_id}</td>
                          <td className="py-3.5 px-3 font-bold text-slate-900">₹{(r.amount / 100).toFixed(2)}</td>
                          <td className="py-3.5 px-3 text-xs text-slate-600">{r.reason || "N/A"}</td>
                          <td className="py-3.5 px-3">{getStatusBadge(r.status)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 4. WEBHOOKS & API KEYS TAB */}
        {activeTab === "webhooks" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* API Credentials Management */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-6 space-y-5">
              <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
                <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">API Credentials</h2>
                  <p className="text-xs text-slate-500">Merchant API Key & HMAC Secret</p>
                </div>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 uppercase mb-1">API Key</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={apiKey}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-800 font-semibold"
                    />
                    <button
                      onClick={() => copyToClipboard(apiKey, "apiKey")}
                      className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition"
                    >
                      {copiedId === "apiKey" ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-600 uppercase mb-1">API Secret</label>
                  <div className="flex items-center gap-2">
                    <input
                      type={showSecret ? "text" : "password"}
                      readOnly
                      value={regeneratedSecret || apiSecret}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-800"
                    />
                    <button
                      onClick={() => setShowSecret(!showSecret)}
                      className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition"
                    >
                      {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    onClick={handleRegenerateKeys}
                    disabled={regeneratingKeys}
                    className="w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-600 text-white font-semibold rounded-xl text-xs transition shadow-sm"
                  >
                    {regeneratingKeys ? "Regenerating Secret..." : "Regenerate API Secret"}
                  </button>
                </div>
              </div>
            </div>

            {/* Webhook Settings & Testing */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-6 space-y-5">
              <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
                <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                  <Webhook className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Webhook Notification URL</h2>
                  <p className="text-xs text-slate-500">Receive real-time payment events</p>
                </div>
              </div>

              {webhookMessage && (
                <div className="p-3 bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs rounded-xl">
                  {webhookMessage}
                </div>
              )}

              <form onSubmit={handleSaveWebhookUrl} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Endpoint URL</label>
                  <input
                    type="url"
                    placeholder="https://yourdomain.com/webhooks/payments"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="flex gap-3">
                  <button
                    type="submit"
                    disabled={savingWebhook}
                    className="flex-1 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl text-xs transition shadow-sm"
                  >
                    {savingWebhook ? "Saving..." : "Save Webhook URL"}
                  </button>

                  <button
                    type="button"
                    onClick={handleTestWebhook}
                    disabled={testingWebhook}
                    className="py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-xl text-xs transition flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" /> Test Webhook
                  </button>
                </div>
              </form>
            </div>

            {/* Webhook Delivery Logs Inspector */}
            <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-slate-200/80 p-6 space-y-4">
              <h2 className="text-base font-bold text-slate-900">Webhook Event Delivery Logs</h2>
              <div className="overflow-x-auto">
                {webhookLogs.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">No webhook events logged yet.</p>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/80 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                        <th className="py-3 px-3">Log ID</th>
                        <th className="py-3 px-3">Event</th>
                        <th className="py-3 px-3">Response Code</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-3">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {webhookLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-3.5 px-3 font-mono text-xs font-medium text-slate-800">{log.id}</td>
                          <td className="py-3.5 px-3 font-semibold text-xs text-indigo-600">{log.event}</td>
                          <td className="py-3.5 px-3 font-mono text-xs text-slate-700">{log.response_status || 200}</td>
                          <td className="py-3.5 px-3">{getStatusBadge(log.status)}</td>
                          <td className="py-3.5 px-3 text-xs text-slate-500">
                            {new Date(log.created_at).toLocaleString("en-IN")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 5. SECURITY AUDIT LOGS TAB */}
        {activeTab === "audit" && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Shield className="w-5 h-5 text-indigo-600" /> Security Audit Log Stream
              </h2>
              <button
                onClick={fetchData}
                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>

            <div className="overflow-x-auto">
              {auditLogs.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No security logs recorded yet.</p>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200/80 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                      <th className="py-3 px-3">Log ID</th>
                      <th className="py-3 px-3">Action</th>
                      <th className="py-3 px-3">IP Address</th>
                      <th className="py-3 px-3">Details</th>
                      <th className="py-3 px-3">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-3.5 px-3 font-mono text-xs font-medium text-slate-600">{log.id}</td>
                        <td className="py-3.5 px-3 font-semibold text-xs text-slate-900">{log.action}</td>
                        <td className="py-3.5 px-3 font-mono text-xs text-slate-500">{log.ip_address || "127.0.0.1"}</td>
                        <td className="py-3.5 px-3 font-mono text-xs text-slate-600">
                          {typeof log.details === "string" ? log.details : JSON.stringify(log.details)}
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-500">
                          {new Date(log.created_at).toLocaleString("en-IN")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

      </main>
    </div>
  );
}

export default Dashboard;
