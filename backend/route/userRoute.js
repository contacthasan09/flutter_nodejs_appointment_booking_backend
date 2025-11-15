const express = require('express');
const {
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
  getProfile,
  updateUserProfile,
  bookAppointment,
  listAppointment,
  cancelAppointment
} = require('../controller/userController');
const upload = require('../config/multer'); // your multer setup file
const {loginLimiter, authenticateUser}  = require('../middleware/auth');

const router = express.Router();

router.post('/register',upload.single('profileImage'), registerUser);
router.post('/resend-otp', resendVerificationOtp );
router.post('/verify-otp', verifyOtp);

// login user + also reactivate functionality
router.post('/login',loginLimiter, loginUser);
router.post('/logout', authenticateUser, logoutUser);  // logout requires auth

// Forgot / Reset password
router.post('/forgot-password', forgotPassword);
router.post('/resend-forgot-password-otp', resendForgotPasswordOtp);
router.post('/reset-password', resetPassword);
router.put('/change-password', authenticateUser, changePassword);
// Deactivate account
router.patch("/deactivate", authenticateUser, deactivateAccount);
//delete permanemtly
router.delete("/delete", authenticateUser,permanentlyDeleteAccount),

// Reactivate account
// router.patch("/reactivate", authenticateUser, reactivateAccount);




// profile
router.get('/profile',authenticateUser, getProfile);

// update user own profile
router.patch ("/update-profile",upload.single("profileImage"),authenticateUser,updateUserProfile),

// appointment booking related
router.post ("/book-appointment", authenticateUser, bookAppointment),
router.get ("/list-appointment", authenticateUser,listAppointment),
router.post ("/cancel-appointment", authenticateUser, cancelAppointment),



module.exports = router;
