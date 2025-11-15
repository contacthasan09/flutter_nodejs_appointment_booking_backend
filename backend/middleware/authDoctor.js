const jwt = require('jsonwebtoken');
const Doctor = require('../model/Doctor'); // adjust path as needed
const rateLimit = require('express-rate-limit');
const BlacklistToken = require("../model/BlacklistToken");


const authDoctor = async (req, res, next) => {
  try {
    // Extract token from headers (support 'atoken' or 'authorization')
    const token = req.headers['atoken'] || req.headers['authorization'];
    if (!token) {
      return res.status(401).json({ success: false, message: 'Not authorized, token missing' });
    }

    // Check if token is blacklisted
        const blacklisted = await BlacklistToken.findOne({ token });
        if (blacklisted) {
          return res
            .status(401)
            .json({ success: false, message: "Token has been invalidated" });
        }

    // Support "Bearer <token>" format
    const actualToken = token.startsWith('Bearer ') ? token.slice(7) : token;

    // Verify JWT token
    const decoded = jwt.verify(actualToken, process.env.JWT_SECRET);

    // Find doctor by decoded id and exclude password from result
    const doctor = await Doctor.findById(decoded.id).select('-password');
    if (!doctor) {
      return res.status(401).json({ success: false, message: 'Not authorized, doctor not found' });
    }

    // Attach doctor info to request for use in next middlewares/controllers
    req.doctor = doctor;
    req.doctorId = doctor._id;

    next();
  } catch (error) {
    console.error('authDoctor middleware error:', error);
    return res.status(401).json({ success: false, message: 'Not authorized, token invalid' });
  }
};

// Rate limiter middleware for login route
const loginLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 5, // limit each IP to 5 requests per windowMs
  message: { success: false, message: "Too many login attempts, please try again later." },
  handler: (req, res) => {
    console.log(`Blocked IP: ${req.ip} due to too many login attempts`);
    res.status(429).json({ success: false, message: "Too many login attempts, please try again later." });
  },
});

module.exports = { authDoctor, loginLimiter };
