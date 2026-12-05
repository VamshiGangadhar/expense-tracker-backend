const mongoose = require("mongoose");

const nutritionFields = {
  calories: 10000,
  protein: 1000,
  carbs: 1000,
  fat: 1000,
};

const mealItem = new mongoose.Schema({
  name: { type: String, required: true, maxlength: 100 },
  portion: { type: String, required: true, maxlength: 80 },
  ...Object.fromEntries(Object.entries(nutritionFields).map(([key, max]) => [
    key, { type: Number, required: true, min: 0, max },
  ])),
}, { _id: false });

const dietMealSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  requestId: { type: String, required: true },
  date: { type: String, required: true },
  items: { type: [mealItem], required: true },
}, { timestamps: true });

dietMealSchema.index({ userId: 1, requestId: 1 }, { unique: true });
dietMealSchema.index({ userId: 1, date: 1, createdAt: -1 });

const analysisUsage = new mongoose.Schema({
  _id: String,
  count: Number,
  expiresAt: { type: Date, expires: 0 },
}, { versionKey: false });

module.exports = {
  DietMeal: mongoose.model("DietMeal", dietMealSchema),
  DietAnalysisUsage: mongoose.model("DietAnalysisUsage", analysisUsage),
  nutritionFields,
};
