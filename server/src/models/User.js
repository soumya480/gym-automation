const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const { ObjectId } = mongoose.Schema.Types;

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true },
    email: { type: String, required: [true, 'Email is required'], unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    password: { type: String, required: true, minlength: [6, 'Password must be at least 6 characters'], select: false },
    role: { type: String, enum: ['admin', 'trainer', 'member'], default: 'member', index: true },
    gender: { type: String, enum: ['male', 'female', 'other'] },
    dob: Date,
    address: String,
    emergencyContact: { name: String, phone: String },
    healthNotes: String,
    googleId: { type: String, unique: true, sparse: true }, // set when the person signs in with Google
    whatsappOptOut: { type: Boolean, default: false }, // member asked not to get WhatsApp messages
    avatar: String, // profile photo URL from Google
    memberCode: { type: String, unique: true, sparse: true }, // encoded in the member's QR code
    trainer: { type: ObjectId, ref: 'User' }, // assigned trainer (members only)
    specialization: String, // trainers only
    salary: Number, // trainers only
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
    joinDate: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

async function generateMemberCode(UserModel) {
  for (let i = 0; i < 8; i += 1) {
    const code = `GYM${Math.floor(100000 + Math.random() * 900000)}`;
    // eslint-disable-next-line no-await-in-loop
    if (!(await UserModel.exists({ memberCode: code }))) return code;
  }
  throw new Error('Could not generate a unique member code');
}

userSchema.pre('save', async function preSave() {
  if (this.isModified('password')) this.password = await bcrypt.hash(this.password, 10);
  if (this.role === 'member' && !this.memberCode) {
    this.memberCode = await generateMemberCode(this.constructor);
  }
});

userSchema.methods.matchPassword = function matchPassword(plain) {
  return bcrypt.compare(plain, this.password);
};

module.exports = mongoose.model('User', userSchema);
