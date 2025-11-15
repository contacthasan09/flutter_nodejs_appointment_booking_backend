const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const User = require("../model/User");
const BlacklistToken = require("../model/BlacklistToken");



// Rate limiter for auth routes
exports.loginLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,                  // here 5 means 5 minutes, if 10 then means 10 minutes
  max: 5,
  message: "Too many login attempts, please try again later.",
  handler: (req, res) => {
    console.log(`Blocked IP: ${req.ip}`);
    res.status(429).json({ success: false, message: "Too many login attempts, please try again later." });
  }
});


// JWT Authentication Middleware
exports.authenticateUser = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ success: false, message: "Unauthorized" });

    // Check if token is blacklisted
    const blacklisted = await BlacklistToken.findOne({ token });
    if (blacklisted) {
      return res
        .status(401)
        .json({ success: false, message: "Token has been invalidated" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("-password");

    if (!user) return res.status(401).json({ success: false, message: "User not found" });
    if (!user.isVerified) return res.status(403).json({ success: false, message: "Verify your email first" });

    req.user = user;
    next();
  } catch (err) {
    res.status(401).json({ success: false, message: "Invalid token" });
  }
};

// module.exports = {loginLimiter,authenticateUser}