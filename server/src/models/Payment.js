const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const paymentSchema = new mongoose.Schema(
  {
    invoiceNo: { type: String, unique: true },
    member: { type: ObjectId, ref: 'User', required: true, index: true },
    membership: { type: ObjectId, ref: 'Membership' },
    plan: { type: ObjectId, ref: 'Plan' }, // used for online purchases before a membership exists
    amount: { type: Number, required: [true, 'Amount is required'], min: 1 },
    method: { type: String, enum: ['cash', 'upi', 'card', 'bank', 'razorpay'], default: 'cash' },
    status: { type: String, enum: ['pending', 'paid', 'failed'], default: 'paid', index: true },
    razorpayOrderId: { type: String, index: true },
    razorpayPaymentId: String,
    note: String,
    paidAt: { type: Date, default: Date.now, index: true },
    receivedBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

paymentSchema.pre('validate', function genInvoice() {
  if (!this.invoiceNo) {
    const d = new Date();
    this.invoiceNo = `INV-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}-${Math.floor(
      100000 + Math.random() * 900000
    )}`;
  }
});

module.exports = mongoose.model('Payment', paymentSchema);
