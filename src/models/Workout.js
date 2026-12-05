const mongoose = require("mongoose");

const setSchema = new mongoose.Schema({
  reps: { type: Number, required: true },
  weightKg: { type: Number, required: true },
}, { _id: false });

const exerciseSchema = new mongoose.Schema({
  name: { type: String, required: true },
  type: { type: String, enum: ["strength", "timed"], required: true },
  sets: { type: [setSchema], default: undefined },
  minutes: Number,
  distanceKm: Number,
}, { _id: false });

const workoutSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  date: { type: String, required: true },
  name: { type: String, required: true },
  durationMinutes: Number,
  bodyWeightKg: { type: Number, min: 10, max: 600 },
  notes: { type: String, default: "" },
  exercises: { type: [exerciseSchema], required: true },
}, { timestamps: true });

workoutSchema.index({ userId: 1, date: -1, _id: -1 });

module.exports = mongoose.model("Workout", workoutSchema);
