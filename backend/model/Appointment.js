const mongoose = require('mongoose');
/*    another minimal model
const AppointmentSchema = new moongoose.Schema ({

    userId : {
        type: moongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    doctorId:{
        type:mongoose.Schema.Types.ObjectId,
        ref:'Doctor',
        required: true

    },
    slotDate:{
        type: String,
        required:true,
        trim: true
    },
    slotTime:{
        type:String,
        required:true,
        trim:true
    },
    userData:{
        type : Object,
        default: {}

    },
    doctorData:{
        type: Object,
        default : {}

    },
    amount:{
        type:Number,
        required:true
    },
    paymentStatus: {
    type: String,
    enum: ['pending', 'paid', 'failed'],
    default: 'pending'
  },
  stripePaymentIntentId: {
    type: String,
    select: false
  },

    date:{
        type: Number,
        default : Date.now

    },
    cancelled: {
        type:Boolean,
        default: false
    },
    cancelReason: { type: String ,default: " "},
    payment:  {
        type: Boolean,
        default: false,          

    },           
    isCompleted: {
        type: Boolean,
        default: false
    }

},
{timestamps: true}
);

module.exports = mongoose.model ('Appointment' , AppointmentSchema)    */


const appointmentSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  doctorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Doctor',
    required: true
  },
  slotDate: {
    type: String,
    required: true,
    trim: true,
    validate: {
      validator: v => /^\d{4}-\d{2}-\d{2}$/.test(v),
      message: 'Invalid date format. Use YYYY-MM-DD'
    }
  },
  slotTime: {
    type: String,
    required: true,
    trim: true,
    validate: {
      validator: v => /^\d{2}:\d{2}$/.test(v),
      message: 'Invalid time format. Use HH:mm'
    }
  },
  userData: {
    type: Object,
    default: {}
  },
  doctorData: {
    type: Object,
    default: {}
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'paid', 'failed'],
    default: 'pending'
  },
  stripePaymentIntentId: {
    type: String,
    select: false
  },
  cancelled: {
    type: Boolean,
    default: false
  },
  cancelReason: {
    type: String,
    default: ''
  },
  isCompleted: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true,
  toJSON: {
    transform: (doc, ret) => {
      delete ret.__v;
      return ret;
    }
  }
});

// Indexes for faster queries
appointmentSchema.index({ userId: 1 });
appointmentSchema.index({ doctorId: 1 });
appointmentSchema.index({ paymentStatus: 1 });
appointmentSchema.index({ cancelled: 1 });

module.exports = mongoose.model('Appointment', appointmentSchema);
