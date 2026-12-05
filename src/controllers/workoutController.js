const Workout = require("../models/Workout");

const idPattern = /^[a-f0-9]{24}$/;
const pageSize = 30;
const fields = "date name durationMinutes bodyWeightKg notes exercises weeklyPlan.id";

function isCalendarDate(value) {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isWithin(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max;
}

function validateExercise(exercise) {
  const name = typeof exercise?.name === "string" ? exercise.name.trim() : "";
  if (!name || name.length > 80) return null;

  if (exercise.type === "timed") {
    const { minutes, distanceKm = null } = exercise;
    if (!isWithin(minutes, 0.01, 1440) || (distanceKm !== null && !isWithin(distanceKm, 0.01, 1000))) return null;
    return { name, type: "timed", minutes, distanceKm };
  }

  if (exercise.type !== "strength" || !Array.isArray(exercise.sets) ||
      !exercise.sets.length || exercise.sets.length > 30) return null;
  const sets = [];
  for (const set of exercise.sets) {
    if (!Number.isInteger(set?.reps) || !isWithin(set.reps, 1, 1000) ||
        !isWithin(set.weightKg, 0, 2000)) return null;
    sets.push({ reps: set.reps, weightKg: set.weightKg });
  }
  return { name, type: "strength", sets };
}

exports.listWorkouts = async (req, res) => {
  const { before } = req.query;
  const filter = { userId: req.userId };
  const historyVisibility = req.query.includePlan === "1"
    ? { $or: [{ weeklyPlan: { $exists: false } }, { "weeklyPlan.completed": true }] }
    : { weeklyPlan: { $exists: false } };
  if (before !== undefined) {
    const [date, id, extra] = typeof before === "string" ? before.split(",") : [];
    if (!isCalendarDate(date) || typeof id !== "string" || !idPattern.test(id) || extra !== undefined) {
      return res.status(400).json({ error: "Invalid workout history page." });
    }
    filter.$or = [{ date: { $lt: date } }, { date, _id: { $lt: id } }];
  }

  try {
    const results = await Workout.find({ $and: [filter, historyVisibility] }).select(fields)
      .sort({ date: -1, _id: -1 }).limit(pageSize + 1).lean();
    const workouts = results.slice(0, pageSize);
    const last = workouts.at(-1);
    const nextBefore = results.length > pageSize ? `${last.date},${last._id}` : null;
    return res.json({ workouts, nextBefore });
  } catch {
    return res.status(500).json({ error: "Could not load your workouts." });
  }
};

exports.saveWorkout = async (req, res) => {
  const { id } = req.params;
  const body = req.body ?? {};
  const { date, name, durationMinutes = null, notes = "", exercises, bodyWeightKg } = body;
  const hasBodyWeight = Object.hasOwn(body, "bodyWeightKg");
  if (!idPattern.test(id) || !isCalendarDate(date) || typeof name !== "string" ||
      !name.trim() || name.length > 80 || typeof notes !== "string" || notes.length > 600 ||
      (durationMinutes !== null && !isWithin(durationMinutes, 1, 1440))) {
    return res.status(400).json({ error: "Check the workout date, name, duration and notes." });
  }
  if (hasBodyWeight && bodyWeightKg !== null && !isWithin(bodyWeightKg, 10, 600)) {
    return res.status(400).json({ error: "Enter a valid body weight in kilograms." });
  }
  if (!Array.isArray(exercises) || !exercises.length || exercises.length > 30) {
    return res.status(400).json({ error: "Add between 1 and 30 exercises." });
  }
  const entries = exercises.map(validateExercise);
  if (entries.includes(null)) {
    return res.status(400).json({ error: "Check each exercise name, set or time." });
  }

  try {
    const updates = { date, name: name.trim(), durationMinutes, notes: notes.trim(), exercises: entries };
    if (hasBodyWeight) updates.bodyWeightKg = bodyWeightKg;
    const workout = await Workout.findOneAndUpdate(
      { _id: id, userId: req.userId, weeklyPlan: { $exists: false } },
      { $set: updates },
      { new: true, upsert: true, runValidators: true },
    ).select(fields).lean();
    return res.json(workout);
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: "Could not save this workout ID. Try again." });
    return res.status(500).json({ error: "Could not save the workout. Try again." });
  }
};
