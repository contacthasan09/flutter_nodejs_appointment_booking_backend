require('dotenv').config();
const nodemailer = require('nodemailer');
const Appointment = require('../model/Appointment');

// Create transporter using Gmail SMTP and your credentials from .env
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// Verify transporter connection
transporter.verify((error, success) => {
  if (error) {
    console.error('❌ Email transporter error:', error);
  } else {
    console.log('✅ Email transporter is ready');
  }
});

/**
 * Generic send mail function
 * @param {string} to - recipient email
 * @param {string} subject - email subject
 * @param {string} html - email html content
 */
const sendMail = async (to, subject, html) => {
  const mailOptions = {
    from: process.env.EMAIL_FROM,
    to,
    subject,
    html,
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`✅ Email sent to ${to} with subject "${subject}"`);
  } catch (error) {
    console.error('❌ Failed to send email:', error);
    throw error;
  }
};





/**
 * Send OTP email
 * @param {string} to - recipient email
 * @param {string} otp - one time password code
 */
const sendOTPEmail = async (to, otp) => {
  const html = `
    <p>Your verification OTP is:</p>
    <h2>${otp}</h2>
    <p>This OTP is valid for 10 minutes.</p>
  `;
  await sendMail(to, 'Verify your email - OTP', html);
};

//doctor registration email notification  to admin
// Add this function to your existing mail helper file

const sendAdminNotificationEmail = async (doctor) => {
  const adminEmail = process.env.ADMIN_EMAIL; // Set admin email in your .env
  const html = `
    <p>New doctor registered and pending approval:</p>
    <ul>
      <li>Name: ${doctor.name}</li>
      <li>Email: ${doctor.email}</li>
      <li>Speciality: ${doctor.speciality}</li>
      <li>Registration Date: ${new Date(doctor.date).toLocaleString()}</li>
    </ul>
  `;
  await sendMail(adminEmail, 'New Doctor Registration Notification', html);
};



// for user confirmation email
/**
 * Send appointment confirmation email
 * @param {string} to - recipient email
 * @param {object} userData - user object with at least name
 * @param {object} docData - doctor object with at least name and fees
 * @param {string} slotDate - appointment date string
 * @param {string} slotTime - appointment time string
 * @param {boolean} isDoctor - whether this email is for the doctor
 */
const sendAppointmentConfirmation = async (
  to,
  userData,
  docData,
  slotDate,
  slotTime,
  isDoctor = false
) => {
  const html = `
    <h2>Appointment Confirmation</h2>
    <p>Hi ${userData.name},</p>

   <p>Your appointment ${isDoctor ? "with patient" : "with Dr."} <strong>${isDoctor ? userData.name : docData.name}</strong> has been successfully booked.</p>
    <p>
      <strong>Date:</strong> ${slotDate}<br/>
      <strong>Time:</strong> ${slotTime}<br/>
      ${!isDoctor ? `<strong>Consultation Fee:</strong> $${docData.fees}<br/>` : ''}
    </p>
    <p>We’ll remind you before the appointment.</p>
    <p>Thanks,<br/>Doctor Appointment Team</p>
  `;
  await sendMail(to, 'Your Appointment is Confirmed', html);
};


/**
 * Send appointment cancellation email
 * @param {string} to - recipient email
 * @param {object} userData - user object with at least name
 * @param {object} docData - doctor object with at least name
 * @param {string} slotDate - appointment date string
 * @param {string} slotTime - appointment time string
 * @param {string} reason - reason for cancellation
 * @param {boolean} isDoctor - whether this email is for the doctor
 */
const sendAppointmentCancellation = async (
  to,
  userData,
  docData,
  slotDate,
  slotTime,
  reason,
  isDoctor = false
) => {
  const html = `
    <h2>Appointment Cancellation</h2>
    <p>Hi ${userData.name},</p>
    <p>Your appointment ${isDoctor ? "with patient" : "with Dr."} <strong>${isDoctor ? userData.name : docData.name}</strong> has been cancelled.</p>

    <p>
      <strong>Date:</strong> ${slotDate}<br/>
      <strong>Time:</strong> ${slotTime}<br/>
      <strong>Reason:</strong> ${reason}
    </p>
    <p>We’re sorry for the inconvenience.</p>
    <p>Thanks,<br/>Doctor Appointment Team</p>
  `;
  await sendMail(to, 'Appointment Cancelled', html);
};


// appointment cancellation by admin and got cancellation email by user,doctor and admin(self)

/**
 * Send appointment cancellation emails to user, doctor and admin when cancelled by admin
 * @param {Object} params
 * @param {Object} params.appointment - appointment document
 * @param {Object} params.userData - patient info object
 * @param {Object} params.doctorData - doctor info object
 * @param {Object} params.adminData - admin info { name, email }
 * @param {string} [params.cancelReason] - optional cancellation reason
 */
const sendAdminAppointmentCancellation = async ({
  appointment,
  userData,
  doctorData,
  adminData,
  cancelReason = "No reason provided",
}) => {
  const { slotDate, slotTime } = appointment;
  const reasonText = `Cancelled by Admin. Reason: ${cancelReason}`;

  // Email to patient
  await sendAppointmentCancellation(
    userData.email,
    userData,
    doctorData,
    slotDate,
    slotTime,
    reasonText,
    false
  );

  // Email to doctor
  await sendAppointmentCancellation(
    doctorData.email,
    userData,  // patient info for doctor email
    doctorData,
    slotDate,
    slotTime,
    reasonText,
    true
  );

  // Email to admin (confirmation)
  await sendMail(
    adminData.email,
    'Appointment Cancellation Confirmation',
    `
      <h2>Appointment Cancellation Confirmation</h2>
      <p>Hi ${adminData.name},</p>
      <p>The appointment between patient <strong>${userData.name}</strong> and Dr. <strong>${doctorData.name}</strong> scheduled on <strong>${slotDate}</strong> at <strong>${slotTime}</strong> has been cancelled by you.</p>
      <p><strong>Reason:</strong> ${cancelReason}</p>
      <p>Thanks,<br/>Doctor Appointment Team</p>
    `
  );
};


// Send doctor approval notification email

/**
 * Send doctor approval notification email
 * @param {string} to - doctor email
 * @param {string} name - doctor name
 */
const sendApprovalNotificationEmail = async (to, name) => {
  const html = `
    <p>Dear ${name},</p>
    <p>Your registration has been approved by the admin.</p>
    <p>You can now log in to your account.</p>
    <br/>
    <p>Thank you for joining us!</p>
  `;
  await sendMail(to, 'Your Doctor Account is Approved', html);
};


// Email Templates for Appointment Completion

const sendAppointmentCompletedEmailToUser = (userName, userEmail, doctorName, slotDate, slotTime) => {
  const html = `
    <p>Dear ${userName},</p>
    <p>Your appointment with Dr. <strong>${doctorName}</strong> on <strong>${slotDate}</strong> at <strong>${slotTime}</strong> has been marked as <strong>completed</strong>.</p>
    <p>Thank you for using our service!</p>
  `;
  return { to: userEmail, subject: 'Your Appointment is Completed', html };
};

const sendAppointmentCompletedEmailToDoctor = (doctorName, doctorEmail, userName, slotDate, slotTime) => {
  const html = `
    <p>Dear Dr. ${doctorName},</p>
    <p>The appointment with patient <strong>${userName}</strong> on <strong>${slotDate}</strong> at <strong>${slotTime}</strong> has been marked as <strong>completed</strong>.</p>
    <p>Thank you for your service!</p>
  `;
  return { to: doctorEmail, subject: 'Appointment Marked as Completed', html };
};

const sendAppointmentCompletedEmailToAdmin = (adminName, adminEmail, userName, doctorName, slotDate, slotTime) => {
  const html = `
    <p>Dear ${adminName},</p>
    <p>The appointment between patient <strong>${userName}</strong> and Dr. <strong>${doctorName}</strong> on <strong>${slotDate}</strong> at <strong>${slotTime}</strong> has been completed.</p>
    <p>Regards,<br/>Doctor Appointment System</p>
  `;
  return { to: adminEmail, subject: 'Appointment Completion Notification', html };
};

//Helper email templates for appointment cancellation
// Doctor cancel the appointment 
const sendAppointmentCancelledEmailToUser = (userName, userEmail, doctorName, slotDate, slotTime, reason) => {
  const html = `
    <p>Dear ${userName},</p>
    <p>Your appointment with Dr. <strong>${doctorName}</strong> on <strong>${slotDate}</strong> at <strong>${slotTime}</strong> has been <strong>cancelled</strong>.</p>
    <p>Reason: ${reason || "No reason provided"}</p>
    <p>We apologize for the inconvenience.</p>
  `;
  return { to: userEmail, subject: 'Your Appointment has been Cancelled', html };
};

const sendAppointmentCancelledEmailToDoctor = (doctorName, doctorEmail, userName, slotDate, slotTime, reason) => {
  const html = `
    <p>Dear Dr. ${doctorName},</p>
    <p>You have cancelled the appointment with patient <strong>${userName}</strong> on <strong>${slotDate}</strong> at <strong>${slotTime}</strong>.</p>
    <p>Reason: ${reason || "No reason provided"}</p>
  `;
  return { to: doctorEmail, subject: 'Appointment Cancellation Confirmation', html };
};

const sendAppointmentCancelledEmailToAdmin = (adminName, adminEmail, userName, doctorName, slotDate, slotTime, reason) => {
  const html = `
    <p>Dear ${adminName},</p>
    <p>The appointment between patient <strong>${userName}</strong> and Dr. <strong>${doctorName}</strong> on <strong>${slotDate}</strong> at <strong>${slotTime}</strong> has been cancelled by the doctor.</p>
    <p>Reason: ${reason || "No reason provided"}</p>
  `;
  return { to: adminEmail, subject: 'Appointment Cancelled by Doctor', html };
};


// ==============================
// Payment Confirmation Templates
// ==============================

// User email: confirms successful payment and booking
const sendPaymentConfirmedEmailToUser = (userName, userEmail, doctorName, slotDate, slotTime, amount) => {
  const html = `
    <p>Dear ${userName},</p>
    <p>Your payment of <strong>$${amount}</strong> for the appointment with Dr. <strong>${doctorName}</strong> 
    on <strong>${slotDate}</strong> at <strong>${slotTime}</strong> has been <span style="color:green;font-weight:bold;">successfully processed</span>.</p>
    <p>Your booking is now confirmed. Please arrive 10 minutes before your scheduled time.</p>
    <p>Thank you for choosing our service.</p>
  `;
  return { to: userEmail, subject: 'Payment & Appointment Confirmation', html };
};

// Doctor email: informs about paid booking
const sendPaymentConfirmedEmailToDoctor = (doctorName, doctorEmail, userName, slotDate, slotTime, amount) => {
  const html = `
    <p>Dear Dr. ${doctorName},</p>
    <p>Payment of <strong>$${amount}</strong> has been successfully received for your appointment with patient <strong>${userName}</strong> 
    on <strong>${slotDate}</strong> at <strong>${slotTime}</strong>.</p>
    <p>The appointment is now confirmed.</p>
  `;
  return { to: doctorEmail, subject: 'Payment Received for Appointment', html };
};

// Admin email: for record-keeping and tracking
const sendPaymentConfirmedEmailToAdmin = (adminName, adminEmail, userName, doctorName, slotDate, slotTime, amount) => {
  const html = `
    <p>Dear ${adminName},</p>
    <p>Payment of <strong>$${amount}</strong> has been received from patient <strong>${userName}</strong> 
    for the appointment with Dr. <strong>${doctorName}</strong> on <strong>${slotDate}</strong> at <strong>${slotTime}</strong>.</p>
    <p>Please update financial and scheduling records accordingly.</p>
  `;
  return { to: adminEmail, subject: 'Appointment Payment Confirmation', html };
};



module.exports = {
  sendMail,
  sendOTPEmail,
  sendAdminNotificationEmail,
  sendAppointmentConfirmation,
  sendAppointmentCancellation,
  sendAdminAppointmentCancellation,
  sendApprovalNotificationEmail,
  // appointment complete by doctor
  sendAppointmentCompletedEmailToUser,
  sendAppointmentCompletedEmailToDoctor,
  sendAppointmentCompletedEmailToAdmin,
  // appointment cancel by doctor
  sendAppointmentCancelledEmailToUser,
  sendAppointmentCancelledEmailToDoctor,
  sendAppointmentCancelledEmailToAdmin,
    // Payment confirmation emails
  sendPaymentConfirmedEmailToUser,
  sendPaymentConfirmedEmailToDoctor,
  sendPaymentConfirmedEmailToAdmin,




};
