require('dotenv').config();
const express = require('express');
const connectDB = require('./config/db');
const { connectCloudinary } = require('./config/cloudinary');
const userRoutes = require('./route/userRoute');
const adminRoutes = require('./route/adminRoute');
const doctorRoutes = require('./route/doctorRoute');
const paymentRoutes = require("./route/paymentRoute");
const fs = require('fs');
const path = require('path');
const cors = require('cors');


const app = express();

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Serve the uploads folder publicly
app.use('/uploads', express.static(uploadsDir));


app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
//  credentials: true,
}));

// Connect to MongoDB
connectDB();

// Connect to Cloudinary
connectCloudinary();

// Middleware to parse JSON requests
app.use(express.json());
app.use(express.urlencoded({ extended: true })); // for form-data


// Mount your API routes
app.use('/api/users',userRoutes)
app.use('/api/admins',adminRoutes)
app.use('/api/doctors',doctorRoutes)
app.use("/api/payments",paymentRoutes)
// app.use("/api/webhook", stripeWebhook);


// Simple test route
app.get('/', (req, res) => {
  res.send('Server is up and running!');
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});