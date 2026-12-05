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
  timedSetsSeconds: { type: [Number], default: undefined },
}, { _id: false });

const plannedSetSchema = new mongoose.Schema({
  count: Number,
  weightKg: Number,
  checked: { type: Boolean, required: true },
}, { _id: false });

const plannedSlotSchema = new mongoose.Schema({
  exercise: { type: String, required: true },
  sets: [plannedSetSchema],
}, { _id: false });

const weeklyPlanSchema = new mongoose.Schema({
  id: { type: String, required: true },
  revision: { type: Number, required: true },
  completed: { type: Boolean, required: true },
  cardioMinutes: { type: Number, min: 0.01, max: 1440 },
  slots: [plannedSlotSchema],
}, { _id: false });

const workoutSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  date: { type: String, required: true },
  name: { type: String, required: true },
  durationMinutes: Number,
  bodyWeightKg: { type: Number, min: 10, max: 600 },
  notes: { type: String, default: "" },
  exercises: { type: [exerciseSchema], required: true },
  weeklyPlan: weeklyPlanSchema,
}, { timestamps: true });

workoutSchema.index({ userId: 1, date: -1, _id: -1 });

workoutSchema.index({ userId: 1, date: 1, "weeklyPlan.id": 1 }, {
  unique: true,
  partialFilterExpression: { "weeklyPlan.id": { $type: "string" } },
});

module.exports = mongoose.model("Workout", workoutSchema);
