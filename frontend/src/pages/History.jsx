import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import Navbar from "../components/DashboardNavbar";
import { motion, AnimatePresence } from "framer-motion";

export default function History() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedRow, setExpandedRow] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      navigate("/login");
      return;
    }
    fetchHistory(token);
  }, []);

  const fetchHistory = async (token) => {
    try {
      const res = await axios.get("http://localhost:4000/api/predict/history", {
        headers: { Authorization: `Bearer ${token}` }
      });
      setHistory(res.data.history || []);
    } catch (err) {
      setError("Failed to load history. " + (err.response?.data?.error || err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  };

  const severityColor = (s) =>
    s === "HIGH" ? "text-red-400 bg-red-500/15 border-red-500/30" :
      s === "MEDIUM" ? "text-orange-400 bg-orange-500/15 border-orange-500/30" :
        "text-green-400 bg-green-500/15 border-green-500/30";

  const probColor = (p) =>
    p >= 70 ? "text-red-400" : p >= 40 ? "text-orange-400" : "text-green-400";

  const probBarColor = (p) =>
    p >= 70 ? "bg-gradient-to-r from-red-500 to-red-400" :
      p >= 40 ? "bg-gradient-to-r from-orange-500 to-orange-400" :
        "bg-gradient-to-r from-green-500 to-green-400";

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#030711] via-[#0A1A2F] to-[#04131C] text-white">
      <Navbar
        extraButtons={
          <div className="flex gap-4 items-center">
            <button onClick={handleLogout} className="bg-gradient-to-r from-red-500 to-pink-500 hover:from-pink-500 hover:to-red-500 px-4 py-2 text-sm rounded-lg font-medium transition-all">Logout</button>
          </div>
        }
      />

      <div className="pt-24 px-6 md:px-10 pb-16">
        <motion.h1
          initial={{ opacity: 0, y: -30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}
          className="text-4xl font-extrabold bg-gradient-to-r from-teal-400 to-cyan-500 bg-clip-text text-transparent mb-2"
        >
          📋 Transaction History
        </motion.h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}
          className="text-gray-400 mb-8">
          All your past fraud detection predictions, powered by our ML model.
        </motion.p>

        {loading && (
          <div className="flex justify-center py-20">
            <div className="flex items-center gap-3 text-teal-400 animate-pulse text-lg">
              <svg className="animate-spin h-6 w-6" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
              </svg>
              Loading your history...
            </div>
          </div>
        )}

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-6 text-red-400 text-center">
            {error}
          </div>
        )}

        {!loading && !error && history.length === 0 && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
            className="text-center py-20 text-gray-500">
            <p className="text-5xl mb-4">📭</p>
            <p className="text-xl font-semibold text-gray-400">No predictions yet</p>
            <p className="text-sm mt-2">Go to the Dashboard and run your first fraud prediction.</p>
            <button onClick={() => navigate("/dashboard")}
              className="mt-6 px-6 py-3 bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-600 hover:to-cyan-600 text-white rounded-lg font-medium transition-all">
              → Go to Dashboard
            </button>
          </motion.div>
        )}

        {!loading && history.length > 0 && (
          <AnimatePresence>
            <div className="space-y-4">
              {/* Summary Stats */}
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
                {[
                  { label: "Total Predictions", value: history.length, color: "text-cyan-400" },
                  { label: "Fraud Detected", value: history.filter(h => h.isFraud).length, color: "text-red-400" },
                  { label: "Legitimate", value: history.filter(h => !h.isFraud).length, color: "text-teal-400" }
                ].map((stat, i) => (
                  <motion.div key={i} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.1 }}
                    className="p-5 bg-white/5 border border-white/10 rounded-xl text-center">
                    <p className="text-gray-400 text-sm">{stat.label}</p>
                    <h3 className={`text-3xl font-bold mt-1 ${stat.color}`}>{stat.value}</h3>
                  </motion.div>
                ))}
              </motion.div>

              {/* History Table */}
              {history.map((item, idx) => (
                <motion.div
                  key={item._id}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.04 }}
                  className={`rounded-xl border overflow-hidden shadow-md cursor-pointer transition-all ${item.isFraud
                    ? "bg-red-500/5 border-red-500/25 hover:border-red-400/50"
                    : "bg-teal-500/5 border-teal-500/20 hover:border-teal-400/40"}`}
                  onClick={() => setExpandedRow(expandedRow === item._id ? null : item._id)}
                >
                  {/* Row Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    {/* Left: date + prediction */}
                    <div className="flex items-center gap-4">
                      <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${item.isFraud ? "bg-red-500 shadow-[0_0_6px_#ef4444]" : "bg-teal-500 shadow-[0_0_6px_#14b8a6]"}`} />
                      <div>
                        <p className={`font-semibold text-sm ${item.isFraud ? "text-red-300" : "text-teal-300"}`}>
                          {item.isFraud ? "⚠️ Fraudulent" : "✅ Legitimate"}
                        </p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {new Date(item.transactionDateTime).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    {/* Middle: amount + probability */}
                    <div className="flex items-center gap-6 text-sm">
                      <div className="text-center">
                        <p className="text-gray-500 text-xs">Amount</p>
                        <p className="text-gray-200 font-semibold">₹{parseFloat(item.amount).toFixed(2)}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-gray-500 text-xs">Fraud Probability</p>
                        <p className={`font-bold text-lg ${probColor(item.fraudProbability)}`}>
                          {parseFloat(item.fraudProbability).toFixed(1)}%
                        </p>
                      </div>
                    </div>

                    {/* Right: probability bar + expand */}
                    <div className="flex items-center gap-3">
                      <div className="w-24 bg-gray-700 rounded-full h-2 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${probBarColor(item.fraudProbability)}`}
                          style={{ width: `${item.fraudProbability}%` }}
                        />
                      </div>
                      <span className="text-gray-500 text-sm">{expandedRow === item._id ? "▲" : "▼"}</span>
                    </div>
                  </div>

                  {/* Expanded Detail */}
                  <AnimatePresence>
                    {expandedRow === item._id && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.3 }}
                        className="border-t border-white/10 px-5 py-4 space-y-4 bg-black/20"
                      >
                        {/* AI Summary */}
                        {item.aiSummary && (
                          <div>
                            <p className="text-xs font-semibold text-purple-400 uppercase tracking-wide mb-1">🧠 ML Model Analysis</p>
                            <p className="text-gray-300 text-sm leading-relaxed">{item.aiSummary}</p>
                          </div>
                        )}

                        {/* Detailed Analysis */}
                        {item.detailedAnalysis && (
                          <div className="bg-white/5 rounded-lg p-3 border border-white/5">
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Detailed Analysis</p>
                            <p className="text-gray-400 text-sm leading-relaxed">{item.detailedAnalysis}</p>
                          </div>
                        )}

                        {/* Risk Factors */}
                        {item.riskFactors?.length > 0 && (
                          <div>
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Risk Factors</p>
                            <div className="space-y-2">
                              {item.riskFactors.map((f, i) => (
                                <div key={i} className={`flex items-start gap-3 p-3 rounded-lg border ${severityColor(f.severity)}`}>
                                  <span className="mt-0.5 text-sm">{f.severity === "HIGH" ? "🔴" : f.severity === "MEDIUM" ? "🟡" : "🟢"}</span>
                                  <div className="flex-1">
                                    <p className="text-sm font-medium text-gray-200">{f.factor_name}</p>
                                    <p className="text-xs text-gray-400 mt-0.5">{f.description}</p>
                                    {f.recommendation && (
                                      <p className="text-xs text-yellow-400/80 mt-1">💡 {f.recommendation}</p>
                                    )}
                                  </div>
                                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${severityColor(f.severity)}`}>{f.severity}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Recommendation */}
                        {item.recommendation && (
                          <div className={`flex items-center gap-3 p-3 rounded-lg ${item.isFraud ? "bg-red-500/10 border border-red-500/30" : "bg-green-500/10 border border-green-500/30"}`}>
                            <span>{item.isFraud ? "🛡️" : "✅"}</span>
                            <div>
                              <p className="text-xs text-gray-500 uppercase tracking-wide">Recommendation</p>
                              <p className={`text-sm font-semibold mt-0.5 ${item.isFraud ? "text-red-300" : "text-green-300"}`}>
                                {item.recommendation}
                              </p>
                            </div>
                          </div>
                        )}

                        {/* Recorded at */}
                        <p className="text-xs text-gray-600 text-right">Recorded: {new Date(item.createdAt).toLocaleString()}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              ))}
            </div>
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}
