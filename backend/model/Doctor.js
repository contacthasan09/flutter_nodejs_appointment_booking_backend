const mongoose = require('mongoose');

const doctorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
    },

    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
        'Please provide a valid email',
      ],
    },

    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: 6,
      select: false, // Hide password from queries
    },

    image: {
      type: String,
      default: '',
    },

    speciality: {
      type: String,
      required: [true, 'Speciality is required'],
      trim: true,
    },

    degree: {
      type: String,
      required: [true, 'Degree is required'],
      trim: true,
    },

    experience: {
      type: String,
      required: [true, 'Experience is required'],
      trim: true,
    },

    about: {
      type: String,
      default: '',
      trim: true,
    },

    available: {
      type: Boolean,
      default: true,
    },

    fees: {
      type: Number,
      required: [true, 'Consultation fee is required'],
      min: 0,
    },

    address: {
      type: Object,
      default: {
        line1: '',
        line2: '',
        city: '',
        state: '',
        country: '',
        zip: '',
      },
    },

    date: {
      type: Number, // Timestamp for availability sync
      default: Date.now,
    },

    slots_booked: {
      type: Object,
      default: {},
    },
    isPendingApproval: {
  type: Boolean,
  default: true,
},

isEmailVerified: {
  type: Boolean,
  default: false,
},

emailVerificationOTP: {
  type: String,
},

otpExpiry: {
  type: Date,
},
  isActive: {
     type: Boolean,
     default: true,
},  
deactivatedAt: {
  type: Date,
  default: null,
},

  },
  {
    timestamps: true,
    minimize: false,
  }
);

module.exports = mongoose.model('Doctor', doctorSchema);
