const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const expenseSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true },
    category: {
      type: String,
      enum: ['rent', 'salary', 'utilities', 'equipment', 'maintenance', 'marketing', 'other'],
      default: 'other',
    },
    amount: { type: Number, required: [true, 'Amount is required'], min: 0 },
    date: { type: Date, default: Date.now, index: true },
    note: String,
    createdBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Expense', expenseSchema);
