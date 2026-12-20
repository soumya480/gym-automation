const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const membershipSchema = new mongoose.Schema(
  {
    member: { type: ObjectId, ref: 'User', required: true, index: true },
    plan: { type: ObjectId, ref: 'Plan', required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ['upcoming', 'active', 'frozen', 'expired', 'cancelled'],
      default: 'active',
      index: true,
    },
    amount: { type: Number, required: true, min: 0 }, // payable after discount
    discount: { type: Number, default: 0, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    frozenAt: Date,
    note: String,
    createdBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

membershipSchema.virtual('dueAmount').get(function dueAmount() {
  return Math.max(0, (this.amount || 0) - (this.paidAmount || 0));
});

membershipSchema.virtual('daysLeft').get(function daysLeft() {
  if (!this.endDate) return 0;
  return Math.max(0, Math.ceil((this.endDate - Date.now()) / 86400000));
});

module.exports = mongoose.model('Membership', membershipSchema);
