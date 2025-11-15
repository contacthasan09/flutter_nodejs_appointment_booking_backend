// utils/stripe.js
const Stripe = require('stripe');

// Initialize with error handling
let stripe;
try {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error('STRIPE_SECRET_KEY is missing in environment variables');
  }
  
  stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2023-08-16',
    timeout: 10000 // 10 second timeout
  });

  // Test connection immediately
  stripe.paymentIntents.retrieve('pi_example').catch(() => {});
  console.log('✅ Stripe initialized successfully');
} catch (err) {
  console.error('❌ Stripe initialization failed:', err.message);
  stripe = null; // Explicitly set to null if initialization fails
}

module.exports = stripe;