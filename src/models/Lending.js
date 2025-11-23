const mongoose = require("mongoose");

// Define the Lending schema
const lendingSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    borrowerName: {
      type: String,
      required: true,
    },
    amount: {
      type: Number,
      required: true,
    },
    purpose: {
      type: String,
      default: "Personal loan",
    },
    lendDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    expectedReturnDate: {
      type: Date,
    },
    status: {
      type: String,
      enum: ["pending", "partially_returned", "fully_returned"],
      default: "pending",
    },
    returnedAmount: {
      type: Number,
      default: 0,
    },
    notes: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

// Create the model
const Lending = mongoose.model("Lending", lendingSchema);

module.exports = Lending;
