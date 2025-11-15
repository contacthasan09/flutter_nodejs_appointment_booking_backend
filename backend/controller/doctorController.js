const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const Doctor = require('../model/Doctor'); // Assuming this is your path
const Appointment = require("../model/Appointment")
const crypto = require('crypto');
const { generateOTP } = require('../helpers/generateOTP');
const validator = require('validator');
const mongoose = require("mongoose");
const BlacklistToken = require("../model/BlacklistToken");
const { cloudinary } = require('../config/cloudinary');
const { sendMail,sendOTPEmail, sendAdminNotificationEmail,sendAppointmentCompletedEmailToUser,
  sendAppointmentCompletedEmailToDoctor, sendAppointmentCompletedEmailToAdmin,
  sendAppointmentCancelledEmailToUser,sendAppointmentCancelledEmailToDoctor,
  sendAppointmentCancelledEmailToAdmin,  } = require('../config/nodemailer'); // adjust path accordingly

const OTP_EXPIRATION_MINUTES = 10;   // example expiry time for OTP
const RESEND_COOLDOWN_SECONDS = 60;  // cooldown period before resending OTP


const registerDoctor = async (req, res) => {
  try {
    const { name, email, password, speciality, degree, experience, about, fees, address } = req.body;

     const imageFile = req.file;

    // Validate fields here...
    if (
      !name ||
      !email ||
      !password ||
      !speciality ||
      !degree ||
      !experience ||
      !about ||
      !fees ||
      !address
    ) {
      return res.status(400).json({
        success: false,
        message: 'All fields except image are required',
      });
    }

     // Validate email format
        if (!validator.isEmail(email)) {
          return res.status(400).json({
            success: false,
            message: 'Enter a valid email',
          });
        }
    
        // Validate password length
        if (password.length < 8) {
          return res.status(400).json({
            success: false,
            message: 'Password must be at least 8 characters long',
          });
        }

        let imageUrl = null;
            if (imageFile) {
              // Upload image if provided
              const result = await cloudinary.uploader.upload(imageFile.path, {
                resource_type: 'image',
                folder: 'doctors',
              });
              imageUrl = result.secure_url;
            }



    // Check if doctor exists
    const existingDoctor = await Doctor.findOne({ email });
    if (existingDoctor) {
      return res.status(400).json({ success: false, message: 'Email already registered' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Generate OTP (6 digit or token)
    const otp = crypto.randomInt(100000, 999999).toString();
    const hashedOtp = await bcrypt.hash(otp, 10);


    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes expiry

    const doctorData = {
      name,
      email,
      password: hashedPassword,
      speciality,
      degree,
      experience,
      about,
      fees,
      address: JSON.parse(address),
      date: Date.now(),
      isPendingApproval: true,
      isEmailVerified: false,
      emailVerificationOTP: hashedOtp,
      otpExpiry,
      imageUrl,
    };

    const newDoctor = new Doctor(doctorData);
    await newDoctor.save();

    // Send OTP email to doctor
    await sendOTPEmail(email, otp);

    // Send admin notification email
    await sendAdminNotificationEmail(newDoctor);

    res.status(201).json({
      success: true,
      message: 'Registration successful. Please verify your email and wait for admin approval.',
    });

  } catch (error) {
    console.error('Error registering doctor:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error during registration',
      error: error.message,
    });
  }
};


// resend email for doctor


const resendOtpDoctor = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, message: 'Email is required' });

    const doctor = await Doctor.findOne({ email });
    if (!doctor) return res.status(404).json({ success: false, message: 'Doctor not found' });
    if (doctor.isEmailVerified) return res.status(400).json({ success: false, message: 'Doctor already verified' });

    const now = new Date();

    // Prevent resending too soon
    if (
      doctor.otpExpiry &&
      now < new Date(doctor.otpExpiry.getTime() - OTP_EXPIRATION_MINUTES * 60000 + RESEND_COOLDOWN_SECONDS * 1000)
    ) {
      const wait = Math.ceil(
        (doctor.otpExpiry.getTime() - OTP_EXPIRATION_MINUTES * 60000 + RESEND_COOLDOWN_SECONDS * 1000 - now.getTime()) / 1000
      );
      return res.status(429).json({ success: false, message: `Please wait ${wait}s before resending OTP` });
    }

    // Generate new OTP and hash it
    const otp = generateOTP();
    const hashedOtp = await bcrypt.hash(otp, 10);
    const otpExpiry = new Date(Date.now() + OTP_EXPIRATION_MINUTES * 60000);

    // Save OTP info in doctor record
    doctor.emailVerificationOTP = hashedOtp;
    doctor.otpExpiry = otpExpiry;
    await doctor.save();

    // Send OTP email
    await sendOTPEmail(email, otp);

    return res.json({ success: true, message: 'OTP resent to email' });
  } catch (error) {
    console.error('Resend OTP error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};


// email verification 

const verifyEmailOTP = async (req, res) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) {
      return res.status(400).json({ success: false, message: 'Email and OTP are required' });
    }

    const doctor = await Doctor.findOne({ email });
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }
    if (doctor.isEmailVerified) {
      return res.status(400).json({ success: false, message: 'Email already verified' });
    }

    // Check OTP expiry
    if (!doctor.otpExpiry || doctor.otpExpiry < new Date()) {
      return res.status(400).json({ success: false, message: 'OTP expired. Please resend OTP.' });
    }

    // Compare entered OTP with hashed OTP in DB
    const isMatch = await bcrypt.compare(otp, doctor.emailVerificationOTP);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }

    // Mark email as verified and clear OTP fields
    doctor.isEmailVerified = true;
    doctor.emailVerificationOTP = undefined;
    doctor.otpExpiry = undefined;
    await doctor.save();

    return res.json({ success: true, message: 'Email verified successfully and wait for admin approval' });
  } catch (error) {
    console.error('Verify OTP error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};


// Change doctor password
const changeDoctorPassword = async (req, res) => {
  try {
    const doctorId = req.doctorId; // From authenticateDoctor middleware
    const { currentPassword, newPassword } = req.body;

    // 1️⃣ Validate inputs
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: "Current and new passwords are required" });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: "New password must be at least 6 characters" });
    }

    // 2️⃣ Fetch doctor
    const doctor = await Doctor.findById(doctorId).select("+password");
    if (!doctor) {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }

    // 3️⃣ Check current password
    const isMatch = await bcrypt.compare(currentPassword, doctor.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Current password is incorrect" });
    }

    // 4️⃣ Hash new password
    const salt = await bcrypt.genSalt(10);
    doctor.password = await bcrypt.hash(newPassword, salt);

    // 5️⃣ Save doctor
    await doctor.save();

    res.json({ success: true, message: "Password updated successfully" });

  } catch (error) {
    console.error("Change Doctor Password Error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};


// Forgot Passoword

const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    // 1️⃣ Validate input
    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required",
      });
    }

    // 2️⃣ Find doctor
    const doctor = await Doctor.findOne({ email });
    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found",
      });
    }

    // 3️⃣ Generate OTP & hash it
    const otp = generateOTP(6);
    const hashedOtp = await bcrypt.hash(otp, 10);
    const otpExpiry = new Date(Date.now() + OTP_EXPIRATION_MINUTES * 60000);

    // ⏳ Check if OTP already sent & still valid
    if (
      doctor.otpExpiry &&
      doctor.otpExpiry > new Date()
    ) {
      const remainingTime = Math.ceil(
        (doctor.otpExpiry - Date.now()) / 60000
      );
      return res.status(429).json({
        success: false,
        message: `An OTP was already sent. Please wait ${remainingTime} minute(s) before requesting another.`,
      });
    }

    // 4️⃣ Store OTP in DB (overwrite if exists)
    doctor.emailVerificationOTP = hashedOtp;
    doctor.otpExpiry = otpExpiry;
    await doctor.save();

    // 5️⃣ Send OTP email
    await sendOTPEmail(doctor.email, otp);

    // 6️⃣ Response
    return res.json({
      success: true,
      message: `Password reset OTP sent to ${doctor.email}. It will expire in ${OTP_EXPIRATION_MINUTES} minutes.`,
    });

  } catch (error) {
    console.error("Forgot password error:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};


// resent password

const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    // 1️⃣ Validate required fields
    if (!email || !otp || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Email, OTP, and new password are required",
      });
    }

    // 2️⃣ Strong password check
    if (newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters long",
      });
    }

    // 3️⃣ Find doctor
    const doctor = await Doctor.findOne({ email }).select("+password");
    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found",
      });
    }

    const isSamePassword = await bcrypt.compare(newPassword, doctor.password);
if (isSamePassword) {
  return res.status(400).json({ success: false, message: "New password must be different from the old one" });
}


    // 4️⃣ Check if OTP exists and is not expired
    if (!doctor.emailVerificationOTP || !doctor.otpExpiry) {
      return res.status(400).json({
        success: false,
        message: "No OTP found. Please request a new one.",
      });
    }

    if (new Date() > doctor.otpExpiry) {
      return res.status(400).json({
        success: false,
        message: "OTP expired. Please request a new one.",
      });
    }

    // 5️⃣ Compare OTP
    const isOtpValid = await bcrypt.compare(otp, doctor.emailVerificationOTP);
    if (!isOtpValid) {
      return res.status(400).json({
        success: false,
        message: "Invalid OTP",
      });
    }

    // 6️⃣ Hash new password
    const salt = await bcrypt.genSalt(10);
    doctor.password = await bcrypt.hash(newPassword, salt);

    // 7️⃣ Clear OTP data so it can't be reused
    doctor.emailVerificationOTP = undefined;
    doctor.otpExpiry = undefined;

    await doctor.save();

    // 8️⃣ Send success response
    return res.json({
      success: true,
      message: "Password has been reset successfully",
    });

  } catch (error) {
    console.error("Reset password error:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};


// controllers/doctorAuthController.js
const resendForgotPasswordOtp = async (req, res) => {
  try {
    const { email } = req.body;

    // 1️⃣ Validate email
    if (!email) {
      return res.status(400).json({ success: false, message: "Email is required" });
    }

    const doctor = await Doctor.findOne({ email });
    if (!doctor) {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }

    const now = Date.now();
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

    // 3️⃣ Generate new OTP & expiry
    const otp = generateOTP(6);
    const hashedOtp = await bcrypt.hash(otp, 10);
    const otpExpiry = new Date(now + OTP_EXPIRATION_MINUTES * 60000);

    doctor.emailVerificationOTP = hashedOtp;
    doctor.otpExpiry = otpExpiry;
    await doctor.save();

    // 4️⃣ Send OTP via email
    await sendOTPEmail(doctor.email, otp);

    return res.json({
      success: true,
      message: `Password reset OTP resent to ${doctor.email}. It will expire in ${OTP_EXPIRATION_MINUTES} minutes.`
    });

  } catch (error) {
    console.error("Resend forgot password OTP error:", error);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};






const loginDoctor = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    const doctor = await Doctor.findOne({ email }).select('+password');;
//   const doctor = await Doctor.findOne({ email: "hmorshed17@gmail.com" }).lean();


    if (!doctor) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    if (!doctor.isEmailVerified) {
    return res.status(403).json({ success: false, message: 'Email not verified' });
   }

    // Check admin approval status
    if (doctor.isPendingApproval) {
      return res.status(403).json({
        success: false,
        message: 'Your account is not approved yet. Please wait for admin approval.'
      });
    }



    if (!doctor.password) {
      return res.status(500).json({ success: false, message: "Doctor password missing in DB" });
    }

    const isMatch = await bcrypt.compare(password, doctor.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // Generate JWT token with doctor id and role
    const token = jwt.sign(
      { id: doctor._id, role: 'doctor' },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    // Remove password from response
    const { password: _, ...doctorData } = doctor.toObject();

    return res.json({
      success: true,
      token,
      doctor: doctorData,
    });

  } catch (error) {
    console.error('Doctor login error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * Logout doctor by blacklisting the current JWT token
 */
const logoutDoctor = async (req, res) => {
  try {
    // 1️⃣ Extract token from headers
    const tokenHeader = req.headers['atoken'] || req.headers['authorization'];
    if (!tokenHeader) {
      return res.status(400).json({
        success: false,
        message: 'Token not provided',
      });
    }

    // Support "Bearer <token>" format
    const token = tokenHeader.startsWith('Bearer ')
      ? tokenHeader.slice(7)
      : tokenHeader;

    // 2️⃣ Verify token
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired token',
      });
    }

    // 3️⃣ Store token in blacklist until it expires
    const expiry = new Date(decoded.exp * 1000); // JWT exp is in seconds
    const blacklistedToken = new BlacklistToken({
      token,
      expiresAt: expiry,
    });
    await blacklistedToken.save();

    // 4️⃣ Send success response
    return res.json({
      success: true,
      message: 'Logout successful. Token invalidated.',
    });
  } catch (error) {
    console.error('LogoutDoctor error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error',
    });
  }
};



// all appointment list for doctor panel 
// All appointment list for doctor panel - with advanced filtering & sorting

const doctorAppointmentList = async (req, res) => {
  try {
    const doctorId = req.doctorId;
    if (!doctorId) {
      return res.status(400).json({ success: false, message: 'Doctor ID missing' });
    }

    // Pagination
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(parseInt(req.query.limit) || 10, 50);
    const skip = (page - 1) * limit;

    // Filtering
    const { startDate, endDate, status, search } = req.query;
    const query = { doctorId };

    // Date range filter
    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate).getTime();
      if (endDate) query.date.$lte = new Date(endDate).getTime();
    }

    // Status filter
    if (status) {
      switch (status.toLowerCase()) {
        case 'paid':
          query.payment = true;
          break;
        case 'unpaid':
          query.payment = false;
          break;
        case 'completed':
          query.isCompleted = true;
          break;
        case 'cancelled':
          query.cancelled = true;
          break;
        default:
          // Ignore invalid status
          break;
      }
    }

    // Search filter (by patient name or phone)
    if (search) {
      query.$or = [
        { patientName: { $regex: search, $options: 'i' } },
        { patientPhone: { $regex: search, $options: 'i' } }
      ];
    }

    // Sorting
    const sortBy = req.query.sortBy || 'date'; // field to sort
    const sortOrder = req.query.sortOrder === 'asc' ? 1 : -1; // default desc

    // Total count
    const total = await Appointment.countDocuments(query);

    // Fetch appointments
    const appointments = await Appointment
      .find(query)
      .sort({ [sortBy]: sortOrder })
      .skip(skip)
      .limit(limit)
      .select('-__v');

    res.json({
      success: true,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      totalAppointments: total,
      sortBy,
      sortOrder: sortOrder === 1 ? 'asc' : 'desc',
      filters: { startDate, endDate, status, search },
      appointments,
    });
  } catch (error) {
    console.error('doctorAppointmentList error:', error);
    res.status(500).json({ success: false, message: 'Server error fetching appointments' });
  }
};


// Controller: Fetch single appointment detail for authenticated doctor
const appointmentDetail = async (req, res) => {
  try {
    const doctorId = req.doctorId;       // From auth middleware (JWT)
    const appointmentId = req.params.id; // From URL param

    if (!doctorId) {
      return res.status(400).json({ success: false, message: 'Doctor ID missing' });
    }

    if (!appointmentId || !appointmentId.match(/^[0-9a-fA-F]{24}$/)) {
      // Basic check if appointmentId is a valid MongoDB ObjectId format
      return res.status(400).json({ success: false, message: 'Invalid appointment ID' });
    }

    // Find appointment by ID and ensure it belongs to this doctor
    const appointment = await Appointment.findOne({ _id: appointmentId, doctorId }).select('-__v');

    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found or access denied' });
    }

    res.status(200).json({ success: true, appointment });

  } catch (error) {
    console.error('appointmentDetail error:', error);
    res.status(500).json({ success: false, message: 'Server error fetching appointment detail' });
  }
};

//  completed appointment by doctor (self)

const appointmentComplete = async (req, res) => {
  try {
    const doctorId = req.doctorId;  // from auth middleware
    const { appointmentId } = req.body || {};



    if (!appointmentId) {
      return res.status(400).json({ success: false, message: "Appointment ID is required" });
    }

    const appointmentData = await Appointment.findById(appointmentId);
    if (!appointmentData) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }

   


    if (appointmentData.doctorId.toString() !== doctorId.toString()) {
      return res.status(403).json({ success: false, message: "Unauthorized to complete this appointment" });
    }

    if (appointmentData.isCompleted) {
      return res.status(400).json({ success: false, message: "Appointment is already marked completed" });
    }

    appointmentData.isCompleted = true;
    await appointmentData.save();

    /*  // Atomically mark as completed if not already
    
    const appointmentData = await Appointment.findOneAndUpdate(
      { _id: appointmentId, doctorId, isCompleted: false },
      { $set: { isCompleted: true } },
      { new: true }
    );

    if (!appointmentData) {
      return res.status(400).json({ success: false, message: "Appointment not found or already completed" });
    }    */





    // Prepare email data
    const userName = appointmentData.userData?.name || 'User';
    const userEmail = appointmentData.userData?.email;
    const doctorName = appointmentData.doctorData?.name || 'Doctor';
    const doctorEmail = appointmentData.doctorData?.email;
    const slotDate = appointmentData.slotDate;
    const slotTime = appointmentData.slotTime;

    const adminName = 'Admin';
    const adminEmail = process.env.ADMIN_EMAIL;

    // Send emails asynchronously (don't wait)
    if (userEmail) {
      const { to, subject, html } = sendAppointmentCompletedEmailToUser(userName, userEmail, doctorName, slotDate, slotTime);
      sendMail(to, subject, html).catch(err => console.error('Failed to send email to user:', err));
    }

    if (doctorEmail) {
      const { to, subject, html } = sendAppointmentCompletedEmailToDoctor(doctorName, doctorEmail, userName, slotDate, slotTime);
      sendMail(to, subject, html).catch(err => console.error('Failed to send email to doctor:', err));
    }

    if (adminEmail) {
      const { to, subject, html } = sendAppointmentCompletedEmailToAdmin(adminName, adminEmail, userName, doctorName, slotDate, slotTime);
      sendMail(to, subject, html).catch(err => console.error('Failed to send email to admin:', err));
    }

    return res.json({ success: true, message: "Appointment marked as completed" });

  } catch (error) {
    console.error("appointmentComplete error:", error);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// cancel appointment by user and also send cancellation email


const appointmentCancel = async (req, res) => {
  try {
    const doctorId = req.doctorId; // from authDoctor middleware
    const { appointmentId, cancelReason } = req.body || {};

    if (!appointmentId) {
      return res.status(400).json({ success: false, message: "Appointment ID is required" });
    }

    // Find appointment
    const appointmentData = await Appointment.findById(appointmentId);
    if (!appointmentData) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }

    if (appointmentData.doctorId.toString() !== doctorId.toString()) {
      return res.status(403).json({ success: false, message: "Unauthorized to cancel this appointment" });
    }

    if (appointmentData.cancelled) {
      return res.status(400).json({ success: false, message: "Appointment is already cancelled" });
    }

    if (appointmentData.isCompleted) {
      return res.status(400).json({ success: false, message: "Appointment is already marked completed" });
    }

    // Mark appointment as cancelled
    appointmentData.cancelled = true;
    appointmentData.cancelReason = cancelReason || "No reason provided";
    await appointmentData.save();

    // --- Fix for slots ---
    // Use findByIdAndUpdate with $pull to safely remove slot from doctor's booked slots
    await Doctor.findByIdAndUpdate(
      doctorId,
      { $pull: { [`slots_booked.${appointmentData.slotDate}`]: appointmentData.slotTime } },
      { new: true }
    );

    // After removing, also delete the date key if no slots left
    const doctorData = await Doctor.findById(doctorId);
    if (doctorData.slots_booked[appointmentData.slotDate]?.length === 0) {
      delete doctorData.slots_booked[appointmentData.slotDate];
      await doctorData.save();
    }

    // Prepare email data
    const userName = appointmentData.userData?.name || 'User';
    const userEmail = appointmentData.userData?.email;
    const doctorName = appointmentData.doctorData?.name || 'Doctor';
    const doctorEmail = appointmentData.doctorData?.email;
    const slotDate = appointmentData.slotDate;
    const slotTime = appointmentData.slotTime;
    const adminEmail = process.env.ADMIN_EMAIL;

    // Send cancellation emails asynchronously
    if (userEmail) {
      const { to, subject, html } = sendAppointmentCancelledEmailToUser(
        userName, userEmail, doctorName, slotDate, slotTime, appointmentData.cancelReason
      );
      sendMail(to, subject, html).catch(err => console.error('Failed to send email to user:', err));
    }

    if (doctorEmail) {
      const { to, subject, html } = sendAppointmentCancelledEmailToDoctor(
        doctorName, doctorEmail, userName, slotDate, slotTime, appointmentData.cancelReason
      );
      sendMail(to, subject, html).catch(err => console.error('Failed to send email to doctor:', err));
    }

    if (adminEmail) {
      const { to, subject, html } = sendAppointmentCancelledEmailToAdmin(
        'Admin', adminEmail, userName, doctorName, slotDate, slotTime, appointmentData.cancelReason
      );
      sendMail(to, subject, html).catch(err => console.error('Failed to send email to admin:', err));
    }

    return res.json({ success: true, message: "Appointment cancelled and slot released successfully" });

  } catch (error) {
    console.error("appointmentCancel error:", error);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};






// doctor dashboard 
const doctorDashboard = async (req, res) => {
  try {
    const doctorId = req.doctorId; // from authDoctor middleware

    if (!doctorId) {
      return res.status(400).json({ success: false, message: 'Doctor ID missing' });
    }

    // Fetch only the doctor's appointments (add necessary indexes on doctorId & date for performance)
    const appointments = await Appointment.find({ doctorId });

    // Calculate total earnings from completed or paid appointments
    const earnings = appointments.reduce((total, appointment) => {
      if (appointment.isCompleted || appointment.payment) {
        return total + (appointment.amount || 0);
      }
      return total;
    }, 0);

    // Calculate unique patients count
    const patientsSet = new Set();
    appointments.forEach(appointment => {
      if (appointment.userId) patientsSet.add(appointment.userId.toString());
    });

    // Sort and take latest 5 appointments by date (descending)
    const latestAppointments = appointments
      .sort((a, b) => b.date - a.date)
      .slice(0, 5);

    return res.json({
      success: true,
      dashData: {
        earnings,
        appointments: appointments.length,
        patients: patientsSet.size,
        latestAppointments,
      },
    });
  } catch (error) {
    console.error('doctorDashboard error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// get profile
// GET /api/doctor/profile
const doctorProfile = async (req, res) => {
  try {
    const doctorId = req.doctorId; // Set by authDoctor middleware

    if (!doctorId) {
      return res.status(400).json({
        success: false,
        message: "Doctor ID missing from authentication",
      });
    }

    // Validate ObjectId format
    if (!mongoose.Types.ObjectId.isValid(doctorId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Doctor ID format",
      });
    }

    // Fetch doctor profile
    const profileData = await Doctor
      .findById(doctorId)
      .select("-password -__v") // remove sensitive/internal fields
      .lean();

    if (!profileData) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Doctor profile fetched successfully",
      data: profileData,
    });

  } catch (error) {
    console.error("doctorProfile error:", {
      message: error.message,
      stack: error.stack,
    });
    res.status(500).json({
      success: false,
      message: "Server error fetching doctor profile",
    });
  }
};

// update doctor profile

const updateDoctorProfile = async (req, res) => {
  try {
    const doctorId = req.doctorId; // from authDoctor middleware

    if (!doctorId) {
      return res.status(400).json({ success: false, message: "Doctor ID missing" });
    }

    let {
      fees,
      address,
      available,
      name,
      speciality,
      degree,
      experience,
      about,
    } = req.body;

    const imageFile = req.file;

    // Debug incoming fields
    console.log('Received update fields:', {
      fees,
      address,
      available,
      name,
      speciality,
      degree,
      experience,
      about,
      imageFileExists: !!imageFile,
    });

    // Check if at least one field or image provided
    const noFieldsProvided =
      fees === undefined &&
    //  address === undefined &&
    (address === undefined || address === "") &&
      available === undefined &&
      !name &&
      !speciality &&
      !degree &&
      !experience &&
      !about &&
      !imageFile;

    if (noFieldsProvided) {
      return res.status(400).json({
        success: false,
        message: "At least one field or an image must be provided to update",
      });
    }

    const updateData = {};

    // Validate fees
    if (fees !== undefined) {
      const parsedFees = Number(fees);
      if (isNaN(parsedFees) || parsedFees < 0) {
        return res.status(400).json({ success: false, message: "'fees' must be a non-negative number" });
      }
      updateData.fees = parsedFees;
    }

    // Parse and validate address
    if (address !== undefined) {
      let parsedAddress = address;
      if (typeof address === "string") {
        try {
          parsedAddress = JSON.parse(address);
        } catch {
          return res.status(400).json({ success: false, message: "Invalid address format" });
        }
      }
      if (typeof parsedAddress !== "object" || Array.isArray(parsedAddress)) {
        return res.status(400).json({ success: false, message: "'address' must be an object" });
      }
      updateData.address = parsedAddress;
    }

    // Convert available string to boolean if needed
    if (available !== undefined) {
      if (typeof available === "string") {
        if (available.toLowerCase() === "true") {
          updateData.available = true;
        } else if (available.toLowerCase() === "false") {
          updateData.available = false;
        } else {
          return res.status(400).json({ success: false, message: "'available' must be a boolean" });
        }
      } else if (typeof available === "boolean") {
        updateData.available = available;
      } else {
        return res.status(400).json({ success: false, message: "'available' must be a boolean" });
      }
    }

    if (name) updateData.name = name.trim();
    if (speciality) updateData.speciality = speciality.trim();
    if (degree) updateData.degree = degree.trim();
    if (experience) updateData.experience = experience.trim();
    if (about) updateData.about = about.trim();

    // Upload image to Cloudinary if file exists
    if (imageFile) {
      const uploadResult = await cloudinary.uploader.upload(imageFile.path, {
        folder: "doctor_profiles",
        resource_type: "image",
      });
      updateData.image = uploadResult.secure_url;
    }

    // Update doctor in DB
    const updatedDoctor = await Doctor.findByIdAndUpdate(doctorId, updateData, {
      new: true,
      runValidators: true,
      select: "-password",
    });

    if (!updatedDoctor) {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }

    return res.json({
      success: true,
      message: "Profile updated successfully",
      data: updatedDoctor,
    });

  } catch (error) {
    console.error("updateDoctorProfile error:", error);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};






module.exports = {loginDoctor,logoutDoctor, registerDoctor,resendOtpDoctor ,verifyEmailOTP,changeDoctorPassword,forgotPassword,
  resetPassword,resendForgotPasswordOtp,doctorAppointmentList,appointmentDetail,appointmentComplete,
  appointmentCancel,doctorDashboard,doctorProfile,updateDoctorProfile}