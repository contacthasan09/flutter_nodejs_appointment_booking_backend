const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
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
      select: false,
    },
    role: {
      type: String,
      enum: ['user', 'doctor', 'admin'],
      default: 'user',  // default role is 'user'
      required: true,
    },
    profileImage: {
      type: String,
      default: '',
    },
    address: {
      type: Object,
      default: {
        line1: '',
        line2: '',
      },
    },
    gender: {
      type: String,
      enum: ['male', 'female', 'other', 'not selected'],
      default: 'not selected',
    },
    dob: {
      type: String,
      default: 'not selected',
    },
    phone: {
      type: String,
      default: '',
      trim: true,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    otp: {
      type: String,
      default: '',
    },
    otpExpiresAt: {
      type: Date,
    },
    resetPasswordToken: {
      type: String,
    },
    resetPasswordExpires: {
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
  }
);

module.exports = mongoose.model('User', userSchema);