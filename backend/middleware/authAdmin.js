const jwt = require('jsonwebtoken');

// another 
 /*  const authAdmin = async (req, res, next) => {
  try {
    const { atoken } = req.headers;

    if (!atoken) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized: Token missing',
      });
    }

    const decoded = jwt.verify(atoken, process.env.JWT_SECRET);

    const isAdmin =
      decoded.email === process.env.ADMIN_EMAIL &&
      decoded.role === 'admin';

    if (!isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized: Invalid admin credentials',
      });
    }

   // req.admin = decoded;

   req.admin = {
  ...decoded,
  name: process.env.ADMIN_NAME || "Admin",
  email: decoded.email,
};

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized: Invalid token',
      error: error.message,
    });
  }
};
module.exports = authAdmin;     */



const authAdmin = (req, res, next) => {
  try {
    // Extract token from Authorization header (Bearer <token>)
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) {
      return res.status(401).json({ success: false, message: "Token missing" });
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Get allowed admin emails from .env
    const adminEmails = process.env.ADMIN_EMAILS.split(",").map(e => e.trim());

    // Validate admin credentials from token
    if (decoded.role !== "admin" || !adminEmails.includes(decoded.email)) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    // Attach admin data to request
    req.admin = {
      ...decoded,
      name: process.env.ADMIN_NAME || "Admin",
    };

    next();
  } catch (err) {
    console.error("authAdmin error:", err);
    return res.status(401).json({ success: false, message: "Invalid token" });
  }
};

module.exports = { authAdmin };
