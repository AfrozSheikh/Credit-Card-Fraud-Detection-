const mongoose = require('mongoose');
const UserSchema = new mongoose.Schema({
  name: { type: String },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  transactionLimit: { type: Number, default: 50000 }, // default ₹50,000
  createdAt: { type: Date, default: Date.now }
});
module.exports = mongoose.model('User', UserSchema);