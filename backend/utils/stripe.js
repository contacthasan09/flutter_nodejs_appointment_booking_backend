// utils/stripe.js
const Stripe = require('stripe');




// utils/stripe.js

// Initialize with your secret key
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: '2023-08-16' // Use current API version
});


/**
 * Create a Stripe PaymentIntent
 * @param {number} amount - Amount in dollars
 * @param {object} metadata - Any metadata (appointmentId, userId, etc.)
 */
const createPaymentIntent = async (amount, metadata) => {
  try {
    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(amount * 100), // convert dollars to cents
      currency: 'usd',
      metadata,
      automatic_payment_methods: { 
        enabled: true ,
       allow_redirects: 'never'  // <- add this

    }
    });
    return paymentIntent;
  } catch (err) {
    console.error('Stripe payment intent creation error:', err);
    throw err;
  }
};

/**
 * Confirm a Stripe PaymentIntent with a payment method
 * @param {string} paymentIntentId - The PaymentIntent ID
 * @param {string} paymentMethodId - A valid payment method ID (e.g., pm_card_visa)
 */
const confirmPaymentWithMethod = async (paymentIntentId, paymentMethodId) => {
  try {
    const paymentIntent = await stripe.paymentIntents.confirm(paymentIntentId, {
      payment_method: paymentMethodId
    });
//    return paymentIntent;
  } catch (err) {
    console.error('Stripe payment confirmation error:', err);
    throw err;
  }
};

module.exports = {
  createPaymentIntent,       // maps to createStripePaymentIntent
  confirmPaymentWithMethod
};
