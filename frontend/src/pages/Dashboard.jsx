import React, { useEffect, useState } from "react";
import axios from "axios";
import Papa from "papaparse";
import Navbar from "../components/DashboardNavbar";
import Swal from "sweetalert2";
import {
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from "recharts";
import { motion, AnimatePresence } from "framer-motion";



export default function Dashboard() {
  const [data, setData] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [stats, setStats] = useState({ fraud: 0, legit: 0 });
  const [loading, setLoading] = useState(false);
  const [userName, setUserName] = useState("User");
  const [activeTab, setActiveTab] = useState("form");
  const [singleResult, setSingleResult] = useState(null);
  const [aiExplanation, setAiExplanation] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [pcaLoading, setPcaLoading] = useState(false);
  const [pcaSampleInfo, setPcaSampleInfo] = useState(null);

  // ── Transaction Limit ──
  const [transactionLimit, setTransactionLimit] = useState(null); // current saved limit
  const [limitInput, setLimitInput] = useState("");               // input field value
  const [limitSaving, setLimitSaving] = useState(false);

  // Default transactionDateTime to current local datetime-local string
  const nowLocal = () => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  };

  const initialFormState = {
    transactionDateTime: nowLocal(),
    Time: "", Amount: "",
    V1: "", V2: "", V3: "", V4: "", V5: "", V6: "", V7: "",
    V8: "", V9: "", V10: "", V11: "", V12: "", V13: "", V14: "",
    V15: "", V16: "", V17: "", V18: "", V19: "", V20: "", V21: "",
    V22: "", V23: "", V24: "", V25: "", V26: "", V27: "", V28: ""
  };
  const [formData, setFormData] = useState(initialFormState);
  const COLORS = ["#14b8a6", "#ef4444"];

  useEffect(() => {
    try {
      const storedUser = JSON.parse(localStorage.getItem("user"));
      if (storedUser?.name) setUserName(storedUser.name);
    } catch { setUserName("User"); }

    // Fetch current transaction limit
    const token = localStorage.getItem("token");
    if (token) {
      axios.get("http://localhost:4000/api/user/settings", {
        headers: { Authorization: `Bearer ${token}` }
      }).then(res => {
        setTransactionLimit(res.data.transactionLimit ?? null);
        setLimitInput(res.data.transactionLimit !== null && res.data.transactionLimit !== undefined ? String(res.data.transactionLimit) : "");
      }).catch(() => {});
    }
  }, []);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  // ── Save transaction limit ──
  const handleSaveLimit = async () => {
    const val = parseFloat(limitInput);
    if (!limitInput.trim() || isNaN(val) || val < 10000) {
      Swal.fire({
        icon: "warning",
        title: "Invalid Limit",
        text: "Minimum transaction limit is ₹10,000.",
        background: "#0f172a",
        color: "#e0e0e0",
        confirmButtonColor: "#14b8a6",
      });
      return;
    }
    if (val > 5000000) {
      Swal.fire({
        icon: "warning",
        title: "Invalid Limit",
        text: "Maximum transaction limit is ₹50,00,000.",
        background: "#0f172a",
        color: "#e0e0e0",
        confirmButtonColor: "#14b8a6",
      });
      return;
    }
    setLimitSaving(true);
    const token = localStorage.getItem("token");
    try {
      const res = await axios.put("http://localhost:4000/api/user/settings",
        { transactionLimit: val },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setTransactionLimit(res.data.transactionLimit ?? null);
      Swal.fire({
        icon: "success",
        title: "Limit Updated",
        text: res.data.message,
        background: "#0f172a",
        color: "#e0e0e0",
        confirmButtonColor: "#14b8a6",
      });
    } catch (err) {
      Swal.fire({
        icon: "error",
        title: "Failed to Save",
        text: err.response?.data?.error || "Could not save limit.",
        background: "#0f172a",
        color: "#e0e0e0",
        confirmButtonColor: "#14b8a6",
      });
    } finally {
      setLimitSaving(false);
    }
  };

  const handleSinglePredict = async (e) => {
    e.preventDefault();

    if (!formData.Amount || parseFloat(formData.Amount) < 1 || !formData.Time || parseFloat(formData.Time) < 1) {
      Swal.fire({
        icon: "warning",
        title: "Invalid Input",
        text: "Both Time and Amount must be at least 1.",
        background: "#0f172a",
        color: "#e0e0e0",
        confirmButtonColor: "#14b8a6",
      });
      return;
    }

    // ── Client-side limit check ──
    if (transactionLimit !== null && parseFloat(formData.Amount) > transactionLimit) {
      Swal.fire({
        icon: "error",
        title: "⛔ Transaction Blocked",
        html: `<p>Amount <strong>₹${parseFloat(formData.Amount).toFixed(2)}</strong> exceeds your set limit of <strong>₹${parseFloat(transactionLimit).toFixed(2)}</strong>.</p><p style="margin-top:8px;font-size:13px;color:#9ca3af;">Go to <strong>⚙️ Settings</strong> to update your limit.</p>`,
        background: "#0f172a",
        color: "#e0e0e0",
        confirmButtonColor: "#14b8a6",
      });
      return;
    }

    setLoading(true);
    setSingleResult(null);
    setAiExplanation(null);

    try {
      const token = localStorage.getItem("token");

      // Build transaction payload
      const transactionData = { transactionDateTime: formData.transactionDateTime };
      Object.keys(formData).forEach(key => {
        if (key !== "transactionDateTime") {
          transactionData[key] = parseFloat(formData[key]) || 0;
        }
      });

      // POST to backend (Node.js) — which calls NVIDIA NIM directly
      const res = await axios.post("http://localhost:4000/api/predict/single", transactionData, {
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        }
      });

      const result = res.data;
      setSingleResult(result);
      setAiExplanation(result); // NVIDIA NIM result already contains full explanation
      setLoading(false);

      // Show SweetAlert
      Swal.fire({
        icon: result.isFraud ? "warning" : "success",
        title: result.isFraud ? "⚠️ Fraudulent Transaction!" : "✅ Legitimate Transaction",
        html: `
          <p><strong>Prediction:</strong> ${result.prediction}</p>
          <p><strong>Fraud Probability:</strong> ${parseFloat(result.fraudProbability).toFixed(1)}%</p>
          <p style="font-size:12px;color:#6ee7b7;margin-top:8px;">📧 Transaction alert email sent!</p>
        `,
        confirmButtonColor: "#14b8a6",
        background: "#0f172a",
        color: "#e0e0e0",
      });

    } catch (err) {
      console.error("❌ Error:", err);
      const errorMsg = err.response?.data?.error || "Something went wrong. Please try again.";
      Swal.fire({ icon: "error", title: "Prediction Failed", text: errorMsg });
      setLoading(false);
      setAiLoading(false);
    }
  };

  const handleReset = () => {
    setFormData(initialFormState);
    setSingleResult(null);
    setAiExplanation(null);
    setPcaSampleInfo(null);
  };

  const handleImportPCA = async () => {
    setPcaLoading(true);
    setPcaSampleInfo(null);
    try {
      const res = await axios.get("http://127.0.0.1:5000/get-pca-values");
      const { pca_values, row_index, total_rows, is_fraud, class: classVal } = res.data;

      // Fill only V1–V28 (Amount and Time remain manual)
      const updates = {};
      for (let i = 1; i <= 28; i++) {
        const key = `V${i}`;
        updates[key] = pca_values[key] !== undefined ? String(pca_values[key]) : "";
      }

      setFormData(prev => ({ ...prev, ...updates }));
      setPcaSampleInfo({ row_index, total_rows, is_fraud, classVal });
    } catch (err) {
      console.error("❌ PCA import error:", err);
      Swal.fire({
        icon: "error",
        title: "Import Failed",
        text: err.response?.data?.error || "Could not connect to ML service. Is it running on port 5000?",
        confirmButtonColor: "#14b8a6",
        background: "#0f172a",
        color: "#e0e0e0",
      });
    } finally {
      setPcaLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    Swal.fire({ icon: "success", title: "Logged Out", text: "You have successfully logged out.", confirmButtonColor: "#14b8a6" })
      .then(() => (window.location.href = "/login"));
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setLoading(true);

    try {
      Papa.parse(file, {
        header: true,
        complete: async function (results) {
          const parsedData = results?.data || [];
          setData(parsedData);
          const formData = new FormData();
          formData.append("file", file);
          const res = await axios.post("http://127.0.0.1:5000/predict", formData, {
            headers: { "Content-Type": "multipart/form-data" },
          });
          const preds = res.data?.predictions || [];
          setPredictions(preds);
          const fraud = preds.filter((p) => p === 1).length;
          const legit = preds.filter((p) => p === 0).length;
          setStats({ fraud, legit });
          setLoading(false);
          Swal.fire({
            icon: fraud > 0 ? "warning" : "success",
            title: fraud > 0 ? "⚠️ Fraudulent Transactions Found!" : "✅ Analysis Complete!",
            text: `Detected ${fraud} fraudulent and ${legit} legitimate transactions.`,
            confirmButtonColor: "#14b8a6",
          });
        },
      });
    } catch (err) {
      console.error("❌ Error:", err);
      Swal.fire({ icon: "error", title: "Prediction Failed", text: "Something went wrong." });
      setLoading(false);
    }
  };

  const chartData = [{ name: "Legitimate", value: stats.legit }, { name: "Fraudulent", value: stats.fraud }];
  const barData = [{ name: "Fraudulent", value: stats.fraud }, { name: "Legitimate", value: stats.legit }];
  const detailedData = data.map((row, i) => ({
    id: i + 1, amount: row?.Amount || "-", time: row?.Time || "-",
    prediction: predictions[i] === 1 ? "Fraudulent" : predictions[i] === 0 ? "Legitimate" : "-",
  }));

  const severityColor = (s) => s === "HIGH" ? "bg-red-500" : s === "MEDIUM" ? "bg-orange-500" : "bg-green-500";
  const riskLevelColor = (l) => l === "HIGH" ? "text-red-400" : l === "ELEVATED" ? "text-orange-400" : l === "MODERATE" ? "text-yellow-400" : "text-green-400";

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#030711] via-[#0A1A2F] to-[#04131C] text-white">
      <Navbar
        extraButtons={
          <div className="flex gap-4 items-center">
            <span className="text-gray-300 text-sm">👤 {userName}</span>
            <button onClick={handleLogout} className="bg-gradient-to-r from-red-500 to-pink-500 hover:from-pink-500 hover:to-red-500 px-4 py-2 text-sm rounded-lg font-medium transition-all">Logout</button>
          </div>
        }
      />

      <div className="pt-24 px-10">
        <motion.h1 initial={{ opacity: 0, y: -30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }}
          className="text-4xl font-extrabold bg-gradient-to-r from-teal-400 to-cyan-500 bg-clip-text text-transparent mb-8">
          Welcome, {userName}!
        </motion.h1>

        <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.2 }}
          className="bg-white/5 border border-white/10 p-8 rounded-2xl shadow-lg">
          <div className="flex justify-center gap-4 mb-6 flex-wrap">
            <button onClick={() => setActiveTab("form")}
              className={`px-6 py-2 rounded-lg font-medium transition-all ${activeTab === "form" ? "bg-gradient-to-r from-teal-500 to-cyan-500 text-white" : "bg-white/10 text-gray-400 hover:bg-white/20"}`}>
              📝 Manual Entry
            </button>
            <button onClick={() => setActiveTab("settings")}
              className={`px-6 py-2 rounded-lg font-medium transition-all ${activeTab === "settings" ? "bg-gradient-to-r from-violet-500 to-purple-500 text-white" : "bg-white/10 text-gray-400 hover:bg-white/20"}`}>
              ⚙️ Settings
            </button>
          </div>

          {activeTab === "form" && (
            <div>
              <h2 className="text-xl font-semibold mb-6 text-teal-400 text-center">Enter Transaction Details</h2>
              <form onSubmit={handleSinglePredict} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">📅 Transaction Date &amp; Time</label>
                    <input type="datetime-local" name="transactionDateTime" value={formData.transactionDateTime} onChange={handleInputChange}
                      className="w-full px-4 py-2 bg-slate-800 border border-gray-600 rounded-lg text-white focus:outline-none focus:border-teal-400" />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">Amount (₹)</label>
                    <input type="number" name="Amount" value={formData.Amount} onChange={handleInputChange} placeholder="e.g., 149.62" step="any" min="1" required className="w-full px-4 py-2 bg-slate-800 border border-gray-600 rounded-lg text-white focus:outline-none focus:border-teal-400" />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">Time <span className="text-gray-600 text-xs">(seconds since dataset start)</span></label>
                    <input type="number" name="Time" value={formData.Time} onChange={handleInputChange} placeholder="e.g., 1" step="any" min="1" required className="w-full px-4 py-2 bg-slate-800 border border-gray-600 rounded-lg text-white focus:outline-none focus:border-teal-400" />
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                    <h3 className="text-lg font-medium text-gray-300">PCA Components (V1-V28)</h3>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleImportPCA}
                        disabled={pcaLoading}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-all shadow-lg shadow-purple-900/30"
                      >
                        {pcaLoading ? (
                          <>
                            <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                            </svg>
                            Importing...
                          </>
                        ) : (
                          <>
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                              <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
                            </svg>
                            Import PCA from Dataset
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-gray-500 mb-4">
                    These are anonymized features. <strong>Normal values range from -5 to +5</strong>. 
                    Values further outside this range (e.g., -15 or +10) are extremely rare and strongly increase fraud probability. 
                    <br/><span className="italic">Pro Tip: Click <strong className="text-purple-400">Import PCA from Dataset</strong> to auto-fill with a real transaction from the dataset, or try setting V14 to -12 to trigger an alert.</span>
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-3">
                    {Array.from({ length: 28 }, (_, i) => i + 1).map((num) => (
                      <div key={`V${num}`}>
                        <label className="block text-xs text-gray-500 mb-1">V{num}</label>
                        <input type="number" name={`V${num}`} value={formData[`V${num}`]} onChange={handleInputChange} placeholder="0" step="any" className="w-full px-2 py-1.5 bg-slate-800 border border-gray-600 rounded text-white text-sm focus:outline-none focus:border-teal-400" />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-center gap-4 pt-4">
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex items-center gap-2 px-8 py-3 bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-600 hover:to-cyan-600 text-white rounded-lg font-medium transition-all disabled:opacity-60"
                  >
                    {loading ? (
                      <>
                        <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                        </svg>
                        Analyzing...
                      </>
                    ) : (
                      <>🔮 Predict Transaction</>
                    )}
                  </button>
                  <button type="button" onClick={handleReset} className="px-8 py-3 bg-white/10 hover:bg-white/20 text-gray-300 rounded-lg font-medium transition-all">🔄 Reset</button>
                </div>
              </form>

              {/* ═══ FULL-SCREEN LOADING OVERLAY ═══ */}
              {loading && (
                <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/60 backdrop-blur-sm">
                  <div className="flex flex-col items-center gap-6 p-10 rounded-2xl bg-white/5 border border-white/10 shadow-2xl">
                    {/* Outer ring */}
                    <div className="relative flex items-center justify-center w-24 h-24">
                      <div className="absolute inset-0 rounded-full border-4 border-teal-500/20"></div>
                      <div className="absolute inset-0 rounded-full border-4 border-t-teal-400 border-r-transparent border-b-transparent border-l-transparent animate-spin"></div>
                      <div className="absolute inset-2 rounded-full border-4 border-t-transparent border-r-transparent border-b-cyan-400 border-l-transparent animate-spin" style={{ animationDirection: 'reverse', animationDuration: '0.8s' }}></div>
                      <span className="text-3xl">🔍</span>
                    </div>
                    <div className="text-center">
                      <p className="text-xl font-bold text-teal-300 mb-1">Analyzing Transaction</p>
                      <p className="text-sm text-gray-400 animate-pulse">Running fraud detection model...</p>
                    </div>
                    <div className="flex gap-1.5">
                      {[0, 1, 2, 3, 4].map(i => (
                        <div key={i} className="w-2 h-2 rounded-full bg-teal-400 animate-bounce" style={{ animationDelay: `${i * 0.12}s` }} />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ═══ RESULTS ═══ */}
              <AnimatePresence>
                {singleResult && (
                  <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}
                    transition={{ duration: 0.5 }} className="mt-8 space-y-6">

                    {/* Prediction Banner */}
                    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
                      className={`p-6 rounded-xl text-center ${singleResult.isFraud ? "bg-red-500/20 border border-red-500/50" : "bg-teal-500/20 border border-teal-500/50"}`}>
                      <h3 className={`text-2xl font-bold ${singleResult.isFraud ? "text-red-400" : "text-teal-400"}`}>
                        {singleResult.isFraud ? "⚠️ Fraudulent Transaction" : "✅ Legitimate Transaction"}
                      </h3>
                      <p className="text-gray-300 mt-2">
                        Fraud Probability: <span className="font-semibold text-xl">{parseFloat(singleResult.fraudProbability).toFixed(1)}%</span>
                      </p>
                      {/* Probability bar */}
                      <div className="mt-3 w-full max-w-xs mx-auto bg-gray-700 rounded-full h-3 overflow-hidden">
                        <motion.div initial={{ width: 0 }}
                          animate={{ width: `${singleResult.fraudProbability}%` }}
                          transition={{ delay: 0.3, duration: 0.8, ease: "easeOut" }}
                          className={`h-full rounded-full ${singleResult.fraudProbability >= 70 ? "bg-gradient-to-r from-red-500 to-red-400" : singleResult.fraudProbability >= 40 ? "bg-gradient-to-r from-orange-500 to-orange-400" : "bg-gradient-to-r from-green-500 to-green-400"}`} />
                      </div>
                      {singleResult.alert_status && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}
                          className="mt-3 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-teal-500/20 border border-teal-500/40">
                          <span className="relative flex h-2.5 w-2.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-teal-500"></span>
                          </span>
                          <span className="text-teal-400 text-sm font-medium">
                            📧 {singleResult.alert_status.sent ? `Alert sent to ${singleResult.alert_status.to}` : "Transaction alert logged (configure SMTP for email)"}
                          </span>
                        </motion.div>
                      )}
                    </motion.div>

                    {/* ═══ ML MODEL ANALYSIS ═══ */}
                    <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.2, duration: 0.5 }}
                      className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden shadow-lg">

                      <div className="bg-gradient-to-r from-purple-600/30 to-pink-600/30 px-6 py-4 border-b border-white/10">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <h3 className="text-lg font-bold text-purple-300 flex items-center gap-2">
                            🧠 ML Model Fraud Analysis
                          </h3>
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-500/30 text-green-300 border border-green-500/40">
                              ✨ ML-Powered Detection
                            </span>
                            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                              singleResult.fraudProbability >= 70 ? "bg-red-500/30 text-red-300" :
                              singleResult.fraudProbability >= 40 ? "bg-orange-500/30 text-orange-300" :
                              "bg-green-500/30 text-green-300"}`}>
                              {singleResult.fraudProbability >= 70 ? "HIGH" : singleResult.fraudProbability >= 40 ? "MEDIUM" : "LOW"} Risk
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* ML Model Summary */}
                      {singleResult.summary ? (
                        <div className="px-6 py-4">
                          <p className="text-gray-300 text-sm leading-relaxed">{singleResult.summary}</p>
                        </div>
                      ) : (
                        <div className="px-6 py-4">
                          <p className="text-gray-400 text-sm">Analysis complete. See details below.</p>
                        </div>
                      )}

                      {/* Detailed Analysis */}
                      {singleResult.detailed_analysis && (
                        <div className="px-6 pb-4">
                          <h4 className="text-sm font-semibold text-purple-400 uppercase tracking-wide mb-2">Detailed Analysis</h4>
                          <div className="bg-white/5 rounded-lg p-4 border border-white/5">
                            <p className="text-gray-400 text-sm leading-relaxed">{singleResult.detailed_analysis}</p>
                          </div>
                        </div>
                      )}

                      {/* Risk Factors */}
                      {singleResult.risk_factors?.length > 0 && (
                        <div className="px-6 pb-4">
                          <h4 className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-3">Risk Factors</h4>
                          <div className="space-y-2">
                            {singleResult.risk_factors.map((factor, idx) => (
                              <motion.div key={idx} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: 0.3 + idx * 0.08 }}
                                className={`p-3 rounded-lg border ${factor.severity === "HIGH" ? "bg-red-500/10 border-red-500/20" :
                                  factor.severity === "MEDIUM" ? "bg-orange-500/10 border-orange-500/20" :
                                    "bg-white/5 border-white/10"
                                  }`}>
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-sm font-medium text-gray-200">
                                    {factor.severity === "HIGH" ? "🔴" : factor.severity === "MEDIUM" ? "🟡" : "🟢"}{" "}
                                    {factor.factor_name || "Risk Factor"}
                                  </span>
                                  <span className={`${severityColor(factor.severity)} text-white text-xs px-2.5 py-0.5 rounded-full font-medium`}>
                                    {factor.severity}
                                  </span>
                                </div>
                                <p className="text-xs text-gray-400 ml-5">{factor.description}</p>
                                {factor.recommendation && (
                                  <p className="text-xs text-yellow-400/80 ml-5 mt-1">💡 {factor.recommendation}</p>
                                )}
                              </motion.div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Recommendation */}
                      {singleResult.recommendation && (
                        <div className="px-6 pb-5">
                          <div className={`rounded-lg p-4 flex items-start gap-3 ${singleResult.isFraud ? "bg-red-500/10 border border-red-500/30" : "bg-green-500/10 border border-green-500/30"
                            }`}>
                            <span className="text-xl mt-0.5">{singleResult.isFraud ? "🛡️" : "✅"}</span>
                            <div>
                              <h5 className="text-sm font-semibold text-gray-200 mb-1">Recommendation</h5>
                              <p className={`text-sm font-medium ${singleResult.isFraud ? "text-red-300" : "text-green-300"}`}>
                                {singleResult.recommendation}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}


                    </motion.div>

                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {activeTab === "csv" && (
            <div className="text-center">
              <h2 className="text-xl font-semibold mb-4 text-teal-400">Upload Transactions CSV for Prediction</h2>
              <input type="file" accept=".csv" onChange={handleFileUpload} className="block mx-auto mb-4 text-gray-400 border border-gray-600 rounded-lg cursor-pointer bg-slate-800 focus:outline-none p-2" />
              <a href="/fraud_test.csv" download className="inline-block px-4 py-2 bg-teal-500 hover:bg-teal-600 text-white rounded-lg text-sm transition-all">⬇️ Download Sample CSV</a>
              {loading && <p className="mt-4 text-gray-400 animate-pulse">🔍 Analyzing... Please wait.</p>}
            </div>
          )}

          {/* ═══ SETTINGS TAB ═══ */}
          {activeTab === "settings" && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
              className="max-w-lg mx-auto space-y-6">

              <h2 className="text-xl font-semibold text-violet-400 text-center">⚙️ Account Settings</h2>

              {/* Transaction Limit Card */}
              <div className="bg-white/5 border border-white/10 rounded-2xl p-6 shadow-lg">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-red-500 flex items-center justify-center text-xl">💳</div>
                  <div>
                    <h3 className="text-base font-semibold text-gray-100">Transaction Amount Limit</h3>
                    <p className="text-xs text-gray-400 mt-0.5">Transactions above this amount will be blocked</p>
                  </div>
                </div>

                {/* Current limit badge */}
                <div className="mb-4 p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between">
                  <span className="text-sm text-gray-400">Current Limit</span>
                  {transactionLimit !== null ? (
                    <span className="px-3 py-1 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30 text-sm font-semibold">
                      ₹{parseFloat(transactionLimit).toFixed(2)}
                    </span>
                  ) : (
                    <span className="px-3 py-1 rounded-full bg-green-500/10 text-green-400 border border-green-500/20 text-sm">
                      No limit set
                    </span>
                  )}
                </div>

                {/* Input */}
                <div className="flex gap-3">
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-semibold">₹</span>
                    <input
                      type="number"
                      min="10000"
                      max="5000000"
                      step="1000"
                      value={limitInput}
                      onChange={e => setLimitInput(e.target.value)}
                      placeholder="Min ₹10,000 — Max ₹50,00,000"
                      className="w-full pl-7 pr-4 py-2.5 bg-slate-800 border border-gray-600 rounded-lg text-white focus:outline-none focus:border-violet-400 transition-colors"
                    />
                  </div>
                  <button
                    onClick={handleSaveLimit}
                    disabled={limitSaving}
                    className="px-5 py-2.5 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 disabled:opacity-50 text-white rounded-lg font-medium transition-all text-sm"
                  >
                    {limitSaving ? "Saving..." : "Update Limit"}
                  </button>
                </div>



                <p className="mt-4 text-xs text-gray-500 leading-relaxed">
                  💡 Your transaction limit is <strong className="text-orange-400">compulsory</strong>. Any transaction exceeding this amount will be <strong className="text-orange-400">automatically blocked</strong>. The limit is also used by the AI to assess risk — amounts close to or above your limit at night are flagged as higher risk.
                </p>
              </div>

            </motion.div>
          )}

        </motion.div>

        {predictions.length > 0 && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-6">
            {[
              { label: "Total Transactions", value: predictions.length, color: "text-cyan-400" },
              { label: "Legitimate", value: stats.legit, color: "text-teal-400" },
              { label: "Fraudulent", value: stats.fraud, color: "text-red-400" },
            ].map((stat, i) => (
              <motion.div key={i} whileHover={{ scale: 1.05 }} className="p-6 bg-white/5 border border-white/10 rounded-xl shadow-lg text-center">
                <p className="text-gray-400 text-sm">{stat.label}</p>
                <h3 className={`text-3xl font-bold mt-2 ${stat.color}`}>{stat.value}</h3>
              </motion.div>
            ))}
          </motion.div>
        )}

        {predictions.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="mt-12 grid grid-cols-1 lg:grid-cols-2 gap-10">
            <div className="bg-white/5 border border-white/10 p-6 rounded-2xl shadow-lg">
              <h2 className="text-xl font-semibold mb-4 text-teal-400">Fraud vs Legitimate</h2>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie data={chartData} cx="50%" cy="50%" outerRadius={100} fill="#8884d8" dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(1)}%`}>
                    {chartData.map((e, i) => (<Cell key={`cell-${i}`} fill={COLORS[i]} />))}
                  </Pie>
                  <Tooltip /><Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="bg-white/5 border border-white/10 p-6 rounded-2xl shadow-lg">
              <h2 className="text-xl font-semibold mb-4 text-teal-400">Transaction Comparison</h2>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={barData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" /><XAxis dataKey="name" stroke="#9ca3af" /><YAxis stroke="#9ca3af" /><Tooltip />
                  <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                    {barData.map((e, i) => (<Cell key={`cell-${i}`} fill={e.name === "Fraudulent" ? "#ef4444" : "#14b8a6"} />))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </motion.div>
        )}

        {predictions.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 }}
            className="mt-12 bg-white/5 border border-white/10 p-6 rounded-2xl shadow-lg overflow-x-auto">
            <h2 className="text-xl font-semibold mb-4 text-teal-400">Detailed Transaction Analysis</h2>
            <table className="w-full text-sm text-left text-gray-300">
              <thead className="bg-white/10 text-gray-400 uppercase">
                <tr><th className="px-4 py-2">Sl.No.</th><th className="px-4 py-2">Time</th><th className="px-4 py-2">Amount</th><th className="px-4 py-2">Prediction</th></tr>
              </thead>
              <tbody>
                {detailedData.map((row) => (
                  <tr key={row.id} className="border-b border-white/10 hover:bg-white/10 transition">
                    <td className="px-4 py-2">{row.id}</td><td className="px-4 py-2">{row.time}</td><td className="px-4 py-2">{row.amount}</td>
                    <td className={`px-4 py-2 font-semibold ${row.prediction === "Fraudulent" ? "text-red-400" : row.prediction === "Legitimate" ? "text-teal-400" : "text-gray-400"}`}>{row.prediction}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </motion.div>
        )}
      </div>
    </div>
  );
}
