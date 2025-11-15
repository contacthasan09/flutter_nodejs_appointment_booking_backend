const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const validator = require('validator');
const User = require("../model/User");
const Doctor = require("../model/Doctor");
const Appointment = require("../model/Appointment");
const { generateOTP } = require('../helpers/generateOTP');
const { sendMail,sendOTPEmail,sendAppointmentConfirmation,
  sendAppointmentCancellation } = require('../config/nodemailer');
const { cloudinary } = require('../config/cloudinary');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const BlacklistToken = require("../model/BlacklistToken");




const OTP_EXPIRATION_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 60;

const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }

    if (!validator.isEmail(email)) {
      return res.status(400).json({ success: false, message: 'Invalid email format' });
    }

    if (password.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ success: false, message: 'Email already registered' });
    }

    let profileImageUrl = null;

    if (req.file) {
      // Upload to Cloudinary
      const result = await cloudinary.uploader.upload(req.file.path, {
        folder: 'doctor_appointments'
      });

      profileImageUrl = result.secure_url;

      // Remove the file from server after upload
      fs.unlinkSync(req.file.path);
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Generate OTP and hash it
    const otp = generateOTP(6);
    const otpExpires = new Date(Date.now() + OTP_EXPIRATION_MINUTES * 60 * 1000);
    const hashedOtp = await bcrypt.hash(otp, 10);

    const newUser = new User({
      name,
      email,
      password: hashedPassword,
      profileImage: profileImageUrl, // may be null
      isVerified: false,
      otp: hashedOtp,
      otpExpiresAt: otpExpires,
    });

    await newUser.save();


    // Send plain OTP via email
    //await sendOTPEmail(email, otp);
    await sendOTPEmail(email, otp);

    return res.status(201).json({
      success: true,
      message: 'Registration successful. OTP sent to your email for verification.',
      user: {
        id: newUser._id,
        name: newUser.name,
        email: newUser.email,
        profileImage: newUser.profileImage
      }
    });
  } catch (error) {
    console.error('Register error:', error);

    // Clean up uploaded file if error occurred
    if (req.file) {
      fs.unlink(req.file.path, (err) => {
        if (err) console.error('Error deleting file:', err);
      });
    }

    return res.status(500).json({
      success: false,
      message: error.message || 'Server error. Please try again.'
    });
  }
};



// Resend verification OTP - only if user NOT verified
const resendVerificationOtp  = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, message: 'Email is required' });

    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    if (user.isVerified) {
      return res.status(400).json({ success: false, message: 'User already verified' });
    }

    const now = new Date();

    // Prevent resending OTP too frequently
    if (
      user.otpExpiresAt &&
      now < new Date(user.otpExpiresAt.getTime() - OTP_EXPIRATION_MINUTES * 60000 + RESEND_COOLDOWN_SECONDS * 1000)
    ) {
      const wait = Math.ceil(
        (user.otpExpiresAt.getTime() - OTP_EXPIRATION_MINUTES * 60000 + RESEND_COOLDOWN_SECONDS * 1000 - now.getTime()) / 1000
      );
      return res.status(429).json({ success: false, message: `Please wait ${wait}s before resending OTP` });
    }

    // Generate new OTP
    const otp = generateOTP(6); // e.g. 6 digit OTP
    const hashedOtp = await bcrypt.hash(otp, 10);
    const otpExpiresAt = new Date(Date.now() + OTP_EXPIRATION_MINUTES * 60000);

    user.otp = hashedOtp;
    user.otpExpiresAt = otpExpiresAt;

    await user.save();

    await sendOTPEmail(email, otp);

    return res.json({ success: true, message: 'Verification OTP resent to email' });
  } catch (error) {
    console.error('Resend verification OTP error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Resend forgot password OTP - allow resend anytime user exists
const resendForgotPasswordOtp = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, message: 'Email is required' });

    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const now = new Date();

    const RESEND_COOLDOWN_SECONDS = 60; // 1 min cooldown

    // 2️⃣ Prevent resending too quickly
    if (doctor.otpExpiry) {
      const lastOtpSentTime = doctor.otpExpiry.getTime() - (OTP_EXPIRATION_MINUTES * 60000);
      const nextAllowedTime = lastOtpSentTime + (RESEND_COOLDOWN_SECONDS * 1000);

      if (now < nextAllowedTime) {
        const waitSeconds = Math.ceil((nextAllowedTime - now) / 1000);
        return res.status(429).json({
          success: false,
          message: `Please wait ${waitSeconds} seconds before requesting another OTP`
        });
      }
    }

    // Generate new OTP
    const otp = generateOTP(6);
    const hashedOtp = await bcrypt.hash(otp, 10);
    const otpExpiresAt = new Date(Date.now() + OTP_EXPIRATION_MINUTES * 60000);

    user.otp = hashedOtp;
    user.otpExpiresAt = otpExpiresAt;

    await user.save();

    await sendOTPEmail(email, otp);

    return res.json({ success: true, message: 'Password reset OTP sent to email' });
  } catch (error) {
    console.error('Resend forgot password OTP error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};



const verifyOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ success: false, message: 'Email and OTP are required' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (user.isVerified) {
      return res.status(400).json({ success: false, message: 'User already verified' });
    }

    if (!user.otp || !user.otpExpiresAt) {
      return res.status(400).json({ success: false, message: 'No OTP found. Please request a new one.' });
    }

    // Check expiration
    if (new Date() > new Date(user.otpExpiresAt)) {
      return res.status(400).json({ success: false, message: 'OTP expired. Please request a new one.' });
    }

    // Compare entered OTP with hashed OTP
    const isOtpValid = await bcrypt.compare(otp, user.otp);
    if (!isOtpValid) {
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }

    // Mark user as verified
    user.isVerified = true;
    user.otp = undefined;
    user.otpExpiresAt = undefined;
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'OTP verified successfully. Account is now active.'
    });

  } catch (error) {
    console.error('Verify OTP error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// normal / minimal login
  /* const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) return res.status(400).json({ success: false, message: 'All fields are required' });

    const user = await User.findOne({ email }).select('+password');
    if (!user) return res.status(404).json({ success: false, message: 'User does not exist' });

    if (!user.isVerified) return res.status(403).json({ success: false, message: 'Email not verified. Please verify your email with OTP.' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.json({ success: true, token });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};  /*

const logoutUser = async (req, res) => {
  // For JWT stateless auth, logout is handled client-side by deleting token
  res.json({ success: true, message: 'Logout successful. Please delete your token client-side.' });
};

/**
 * FORGOT PASSWORD - request OTP
 */




// Login with the temporary deactivation/reactivation logic

const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password)
      return res
        .status(400)
        .json({ success: false, message: "All fields are required" });

    // Fetch user including password
    const user = await User.findOne({ email }).select("+password");
    if (!user)
      return res
        .status(404)
        .json({ success: false, message: "User does not exist" });

    // Check email verification
    if (!user.isVerified)
      return res.status(403).json({
        success: false,
        message: "Email not verified. Please verify your email with OTP.",
      });

    // Check password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch)
      return res
        .status(401)
        .json({ success: false, message: "Invalid credentials" });

    // Handle temporarily deactivated accounts
    if (!user.isActive && user.deactivatedAt) {
      const diff = Date.now() - new Date(user.deactivatedAt).getTime();
      const daysDiff = diff / (1000 * 60 * 60 * 24);

      if (daysDiff <= 30) {
        // Auto-reactivate
        user.isActive = true;
        user.deactivatedAt = null;
        await user.save();
        console.log(
          `[ACCOUNT REACTIVATED] User ${user._id} auto-reactivated on login`
        );
      } else {
        // Permanently delete after 30 days
        await User.findByIdAndDelete(user._id);
        return res.status(410).json({
          success: false,
          message:
            "Account permanently deleted due to inactivity. You can register again.",
        });
      }
    }

    // --- Auto-reactivate if account is deactivated ---
    if (!user.isActive) {
      const updatedUser = await User.findByIdAndUpdate(
        user._id,
        { isActive: true, deactivatedAt: null },
        { new: true }
      );

      console.log(
        `[ACCOUNT AUTO-REACTIVATED] User ${updatedUser._id} reactivated on login`
      );
    }

    // Issue JWT
    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
      expiresIn: "7d",
    });

    
    // Prepare user data to return (exclude password)
    const userData = {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      profileImage: user.profileImage,
      isActive: user.isActive,
      deactivatedAt: user.deactivatedAt,
      phone: user.phone,
      dob: user.dob,
      gender: user.gender,
      address: user.address,
      isVerified: user.isVerified,
    };

    res.json({
      success: true,
      token,
      user: userData,
      message: "Login successful",
    });

   
  } catch (error) {
    console.error("Login error:", error);
    res
      .status(500)
      .json({ success: false, message: "Server error", error: error.message });
  }
};


// User Logout
const logoutUser = async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];

    if (!token) {
      return res
        .status(400)
        .json({ success: false, message: "Token not provided" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Store token in blacklist until it expires
    const expiry = new Date(decoded.exp * 1000); // JWT exp is in seconds
    const blacklistedToken = new BlacklistToken({
      token,
      expiresAt: expiry,
    });
    await blacklistedToken.save();

    res.json({ success: true, message: "Logout successful" });
  } catch (error) {
    console.error("Logout error:", error);
    res
      .status(500)
      .json({ success: false, message: "Server error", error: error.message });
  }
};




const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Generate new OTP
    const otp = generateOTP(6);
    const hashedOtp = await bcrypt.hash(otp, 10);
    const otpExpiresAt = new Date(Date.now() + OTP_EXPIRATION_MINUTES * 60000);

    // ⏳ Check if OTP already sent & still valid
    if (
      user.otpExpiry &&
      user.otpExpiry > new Date()
    ) {
      const remainingTime = Math.ceil(
        (user.otpExpiry - Date.now()) / 60000
      );
      return res.status(429).json({
        success: false,
        message: `An OTP was already sent. Please wait ${remainingTime} minute(s) before requesting another.`,
      });
    }

    user.otp = hashedOtp;
    user.otpExpiresAt = otpExpiresAt;
    await user.save();

    await sendOTPEmail(email, otp);

    return res.json({
      success: true,
      message: 'Password reset OTP sent to your email'
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * RESET PASSWORD - after OTP verification
 */
const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({ success: false, message: 'Email, OTP, and new password are required' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const isSamePassword = await bcrypt.compare(newPassword, user.password);
if (isSamePassword) {
  return res.status(400).json({ success: false, message: "New password must be different from the old one" });
}


    if (!user.otp || !user.otpExpiresAt) {
      return res.status(400).json({ success: false, message: 'No OTP found. Please request a new one.' });
    }

    if (new Date() > new Date(user.otpExpiresAt)) {
      return res.status(400).json({ success: false, message: 'OTP expired. Please request a new one.' });
    }

    const isOtpValid = await bcrypt.compare(otp, user.otp);
    if (!isOtpValid) {
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }

    // Update password
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);

    // Clear OTP
    user.otp = undefined;
    user.otpExpiresAt = undefined;

    await user.save();

    return res.json({ success: true, message: 'Password has been reset successfully' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};


// Change password using current password
const changePassword = async (req, res) => {
  try {
    const userId = req.user._id; // From authenticateUser middleware
    const { currentPassword, newPassword } = req.body;

    // Validate input
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: "Current and new passwords are required" });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: "New password must be at least 6 characters" });
    }

    // Fetch user with password
    const user = await User.findById(userId).select('+password');
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    //  Block deactivated users
    if (!user.isActive) {
      return res.status(400).json({
        success: false,
        message: "Account is deactivated. Please contact support to reactivate.",
      });
    }
    

    // Verify current password
    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Current password is incorrect" });
    }

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);

    // Save user
    await user.save();

    res.json({ success: true, message: "Password updated successfully" });

  } catch (error) {
    console.error("Change Password Error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};


// Deactivate user account
const deactivateAccount = async (req, res) => {
  try {
    const userId = req.user._id;
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({ success: false, message: "Password is required" });
    }

    const user = await User.findById(userId).select("+password");
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }


  // Verify password
    const isMatch = user.password && password
  ? await bcrypt.compare(password, user.password)
  : false;

if (!isMatch) {
  return res.status(401).json({ success: false, message: "Incorrect password" });
}

    
    

    if (!user.isActive) {
      return res.status(400).json({ success: false, message: "Account is already deactivated" });
    }

    // Deactivate account
    user.isActive = false;
    user.deactivatedAt = new Date();
    await user.save();

    // Optional email notification
    // await sendEmail(user.email, "Account Deactivated", "Your account has been deactivated successfully.");

    // Schedule permanent deletion after 30 days
    setTimeout(async () => {
      try {
        const u = await User.findById(userId);
        if (u && !u.isActive && u.deactivatedAt) {
          const diff = Date.now() - new Date(u.deactivatedAt).getTime();
          const daysDiff = diff / (1000 * 60 * 60 * 24);
          if (daysDiff >= 30) {
            await User.findByIdAndDelete(userId);
            console.log(`[ACCOUNT DELETE] User ${userId} permanently deleted after 30 days.`);
            // Optional: cleanup related data like appointments
          }
        }
      } catch (err) {
        console.error(`[ACCOUNT DELETE ERROR] User ${userId}`, err);
      }
    }, 30 * 24 * 60 * 60 * 1000); // 30 days in milliseconds


    console.log(`[ACCOUNT DEACTIVATE] User ${user._id} deactivated at ${user.deactivatedAt}`);

    res.json({ success: true, message: "Account deactivated successfully" });
  } catch (error) {
    console.error("Deactivate Account Error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// Reactivate user account- not Need
/*  const reactivateAccount = async (req, res) => {
  try {
    const userId = req.user._id;
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({ success: false, message: "Password is required" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    // Verify password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Incorrect password" });
    }

    if (user.isActive) {
      return res.status(400).json({ success: false, message: "Account is already active" });
    }

    // Reactivate account
    user.isActive = true;
    user.reactivatedAt = new Date();
    await user.save();

    // Optional email notification
    // await sendEmail(user.email, "Account Reactivated", "Your account has been reactivated successfully.");

    console.log(`[ACCOUNT REACTIVATE] User ${user._id} reactivated at ${user.reactivatedAt}`);

    res.json({ success: true, message: "Account reactivated successfully" });
  } catch (error) {
    console.error("Reactivate Account Error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};     */




// another functionality for account deactivate and reactivate
  /*     // Deactivate user account
const deactivateAccount = async (req, res) => {
  try {
    const userId = req.user._id;

    // Atomic update to avoid race conditions
    const user = await User.findOneAndUpdate(
      { _id: userId, isActive: true },
      { $set: { isActive: false, deactivatedAt: new Date() } },
      { new: true }
    );

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Account is already deactivated or user not found",
      });
    }

    // Optional: send email notification
    // await sendEmail(user.email, "Account Deactivated", "Your account has been deactivated successfully.");

    // Audit logging (optional)
    console.log(`[ACCOUNT DEACTIVATE] User ${user._id} deactivated at ${user.deactivatedAt}`);

    res.json({ success: true, message: "Account deactivated successfully" });
  } catch (error) {
    console.error("Deactivate Account Error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// Reactivate user account
const reactivateAccount = async (req, res) => {
  try {
    const userId = req.user._id;

    // Atomic update to avoid race conditions
    const user = await User.findOneAndUpdate(
      { _id: userId, isActive: false },
      { $set: { isActive: true, reactivatedAt: new Date() } },
      { new: true }
    );

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Account is already active or user not found",
      });
    }

    // Optional: send email notification
    // await sendEmail(user.email, "Account Reactivated", "Your account has been reactivated successfully.");

    // Audit logging (optional)
    console.log(`[ACCOUNT REACTIVATE] User ${user._id} reactivated at ${user.reactivatedAt}`);

    res.json({ success: true, message: "Account reactivated successfully" });
  } catch (error) {
    console.error("Reactivate Account Error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};    */



// Middleware to authenticate JWT token
/*   const authenticateUser = (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1]; // Expecting "Bearer <token>"

    if (!token) return res.status(401).json({ success: false, message: 'No token provided, authorization denied' });

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.id;
    next();

  } catch (error) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
};   */


// Permanently delete account 

const permanentlyDeleteAccount = async (req, res) => {
  try {
    const userId = req.user._id; // Authenticated user
    const { password } = req.body;

    if (!password) {
      return res
        .status(400)
        .json({ success: false, message: "Password is required" });
    }

    // Fetch user including password
    const user = await User.findById(userId).select("+password");
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Verify password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res
        .status(401)
        .json({ success: false, message: "Incorrect password" });
    }

    // Optional: Clean up related data
    await Appointment.deleteMany({ userId });
    // await Chat.deleteMany({ userId });
    // await Orders.deleteMany({ userId });

    // Delete the user permanently
    await User.findByIdAndDelete(userId);

    console.log(`[ACCOUNT PERMANENTLY DELETED] User ${userId}`);

    res.json({
      success: true,
      message:
        "Your account has been permanently deleted. This action is irreversible. All related data (appointments, etc.) has been removed, and your email is now free for new registration.",
    });
  } catch (error) {
    console.error("Permanent delete error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// get user profile

const getProfile = async (req,res) => {
  try {
    const userId = req.user._id;  // or req.user.id

    if (!userId) {
      return res.status(400).json ({
        status:false,
        message: ' Use Id is required'
      })
    }

    const userData  = await User.findById(userId).select("-password");

    if (!userData) {
      return res.status(404).json ({
        status : false ,
        message: " User not found"
      })
    }

    res.json ({
      success: true,
      userData
    })

  } catch (error) {
    res.status(500).json({ success: false, message: "Server error" });

  }

}


const updateUserProfile = async (req, res) => {
  try {
    const { name, phone, address, bio, dob, gender } = req.body;
    const imageFile = req.file;
    const userId = req.user._id;

    // If no fields or image to update, return error
    if (!name && !gender && !phone && !dob && !bio && !address && !imageFile) {
      return res.status(400).json({ success: false, message: "At least one field must be provided to update" });
    }

    const updateData = {};

    if (name) updateData.name = name;
    if (gender) updateData.gender = gender;
    if (phone) updateData.phone = phone;
    if (dob) updateData.dob = dob;
    if (bio) updateData.bio = bio;

    if (address) {
      try {
        updateData.address = JSON.parse(address);
      } catch {
        return res.status(400).json({ success: false, message: "Invalid address format" });
      }
    }

    if (imageFile) {
      const uploadResult = await cloudinary.uploader.upload(imageFile.path, {
        resource_type: "image",
      });
      updateData.profileImage = uploadResult.secure_url; // make sure matches your schema field
    }

    const updatedUser = await User.findByIdAndUpdate(userId, updateData, { new: true });

    if (!updatedUser) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    res.json({ success: true, message: "Profile updated successfully", updatedUser });
  } catch (error) {
    console.error("Update Profile Error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

/*   const bookAppointment = async (req, res) => {
  try {
    const { doctorId, slotDate, slotTime } = req.body;
    const userId = req.user._id; // from authenticateUser middleware

    if (!doctorId || !slotDate || !slotTime) {
      return res.status(400).json({ status: false, message: "Missing required fields" });
    }

    // Validate slotDate and slotTime format (basic check)
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/; // YYYY-MM-DD
    const timeRegex = /^([0-1]\d|2[0-3]):([0-5]\d)$/; // HH:mm 24h format
    if (!dateRegex.test(slotDate) || !timeRegex.test(slotTime)) {
      return res.status(400).json({ success: false, message: "Invalid slot date or time format" });
    }

    const doctorData = await Doctor.findById(doctorId).lean();

    if (!doctorData) {
      return res.status(404).json({ status: false, message: "Doctor not found" });
    }

    if (!doctorData.available) {
      return res.status(400).json({ status: false, message: "Doctor is not available" });
    }

    let slots_booked = { ...doctorData.slots_booked };

    if (slots_booked[slotDate]?.includes(slotTime)) {
      return res.status(400).json({ success: false, message: "Slot already booked" });
    }

    if (!slots_booked[slotDate]) {
      slots_booked[slotDate] = [];
    }
    slots_booked[slotDate].push(slotTime);

    // user data
    const userData = await User.findById(userId).select("-password").lean();
    if (!userData) {
      return res.status(404).json({ status: false, message: "User not found" });
    }

    const { slots_booked: _, password, ...docInfo } = doctorData;

    const appointmentData = {
      userId,
      doctorId,
      userData,
      doctorData: docInfo,
      amount: doctorData.fees,
      slotTime,
      slotDate,
      date: new Date(),
    };

    const newAppointment = new Appointment(appointmentData);
    await newAppointment.save();

    // update doctor slots
    await Doctor.findByIdAndUpdate(doctorId, { slots_booked });

    // Send confirmation email to user
await sendAppointmentConfirmation(
  userData.email,
  userData,    // userData = patient info
  docInfo,     // docInfo = doctor info
  slotDate,
  slotTime,
  false // isDoctor = false for user
);

// Send confirmation email to doctor
await sendAppointmentConfirmation(
  doctorData.email,
  userData,    // userData = patient info (important for doctor email)
  docInfo,     // docInfo = doctor info
  slotDate,
  slotTime,
  true // isDoctor = true for doctor
);

    res.json({ success: true, message: "Appointment booked and confirmation emails sent" });

  } catch (error) {
    console.error("Book Appointment Error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};    */


// book appointment -advanced level



/* BOOK APPOINTMENT
const bookAppointment = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const userId = req.user._id; // From authenticateUser middleware
    const { doctorId, slotDate, slotTime, reason } = req.body;

    // 1️⃣ Validate required fields
    if (!doctorId || !slotDate || !slotTime) {
      return res.status(400).json({ success: false, message: "Doctor, date, and time are required" });
    }

    // 2️⃣ Validate slotDate format YYYY-MM-DD
    if (!/^\d{4}-\d{2}-\d{2}$/.test(slotDate)) {
      return res.status(400).json({ success: false, message: "Invalid date format. Use YYYY-MM-DD" });
    }

    // 3️⃣ Validate slotTime format HH:mm
    if (!/^\d{2}:\d{2}$/.test(slotTime)) {
      return res.status(400).json({ success: false, message: "Invalid time format. Use HH:mm" });
    }

    // 4️⃣ Prevent booking in past
    const now = new Date();
    const slotDateTime = new Date(`${slotDate}T${slotTime}:00`);
    if (slotDateTime <= now) {
      return res.status(400).json({ success: false, message: "Cannot book a past slot" });
    }

    // 5️⃣ Fetch doctor & user
    const doctor = await Doctor.findById(doctorId).session(session);
    if (!doctor) {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }

    // Check if slot already booked for the doctor
     // Check if slot already booked for the doctor
    const alreadyBooked = await Appointment.findOne({
      doctorId,
      slotDate,
      slotTime,
      cancelled: false
    });

    if (alreadyBooked) {
      return res.status(400).json({ success: false, message: 'This slot is already booked' });
    }


    const amount = doctor.fees; 

    const user = await User.findById(userId).session(session);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    // 6️⃣ Atomic slot booking with $push and upsert
    const updateResult = await Doctor.updateOne(
      { _id: doctorId, [`slots_booked.${slotDate}`]: { $ne: slotTime } }, // Ensure slot not already booked
      { $push: { [`slots_booked.${slotDate}`]: slotTime } },
      { upsert: true, session }
    );

    if (updateResult.modifiedCount === 0) {
      return res.status(400).json({ success: false, message: "Slot already booked" });
    }

    // 7️⃣ Create appointment
    const appointment = await Appointment.create([{
      userId,
      doctorId,
      slotDate,
      slotTime,
      amount,
      reason: reason || "",
    }], { session });

    // 8️⃣ Commit transaction
    await session.commitTransaction();
    session.endSession();

    // 9️⃣ Send confirmation emails (Nodemailer preserved)
    await sendAppointmentConfirmation(user.email, user, doctor, slotDate, slotTime, false);
    await sendAppointmentConfirmation(doctor.email, user, doctor, slotDate, slotTime, true);

    res.json({ success: true, message: "Appointment booked successfully", appointment: appointment[0] });

  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error("Book Appointment Error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};
         */


/**
 * @desc    Book appointment (without payment)
 * @route   POST /api/appointments
 * @access  Private
 */
const bookAppointment = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const userId = req.user._id;
    const { doctorId, slotDate, slotTime, reason } = req.body;

    // Validate input
    if (!doctorId || !slotDate || !slotTime) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ 
        success: false, 
        message: "Doctor, date, and time are required" 
      });
    }

    // Validate formats
    if (!/^\d{4}-\d{2}-\d{2}$/.test(slotDate)) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ 
        success: false, 
        message: "Invalid date format. Use YYYY-MM-DD" 
      });
    }

    if (!/^\d{2}:\d{2}$/.test(slotTime)) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ 
        success: false, 
        message: "Invalid time format. Use HH:mm" 
      });
    }

    // Check slot availability
    const slotDateTime = new Date(`${slotDate}T${slotTime}:00`);
    if (slotDateTime <= new Date()) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ 
        success: false, 
        message: "Cannot book a past slot" 
      });
    }

    const [doctor, user] = await Promise.all([
      Doctor.findById(doctorId).session(session),
      User.findById(userId).session(session)
    ]);

    if (!doctor || !doctor.isActive) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({ 
        success: false, 
        message: "Doctor not found or inactive" 
      });
    }

    if (!user || !user.isActive) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({ 
        success: false, 
        message: "User not found or inactive" 
      });
    }

    // Check if slot available
    const alreadyBooked = await Appointment.findOne({
      doctorId,
      slotDate,
      slotTime,
      cancelled: false
    }).session(session);

    if (alreadyBooked) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ 
        success: false, 
        message: 'This slot is already booked' 
      });
    }

    // Create appointment (paymentStatus will be 'pending' by default)
    const appointment = await Appointment.create([{
      userId,
      doctorId,
      slotDate,
      slotTime,
      amount: doctor.fees,
      reason: reason || "",
    }], { session });

    // Update doctor's slots
    await Doctor.findByIdAndUpdate(
      doctorId,
      { $addToSet: { [`slots_booked.${slotDate}`]: slotTime } },
      { session }
    );

    await session.commitTransaction();
    session.endSession();


    //  Send confirmation emails (Nodemailer preserved)
    await sendAppointmentConfirmation(user.email, user, doctor, slotDate, slotTime, false);
    await sendAppointmentConfirmation(doctor.email, user, doctor, slotDate, slotTime, true);

    // Return appointment details (frontend will handle payment)
    res.json({ 
      success: true, 
      message: "Appointment slot reserved", 
      data: {
        appointment: appointment[0],
        requiresPayment: true
      }
    });

  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error("Book Appointment Error:", error);
    res.status(500).json({ 
      success: false, 
      message: "Server error" 
    });
  }
};



// list of appointment by user

const listAppointment = async (req, res) => {
  try {
    
    const userId = req.user._id;
    if (!userId) {
      return res.status(400).json({ success: false, message: "Missing userId" });
    }

    const appointments = await Appointment.find({ userId })
      .sort({ date: -1 })
      .populate("doctorId", "name speciality image fees")
      .lean();

    
    const totalAppointments= appointments.length ;
    if (!totalAppointments) {
      return res.status(200).json({ success: false, appointments: [], message: "No appointments found" });
    }

    res.json({ success: true,totalAppointments, appointments });
  } catch (error) {
    
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// cancel appointment by user and also send cancellation email

const cancelAppointment = async (req, res) => {
  try {
    const userId = req.user._id; // from authenticateUser middleware
    const appointmentId = req.params.id || req.body.appointmentId;
    if (!appointmentId) {
      return res.status(400).json({ success: false, message: "Appointment ID is required" });
    }
    const cancelReason = req.body.cancelReason || "No reason provided";

    // Find appointment
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }

    if (appointment.userId.toString() !== userId.toString()) {
      return res.status(403).json({ success: false, message: "Unauthorized to cancel this appointment" });
    }

    if (appointment.cancelled) {
      return res.status(400).json({ success: false, message: "Appointment is already cancelled" });
    }

    if (appointment.isCompleted) {
      return res.status(400).json({ success: false, message: "Appointment is already marked completed" });
    }

    // Mark appointment as cancelled
    appointment.cancelled = true;
    appointment.cancelReason = cancelReason;
    await appointment.save();

    // Release doctor slot
    await Doctor.findByIdAndUpdate(
      appointment.doctorId,
      { $pull: { [`slots_booked.${appointment.slotDate}`]: appointment.slotTime } },
      { new: true }
    );

    // Delete date key if no slots left
    const doctor = await Doctor.findById(appointment.doctorId);
    if (doctor.slots_booked[appointment.slotDate]?.length === 0) {
      delete doctor.slots_booked[appointment.slotDate];
      await doctor.save();
    }

    // Fetch user (patient) data
    const userData = await User.findById(appointment.userId).select("-password");
    if (!userData) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    // Send cancellation email to user
    await sendAppointmentCancellation(
      userData.email,
      userData,
      doctor,
      appointment.slotDate,
      appointment.slotTime,
      cancelReason,
      false
    );

    // Send cancellation email to doctor
    await sendAppointmentCancellation(
      doctor.email,
      userData, // patient info as userData here
      doctor,
      appointment.slotDate,
      appointment.slotTime,
      cancelReason,
      true
    );

    return res.json({ success: true, message: "Appointment cancelled, slot released, and emails sent" });
  } catch (error) {
    console.error("cancelAppointmentUser error:", error);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};




module.exports = {
  registerUser,
  resendVerificationOtp ,
  resendForgotPasswordOtp,
  verifyOtp,
  loginUser,
  logoutUser,
  forgotPassword, 
  resetPassword,
  changePassword ,
  deactivateAccount,
  permanentlyDeleteAccount,
//  reactivateAccount ,
  // authenticateUser,
  getProfile,
 updateUserProfile ,
 bookAppointment,
 listAppointment,
 cancelAppointment

};
