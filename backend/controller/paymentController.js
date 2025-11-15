// controllers/paymentController.js
const Appointment = require('../model/Appointment');
const Doctor = require('../model/Doctor');
const User = require('../model/User');
const mongoose = require('mongoose');
const stripe = require('../utils/stripes'); // stripes ,not stripe

const { createPaymentIntent: createStripePaymentIntent, 
     confirmPaymentWithMethod } = require('../utils/stripe');

// const stripe = require('../utils/stripes'); // for DEEPSEEK


const { 
  sendMail,
  sendPaymentConfirmedEmailToUser,
  sendPaymentConfirmedEmailToDoctor,
  sendPaymentConfirmedEmailToAdmin
} = require('../config/nodemailer');

/**
 * @desc    Create payment intent for appointment
 * @route   POST /api/payments/create-intent
 * @access  Private
 */
const createPaymentIntent = async (req, res) => {
  try {
    const { appointmentId } = req.body;
    const userId = req.user._id;

    // Validate appointment
    const appointment = await Appointment.findOne({
      _id: appointmentId,
      userId,
      paymentStatus: 'pending',
      cancelled: false
    });

    if (!appointment) {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid appointment or already paid/cancelled' 
      });
    }

    // Get doctor details
    const doctor = await Doctor.findById(appointment.doctorId);
    if (!doctor) {
      return res.status(404).json({ 
        success: false, 
        message: 'Doctor not found' 
      });
    }

    // Create payment intent
    const paymentIntent = await createStripePaymentIntent(
  appointment.amount,
  {
    appointmentId: appointment._id.toString(),
    userId: userId.toString(),
    doctorId: doctor._id.toString()
  }
);


    // Return client secret for frontend
    res.json({
      success: true,
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      amount: appointment.amount
    });

  } catch (error) {
    console.error('Create payment intent error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Payment processing failed' 
    });
  }
};

        
/**
 * @desc    Confirm payment and complete appointment booking
 * @route   POST /api/payments/confirm
 * @access  Private
 */
// chatgpt
  const confirmPayment1 = async (req, res) => {
  try {
    const { paymentIntentId, appointmentId ,paymentMethodId } = req.body;
    const userId = req.user._id;

     // Validate inputs
    if (!paymentIntentId || !appointmentId || !paymentMethodId) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: paymentIntentId, appointmentId, paymentMethodId'
      });
    }


    // Validate appointment
  //  const appointmentIdObj = mongoose.Types.ObjectId(appointmentId);

    const appointment = await Appointment.findOne({
      _id: new mongoose.Types.ObjectId(appointmentId),
      userId : new mongoose.Types.ObjectId(userId),
      paymentStatus: 'pending',
      cancelled: false
    });
    console.log('Found appointment:', appointment);


    if (!appointment) {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid appointment or already paid/cancelled' 
      });
    }
     
        // Confirm payment using PaymentMethod (for Postman)
    const paymentIntent = await confirmPaymentWithMethod(paymentIntentId, paymentMethodId);

    console.log('Stripe PaymentIntent status:', paymentIntent.status);

     // Verify amount matches
    if (paymentIntent.amount !== Math.round(appointment.amount * 100)) {
      return res.status(400).json({
        success: false,
        message: `Payment amount mismatch. Expected: ${appointment.amount * 100}, Received: ${paymentIntent.amount}`
      });
    }


if (paymentIntent.status !== 'succeeded') {
  return res.status(400).json({
    success: false,
    message: 'Payment not completed'
  });
}

    // Update appointment with payment details
    appointment.paymentStatus = 'paid';
    appointment.stripePaymentIntentId = paymentIntent.id;
    await appointment.save();

    // Get user and doctor details for email
    const user = await User.findById(userId);
    const doctor = await Doctor.findById(appointment.doctorId);

    // Send confirmation emails
    await sendMail(...Object.values(
      sendPaymentConfirmedEmailToUser(user.name, user.email, doctor.name, appointment.slotDate, appointment.slotTime, appointment.amount)
    ));

    await sendMail(...Object.values(
      sendPaymentConfirmedEmailToDoctor(doctor.name, doctor.email, user.name, appointment.slotDate, appointment.slotTime, appointment.amount)
    ));

    await sendMail(...Object.values(
      sendPaymentConfirmedEmailToAdmin('Admin', process.env.ADMIN_EMAIL, user.name, doctor.name, appointment.slotDate, appointment.slotTime, appointment.amount)
    ));

    res.json({ 
      success: true, 
      message: 'Payment confirmed and appointment booked successfully',
      appointment 
    });

  } catch (error) {
    console.error('Confirm payment error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Payment confirmation failed' 
    });
  }
};   

const confirmPayment = async (req, res) => {
  if (!stripe) {
    return res.status(500).json({
      success: false,
      message: 'Payment system unavailable'
    });
  }

  try {
    const { paymentIntentId, appointmentId } = req.body;
    const userId = req.user._id;

    // Validate inputs
    if (!paymentIntentId || !appointmentId) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields'
      });
    }

    // 1. FIRST verify payment with Stripe
    let paymentIntent;
    try {
      paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
      
      // If not succeeded, try to confirm
      if (paymentIntent.status !== 'succeeded') {
        try {
          paymentIntent = await stripe.paymentIntents.confirm(paymentIntentId);
          if (paymentIntent.status !== 'succeeded') {
            return res.status(400).json({
              success: false,
              message: `Payment not completed. Status: ${paymentIntent.status}`
            });
          }
        } catch (confirmError) {
          if (confirmError.code !== 'payment_intent_unexpected_state') {
            throw confirmError;
          }
          // If already confirmed, retrieve again to get latest status
          paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
        }
      }
    } catch (err) {
      console.error('Stripe error:', err);
      return res.status(400).json({
        success: false,
        message: 'Payment verification failed',
        error: err.message
      });
    }

    // 2. THEN check appointment status
    const appointment = await Appointment.findOne({
      _id: appointmentId,
      userId,
      cancelled: false
    });

    if (!appointment) {
      return res.status(400).json({
        success: false,
        message: 'Invalid appointment'
      });
    }

    // Verify amount matches
    if (paymentIntent.amount !== Math.round(appointment.amount * 100)) {
      return res.status(400).json({
        success: false,
        message: 'Payment amount mismatch'
      });
    }

    // Update if not already paid
    if (appointment.paymentStatus !== 'paid') {
      appointment.paymentStatus = 'paid';
      appointment.stripePaymentIntentId = paymentIntent.id;
      await appointment.save();
    }

    
    // Get user and doctor details
    const [user, doctor] = await Promise.all([
      User.findById(userId),
      Doctor.findById(appointment.doctorId)
    ]);

    // Send emails (fire-and-forget)
    Promise.all([
  sendMail(
    ...Object.values(
      sendPaymentConfirmedEmailToUser(
        user.name, 
        user.email, 
        doctor.name, 
        appointment.slotDate, 
        appointment.slotTime, 
        appointment.amount
      )
    )
  ),
  sendMail(
    ...Object.values(
      sendPaymentConfirmedEmailToDoctor(
        doctor.name, 
        doctor.email, 
        user.name, 
        appointment.slotDate, 
        appointment.slotTime, 
        appointment.amount
      )
    )
  ),
  sendMail(
    ...Object.values(
      sendPaymentConfirmedEmailToAdmin(
        'Admin', 
        process.env.ADMIN_EMAIL, 
        user.name, 
        doctor.name, 
        appointment.slotDate, 
        appointment.slotTime, 
        appointment.amount
      )
    )
  )
]).catch(err => console.error('Email sending failed:', err));



    // Return success response
    return res.json({
      success: true,
      message: 'Payment verified successfully',
      data: {
        appointment,
        paymentDetails: {
          amount: paymentIntent.amount / 100,
          currency: paymentIntent.currency,
          status: paymentIntent.status
        }
      }
    });

  } catch (error) {
    console.error('Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Payment confirmation failed'
    });
  }
};

///DeepSeek
/* const confirmPayment = async (req, res) => {
  try {
    const { paymentIntentId, appointmentId } = req.body;
    const userId = req.user._id;

    // Validate appointment exists and belongs to user
    const appointment = await Appointment.findOne({
      _id: appointmentId,
      userId,
      paymentStatus: 'pending',
      cancelled: false
    });

    if (!appointment) {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid appointment or already paid/cancelled' 
      });
    }

        // Retrieve and verify payment intent
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

    // Check payment status
    if (paymentIntent.status !== 'succeeded') {
      return res.status(400).json({
        success: false,
        message: 'Payment not completed'
      });
    }

    // Verify amount matches
    if (paymentIntent.amount !== Math.round(appointment.amount * 100)) {
      return res.status(400).json({
        success: false,
        message: 'Payment amount mismatch'
      });
    }

    // Update appointment with payment details
    appointment.paymentStatus = 'paid';
    appointment.stripePaymentIntentId = paymentIntent.id;
    await appointment.save();

    // Get user and doctor details for email
    const [user, doctor] = await Promise.all([
      User.findById(userId),
      Doctor.findById(appointment.doctorId)
    ]);

    // Send confirmation emails (fire-and-forget)
    Promise.all([
      sendMail(...Object.values(
        sendPaymentConfirmedEmailToUser(user.name, user.email, doctor.name, appointment.slotDate, appointment.slotTime, appointment.amount)
      )),
      sendMail(...Object.values(
        sendPaymentConfirmedEmailToDoctor(doctor.name, doctor.email, user.name, appointment.slotDate, appointment.slotTime, appointment.amount)
      )),
      sendMail(...Object.values(
        sendPaymentConfirmedEmailToAdmin('Admin', process.env.ADMIN_EMAIL, user.name, doctor.name, appointment.slotDate, appointment.slotTime, appointment.amount)
      ))
    ]).catch(err => console.error('Email sending error:', err));

    res.json({ 
      success: true, 
      message: 'Payment confirmed and appointment booked successfully',
      data: {
        appointment,
        paymentDetails: {
          amount: paymentIntent.amount / 100,
          currency: paymentIntent.currency,
          paymentDate: new Date(paymentIntent.created * 1000)
        }
      }
    });

  } catch (error) {
    console.error('Confirm payment error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Payment confirmation failed',
      error: error.message // Only include in development
    });
  }
};  
*/



module.exports = {
  createPaymentIntent,
  confirmPayment
};