const mongoose = require("mongoose");

const gymSessions = ["no", "morning", "evening", "both"];
const booleanHabits = ["breakfast", "sweets", "junkFood", "overspent", "reading", "skillDevelopment"];

const dailyHabitSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    date: { type: String, required: true },
    gym: { type: String, enum: gymSessions, default: null },
    ...Object.fromEntries(booleanHabits.map((habit) => [habit, { type: Boolean, default: null }])),
    note: { type: String, default: "", maxlength: 300 },
  },
  { timestamps: true }
);

dailyHabitSchema.index({ userId: 1, date: 1 }, { unique: true });

module.exports = {
  DailyHabit: mongoose.model("DailyHabit", dailyHabitSchema),
  booleanHabits,
  gymSessions,
};
