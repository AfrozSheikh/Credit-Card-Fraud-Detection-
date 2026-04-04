const mongoose = require("mongoose");

const riskFactorSchema = new mongoose.Schema({
  factor_name: { type: String },
  description: { type: String },
  severity: { type: String, enum: ["HIGH", "MEDIUM", "LOW"] },
  recommendation: { type: String }
}, { _id: false });

const predictionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

  // Transaction metadata
  transactionDateTime: { type: Date, required: true },
  amount: { type: Number, required: true },

  // Raw PCA features (V1–V28) + Time stored as flexible object
  features: { type: Object, required: true },

  // NVIDIA NIM prediction results
  fraudProbability: { type: Number, min: 0, max: 100, required: true },
  isFraud: { type: Boolean, required: true },
  prediction: { type: String, enum: ["Fraudulent", "Legitimate"], required: true },

  // AI explanation fields
  aiSummary: { type: String },
  detailedAnalysis: { type: String },
  riskFactors: { type: [riskFactorSchema], default: [] },
  recommendation: { type: String },

  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model("Prediction", predictionSchema);
