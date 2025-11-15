const cloudinary = require('cloudinary').v2;

const connectCloudinary = async () => {
  try {
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      throw new Error('Cloudinary environment variables are missing.');
    }

    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true
    });

    console.log('✅ Cloudinary connected successfully.');
  } catch (error) {
    console.error(`❌ Cloudinary connection error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = { connectCloudinary, cloudinary };