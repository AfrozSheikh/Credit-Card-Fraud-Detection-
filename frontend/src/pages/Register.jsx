import React, { useState } from "react";
import axios from "axios";
import { motion } from "framer-motion";
import { AiOutlineEye, AiOutlineEyeInvisible } from "react-icons/ai";
import Navbar from "../components/Navbar";
import Swal from "sweetalert2";

export default function Register() {
  const [formData, setFormData] = useState({ name: "", email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const togglePassword = () => setShowPassword(!showPassword);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await axios.post("http://localhost:4000/api/auth/register", formData);

      // ✅ Success modal
      Swal.fire({
        title: "Registration Successful 🎉",
        text: "Your account has been created successfully!",
        icon: "success",
        confirmButtonText: "Continue to Login",
        confirmButtonColor: "#14b8a6", // teal-500
        background: "#0A1A2F",
        color: "#fff",
      }).then(() => {
        window.location.href = "/login";
      });
    } catch (err) {
      console.error(err);

      // ❌ Error modal
      Swal.fire({
        title: "Registration Failed!",
        text: "Please check your details and try again.",
        icon: "error",
        confirmButtonColor: "#14b8a6",
        background: "#0A1A2F",
        color: "#fff",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex items-center justify-center min-h-screen overflow-hidden bg-gradient-to-br from-[#030711] via-[#0A1A2F] to-[#04131C] text-white">
      <Navbar />

      {/* Animated background blobs */}
      <div className="absolute inset-0 overflow-hidden">
        <motion.div
          animate={{ x: [0, 50, 0], y: [0, 30, 0], opacity: [0.4, 0.7, 0.4] }}
          transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
          className="absolute w-[300px] h-[300px] bg-teal-500/30 blur-3xl rounded-full top-24 left-16"
        />
        <motion.div
          animate={{ x: [0, -40, 0], y: [0, 40, 0], opacity: [0.4, 0.8, 0.4] }}
          transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
          className="absolute w-[380px] h-[380px] bg-cyan-500/30 blur-3xl rounded-full bottom-16 right-16"
        />
      </div>

      {/* Registration card */}
      <motion.div
        initial={{ opacity: 0, y: 60 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        className="relative z-10 backdrop-blur-xl bg-white/5 border border-white/10 p-8 rounded-2xl shadow-2xl w-[90%] max-w-sm"
      >
        <motion.h1
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.7 }}
          className="text-3xl font-extrabold mb-4 text-center bg-gradient-to-r from-teal-400 to-cyan-500 bg-clip-text text-transparent"
        >
          Create Account
        </motion.h1>

        <p className="text-gray-400 text-center mb-6 text-sm">
          Register to access your secure fraud detection system
        </p>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Full Name */}
          <div>
            <label className="block text-gray-300 text-xs mb-2">Full Name</label>
            <input
              type="text"
              name="name"
              placeholder="John Doe"
              value={formData.name}
              onChange={handleChange}
              className="w-full p-2.5 rounded-lg bg-white/10 border border-white/20 text-white placeholder-gray-400 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 transition-all"
              required
            />
          </div>

          {/* Email */}
          <div>
            <label className="block text-gray-300 text-xs mb-2">Email</label>
            <input
              type="email"
              name="email"
              placeholder="e.g., john.doe@gmail.com or outlook.com"
              value={formData.email}
              onChange={handleChange}
              className="w-full p-2.5 rounded-lg bg-white/10 border border-white/20 text-white placeholder-gray-400 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400 transition-all"
              required
            />
            <p className="mt-1.5 text-[10px] text-gray-500 italic">
              Supports Gmail, Outlook, Yahoo, and other providers.
            </p>
          </div>

          {/* Password */}
          <div className="relative">
            <label className="block text-gray-300 text-xs mb-2">Password</label>
            <input
              type={showPassword ? "text" : "password"}
              name="password"
              placeholder="••••••••"
              value={formData.password}
              onChange={handleChange}
              className="w-full p-2.5 pr-10 rounded-lg bg-white/10 border border-white/20 text-white placeholder-gray-400 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400 transition-all"
              required
            />
            <div
              onClick={togglePassword}
              className="absolute right-3 top-9 cursor-pointer text-gray-400 hover:text-cyan-400 transition-colors duration-200"
            >
              {showPassword ? <AiOutlineEye size={20} /> : <AiOutlineEyeInvisible size={20} />}
            </div>
          </div>

          {/* Submit */}
          <motion.button
            whileHover={{
              scale: 1.05,
              boxShadow: "0px 0px 20px rgba(45, 212, 191, 0.6)",
            }}
            whileTap={{ scale: 0.97 }}
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-cyan-400 hover:to-teal-400 text-white font-semibold py-2.5 rounded-lg text-sm transition-all"
          >
            {loading ? "Registering..." : "Register"}
          </motion.button>
        </form>

        <p className="mt-5 text-center text-gray-400 text-xs">
          Already have an account?{" "}
          <a href="/login" className="text-teal-400 hover:underline">
            Login
          </a>
        </p>
      </motion.div>
    </div>
  );
}
