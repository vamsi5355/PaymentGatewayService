import React, { useEffect, useState } from "react";
import {
  ShieldCheck,
  CreditCard,
  QrCode,
  Lock,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  Loader2,
  Info
} from "lucide-react";

function Checkout() {
  const [order, setOrder] = useState(null);
  const [loadingOrder, setLoadingOrder] = useState(true);
  const [orderError, setOrderError] = useState("");

  const [method, setMethod] = useState("upi");

  // UPI fields
  const [vpa, setVpa] = useState("");

  // Card fields
  const [cardNumber, setCardNumber] = useState("");
  const [expiryMonth, setExpiryMonth] = useState("");
  const [expiryYear, setExpiryYear] = useState("");
  const [cvv, setCvv] = useState("");
  const [holderName, setHolderName] = useState("");

  // Payment processing state
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");

  const params = new URLSearchParams(window.location.search);
  const orderId = params.get("order_id");

  useEffect(() => {
    if (!orderId) {
      setOrderError("No order ID provided in URL.");
      setLoadingOrder(false);
      return;
    }

    fetch(`/api/v1/orders/${orderId}/public`)
      .then((res) => {
        if (!res.ok) throw new Error("Order not found or invalid");
        return res.json();
      })
      .then((data) => {
        setOrder(data);
        setLoadingOrder(false);
      })
      .catch((err) => {
        setOrderError(err.message || "Failed to load order");
        setLoadingOrder(false);
      });
  }, [orderId]);

  const detectCardNetwork = (num) => {
    const cleaned = num.replace(/[\s-]/g, "");
    if (cleaned.startsWith("4")) return "Visa";
    if (/^5[1-5]/.test(cleaned)) return "Mastercard";
    if (/^(34|37)/.test(cleaned)) return "Amex";
    if (/^(60|65|8[1-9])/.test(cleaned)) return "RuPay";
    return "";
  };

  const handlePayment = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    setProcessing(true);

    let body;

    if (method === "upi") {
      if (!vpa.trim()) {
        setErrorMessage("Please enter a valid Virtual Payment Address (VPA)");
        setProcessing(false);
        return;
      }
      body = {
        order_id: orderId,
        method: "upi",
        vpa: vpa.trim(),
      };
    } else if (method === "card") {
      if (!cardNumber || !expiryMonth || !expiryYear || !cvv || !holderName) {
        setErrorMessage("Please fill in all card details");
        setProcessing(false);
        return;
      }
      body = {
        order_id: orderId,
        method: "card",
        card: {
          number: cardNumber.replace(/[\s-]/g, ""),
          expiry_month: expiryMonth,
          expiry_year: expiryYear,
          cvv: cvv,
          holder_name: holderName,
        },
      };
    }

    try {
      const res = await fetch("/api/v1/payments/public", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (res.status === 201) {
        setResult("success");
      } else {
        setResult("failed");
        setErrorMessage(data.error?.description || "Payment processing failed");
      }
    } catch (err) {
      setResult("failed");
      setErrorMessage("Network error during payment processing");
    } finally {
      setProcessing(false);
    }
  };

  if (loadingOrder) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-4">
        <Loader2 className="w-8 h-8 text-indigo-500 animate-spin mb-3" />
        <p className="text-sm font-medium text-slate-400">Loading order checkout...</p>
      </div>
    );
  }

  if (orderError || !order) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-4">
        <div className="bg-slate-800 p-8 rounded-2xl border border-slate-700 max-w-md w-full text-center">
          <XCircle className="w-12 h-12 text-rose-500 mx-auto mb-3" />
          <h2 className="text-xl font-bold text-white mb-2">Order Error</h2>
          <p className="text-sm text-slate-400 mb-6">{orderError || "Order not found"}</p>
          <a
            href="/dashboard"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-xl transition"
          >
            <ArrowLeft className="w-4 h-4" /> Return to Dashboard
          </a>
        </div>
      </div>
    );
  }

  if (result === "success") {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-4">
        <div className="bg-slate-800 p-8 rounded-2xl border border-slate-700/80 max-w-md w-full text-center shadow-2xl">
          <div className="w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h2 className="text-2xl font-extrabold text-white">Payment Successful!</h2>
          <p className="text-xs text-slate-400 mt-1">Transaction completed safely</p>

          <div className="my-6 p-4 rounded-xl bg-slate-900/80 border border-slate-700/60 text-left space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Order ID:</span>
              <span className="font-mono text-slate-200">{order.id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Amount Paid:</span>
              <span className="font-bold text-emerald-400">₹{(order.amount / 100).toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Payment Method:</span>
              <span className="uppercase text-slate-200 font-semibold">{method}</span>
            </div>
          </div>

          <button
            onClick={() => (window.location.href = "/dashboard")}
            className="w-full flex justify-center items-center gap-2 py-3.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-xl shadow-lg shadow-emerald-600/20 transition"
          >
            Back to Merchant Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (result === "failed") {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-4">
        <div className="bg-slate-800 p-8 rounded-2xl border border-slate-700/80 max-w-md w-full text-center shadow-2xl">
          <div className="w-16 h-16 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto mb-4">
            <XCircle className="w-10 h-10" />
          </div>
          <h2 className="text-2xl font-extrabold text-white">Payment Failed</h2>
          <p className="text-xs text-slate-400 mt-1">{errorMessage || "Transaction could not be completed."}</p>

          <div className="my-6 p-4 rounded-xl bg-slate-900/80 border border-slate-700/60 text-left space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Order ID:</span>
              <span className="font-mono text-slate-200">{order.id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Amount:</span>
              <span className="font-bold text-slate-200">₹{(order.amount / 100).toFixed(2)}</span>
            </div>
          </div>

          <div className="space-y-3">
            <button
              onClick={() => {
                setResult(null);
                setErrorMessage("");
              }}
              className="w-full py-3.5 px-4 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-xl shadow-md transition"
            >
              Try Again
            </button>
            <button
              onClick={() => (window.location.href = "/dashboard")}
              className="w-full py-2.5 text-xs text-slate-400 hover:text-white transition"
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  const networkName = detectCardNetwork(cardNumber);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full mx-auto space-y-6">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <span className="font-bold text-sm text-white tracking-wide">Hosted Checkout</span>
          </div>
          <span className="flex items-center gap-1 text-xs text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20">
            <Lock className="w-3 h-3" /> 256-bit Encrypted
          </span>
        </div>

        <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-xl flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400 font-medium">Paying Merchant</p>
            <p className="text-xs font-mono text-indigo-300 mt-0.5">{order.id}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-400 font-medium">Total Amount</p>
            <p className="text-2xl font-extrabold text-white mt-0.5">
              ₹{(order.amount / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </p>
          </div>
        </div>

        <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 shadow-2xl space-y-6">
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
              <Info className="w-4 h-4 shrink-0" /> {errorMessage}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
              Select Payment Method
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMethod("upi")}
                className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-semibold text-xs border transition ${
                  method === "upi"
                    ? "bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-600/25"
                    : "bg-slate-800/80 border-slate-700/80 text-slate-300 hover:bg-slate-800"
                }`}
              >
                <QrCode className="w-4 h-4" /> UPI Payment
              </button>
              <button
                type="button"
                onClick={() => setMethod("card")}
                className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-semibold text-xs border transition ${
                  method === "card"
                    ? "bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-600/25"
                    : "bg-slate-800/80 border-slate-700/80 text-slate-300 hover:bg-slate-800"
                }`}
              >
                <CreditCard className="w-4 h-4" /> Card Payment
              </button>
            </div>
          </div>

          <form onSubmit={handlePayment} className="space-y-5">
            {method === "upi" && (
              <div className="space-y-3">
                <label className="block text-xs font-semibold text-slate-300">
                  Virtual Payment Address (VPA)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. user@paytm or john@okhdfcbank"
                  value={vpa}
                  onChange={(e) => setVpa(e.target.value)}
                  className="block w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />

                <div className="pt-1 flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] text-slate-500 font-semibold uppercase">Presets:</span>
                  {["user@paytm", "john.doe@okhdfcbank", "test@phonepe"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setVpa(preset)}
                      className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-indigo-300 transition"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {method === "card" && (
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-xs font-semibold text-slate-300">Card Number</label>
                    {networkName && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                        {networkName}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="4111 1111 1111 1111"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className="block w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Expiry MM</label>
                    <input
                      type="text"
                      maxLength={2}
                      required
                      placeholder="12"
                      value={expiryMonth}
                      onChange={(e) => setExpiryMonth(e.target.value)}
                      className="block w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-sm text-center font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Expiry YY</label>
                    <input
                      type="text"
                      maxLength={4}
                      required
                      placeholder="30"
                      value={expiryYear}
                      onChange={(e) => setExpiryYear(e.target.value)}
                      className="block w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-sm text-center font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">CVV</label>
                    <input
                      type="password"
                      maxLength={4}
                      required
                      placeholder="123"
                      value={cvv}
                      onChange={(e) => setCvv(e.target.value)}
                      className="block w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-sm text-center font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Cardholder Name</label>
                  <input
                    type="text"
                    required
                    placeholder="John Doe"
                    value={holderName}
                    onChange={(e) => setHolderName(e.target.value)}
                    className="block w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={processing}
              className="w-full flex justify-center items-center gap-2 py-3.5 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-semibold text-sm rounded-xl shadow-lg shadow-indigo-600/25 transition active:scale-[0.99]"
            >
              {processing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Processing Payment...
                </>
              ) : (
                <>
                  Pay ₹{(order.amount / 100).toFixed(2)}
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default Checkout;
