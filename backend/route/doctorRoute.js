const express = require ("express");
const upload = require("../config/multer");
const router =express.Router();
const {authDoctor,loginLimiter} = require("../middleware/authDoctor")
const {loginDoctor,logoutDoctor, registerDoctor,resendOtpDoctor,verifyEmailOTP,changeDoctorPassword,forgotPassword,resetPassword,
    resendForgotPasswordOtp,doctorAppointmentList,appointmentDetail,appointmentComplete,appointmentCancel,
    doctorDashboard,doctorProfile,updateDoctorProfile} = require("../controller/doctorController");

router.post('/login',loginLimiter, loginDoctor);
router.post('/logout', authDoctor, logoutDoctor);

router.post("/registration",upload.single('image'),registerDoctor );

router.post('/doctor/resend-otp', resendOtpDoctor);
router.post("/verify-email-otp",verifyEmailOTP);
router.put('/change-password', authDoctor, changeDoctorPassword);
router.post('/forgot-password', forgotPassword);
router.post("/reset-password", resetPassword);
router.post('/resend-forgot-password-otp', resendForgotPasswordOtp);





router.get("/appointment-list",authDoctor,doctorAppointmentList);
router.get('/appointments-details/:id', authDoctor, appointmentDetail);
router.post("/complete-appointment", authDoctor, appointmentComplete);
router.post("/cancel-appointment",authDoctor,appointmentCancel);
// GET doctor dashboard data
router.get('/dashboard', authDoctor, doctorDashboard);
router.get("/profile", authDoctor, doctorProfile);
router.patch('/update-profile', authDoctor, upload.single('image'), updateDoctorProfile);





module.exports = router ;