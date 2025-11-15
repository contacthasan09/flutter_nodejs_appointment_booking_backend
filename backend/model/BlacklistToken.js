const mongoose = require('mongoose');

const BlacklistTokenSchema = new mongoose.Schema({
  token: { type: String, required: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });

// Optional: auto-remove expired tokens
BlacklistTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('BlacklistToken', BlacklistTokenSchema);
