const jwt = require('jsonwebtoken');
const validator = require('validator');
const { cloudinary } = require('../config/cloudinary');
const bcrypt = require('bcrypt');
const Doctor = require('../model/Doctor');
const Appointment = require("../model/Appointment");
const User = require('../model/User');
const {  sendAdminAppointmentCancellation,sendApprovalNotificationEmail} = require('../config/nodemailer');

// another 
/*   const loginAdmin = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validate input
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
    }

    // Match admin credentials from .env
    if (
      email === process.env.ADMIN_EMAIL &&
      password === process.env.ADMIN_PASSWORD
    ) {
      const token = jwt.sign(
        {
          email,
          role: 'admin',
        },
        process.env.JWT_SECRET,
        { expiresIn: '1d' }
      );

      return res.status(200).json({
        success: true,
        token,
      });
    } else {
      return res.status(401).json({
        success: false,
        message: 'Invalid admin credentials',
      });
    }
  } catch (error) {
    console.error('Login error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Server error during login',
    });
  }
};   */




const loginAdmin = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
    }

    // Get multiple admins from .env
    const adminEmails = process.env.ADMIN_EMAILS.split(',').map(e => e.trim());
    const adminPasswords = process.env.ADMIN_PASSWORDS.split(',').map(p => p.trim());

    // Check if the email exists in the admin list
    const adminIndex = adminEmails.indexOf(email);

    if (adminIndex !== -1 && adminPasswords[adminIndex] === password) {
      const token = jwt.sign(
        { email, role: 'admin' },
        process.env.JWT_SECRET,
        { expiresIn: '1d' }
      );

      return res.status(200).json({
        success: true,
        token,
      });
    } else {
      return res.status(401).json({
        success: false,
        message: 'Invalid admin credentials',
      });
    }
  } catch (error) {
    console.error('Login error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Server error during login',
    });
  }
};






// add doctor by admin
//  if doctor account create by doctor those account dont need to apporoval
// but if doctor account create by doctor(self), need to verify email 
// and for doctor login (self create),need to admin approval this account



const addDoctor = async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      speciality,
      degree,
      experience,
      about,
      fees,
      address,
    } = req.body;

    const imageFile = req.file;

    // Validate required fields except image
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

    // **Check if email already exists**
    const existingDoctor = await Doctor.findOne({ email });
    if (existingDoctor) {
      return res.status(400).json({
        success: false,
        message: 'Email already registered',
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

    const hashedPassword = await bcrypt.hash(password, 10);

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
      isPendingApproval: false,      // approved immediately
      isEmailVerified: true,         // verified immediately
    };

    // Add image URL if uploaded
    if (imageUrl) {
      doctorData.image = imageUrl;
    }

    const newDoctor = new Doctor(doctorData);
    await newDoctor.save();

    res.status(201).json({
      success: true,
      message: 'Doctor added successfully',
      doctor: {
        name: newDoctor.name,
        email: newDoctor.email,
        image: newDoctor.image || null,
        speciality: newDoctor.speciality,
        degree: newDoctor.degree,
      },
    });
  } catch (error) {
    console.error('Error adding doctor:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error while adding doctor',
      error: error.message,
    });
  }
};


const getAllDoctor = async (req,res) => {
  try {
    const doctors = await Doctor.find ({}).select('-password');

    res.status(200).json ({
      success: true,
      total: doctors.length,
      doctors
    })

  } catch (error) {
    console.error('Error fetching doctors:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch doctors',
      error: error.message,
    });

  }
}

const changeAvailability = async (req,res) => {
  try {

    const {doctorId} = req.body
    if (!doctorId){
      return res.status(400).json ({
        status : false,
        message:'Doctor Id is required'
      })
    }

    const doctor = await Doctor.findById(doctorId)
    if(!doctor) {
      return res.status(404).json ({
        status: false ,
        message: 'Doctor not found'
      })
    }
     
    // Toggle availability
    doctor.available = !doctor.available ;
    doctor.save() ;

    res.status(200).json ({
      success: true,
      message: `Availability changed to ${doctor.available ? 'available' : 'not available'}`,
      available: doctor.available,
    })


  } catch (error) {
    res.status(500).json ({
      success: false,
      message : 'Server error while changing availability',
      error : error.message
    })
  }

}

// get all appointment by admin

const allAppointmentsAdmin = async (req,res) => {

  try {

    const appointments = await Appointment.find({})
      .populate('userId', 'name email')     // Include user info
      .populate('doctorId', 'name email')      // Include doctor info
      .sort({ createdAt: -1 });  // Latest first

  res.status(200).json ({
    status: true,
    totalAppointments : appointments.length,
    appointments
  })

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to fetch appointments',
      error: error.message,
    });

  }

}

// admin dashboard 

const adminDashboard = async (req,res) =>{

  try {

    const [doctors, users, appointments, latestAppointments] = await Promise.all([
      Doctor.find({}),
      User.find({}),
      Appointment.find({}),
      Appointment.find({})
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('userId', 'name email')    // add user info to latest appointments
        .populate('doctorId', 'name email'), // add doctor info
    ]);

    const dashData = {
      doctors: doctors.length ,
      patients: users.length,
      appointments : appointments.length,
      latestAppointments

    }

    res.json ({
      status: true,
      dashData

    })

  } catch (error){
    res.status(500).json({
      success: false,
       message: "Server Error" 
    });
  }

}

// appointment cancel by admin
const appointmentCancelByAdmin = async (req, res) => {
  try {
    const { appointmentId, cancelReason } = req.body;
    const adminUser = req.admin; // from auth middleware

    if (!adminUser || !adminUser.name || !adminUser.email) {
      return res.status(401).json({ success: false, message: "Admin user info incomplete" });
    }

    if (!appointmentId) {
      return res.status(400).json({ success: false, message: "Appointment ID is required" });
    }

    // Find appointment
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }

    if (appointment.cancelled) {
      return res.status(400).json({ success: false, message: "Appointment is already cancelled" });
    }

    if (appointment.isCompleted) {
      return res.status(400).json({ success: false, message: "Appointment is already marked completed" });
    }

    // Mark appointment as cancelled
    appointment.cancelled = true;
    appointment.cancelReason = cancelReason || "Cancelled by admin";
    await appointment.save();

    // --- Release doctor slot ---
    await Doctor.findByIdAndUpdate(
      appointment.doctorId,
      { $pull: { [`slots_booked.${appointment.slotDate}`]: appointment.slotTime } },
      { new: true }
    );

    // After removing, also delete the date key if no slots left
    const doctorData = await Doctor.findById(appointment.doctorId);
    if (doctorData.slots_booked[appointment.slotDate]?.length === 0) {
      delete doctorData.slots_booked[appointment.slotDate];
      await doctorData.save();
    }

    // Fetch related user and doctor data for email
    const userData = await User.findById(appointment.userId).select("-password");
    if (!userData) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    // Send cancellation email using existing helper
    await sendAdminAppointmentCancellation({
      appointment,
      userData,
      doctorData,
      adminData: { name: adminUser.name, email: adminUser.email },
      cancelReason: cancelReason || "No reason provided",
    });

    return res.json({ success: true, message: "Appointment cancelled, slot released, and emails sent" });

  } catch (error) {
    console.error("appointmentCancelByAdmin error:", error);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};


// approve doctor account, which account doctor create self,,
// and which doctor account create by doctor those account dont need to apporoval
const approveDoctor = async (req, res) => {
  try {

    //const { doctorId } = req.params; // then route : router.patch('/doctors-approve/:doctorId', authAdmin, approveDoctor);
    const {doctorId} = req.body ; // then route : router.patch("/doctors-approve",authAdmin,approveDoctor)

    const doctor = await Doctor.findById(doctorId);
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor not found' });
    }

    if (!doctor.isPendingApproval) {
      return res.status(400).json({ success: false, message: 'Doctor is already approved' });
    }

    doctor.isPendingApproval = false;
    await doctor.save();

    // Send approval notification email
    await sendApprovalNotificationEmail(doctor.email, doctor.name);

    res.json({ success: true, message: 'Doctor approved successfully' });
  } catch (error) {
    console.error('Error approving doctor:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};





module.exports = {
  loginAdmin, addDoctor, getAllDoctor , changeAvailability,allAppointmentsAdmin,
  adminDashboard,appointmentCancelByAdmin, approveDoctor
   
};
