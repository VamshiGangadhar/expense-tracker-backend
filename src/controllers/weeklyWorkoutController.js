const Workout = require("../models/Workout");
const plan = require("../data/weeklyWorkoutPlan.json");

const planFields = "date bodyWeightKg weeklyPlan";
const weekDayMs = 86_400_000;

function parseDate(value) {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

function numberInRange(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max;
}

function sessionResponse(document) {
  return {
    date: document.date,
    bodyWeightKg: document.bodyWeightKg ?? null,
    ...document.weeklyPlan,
    cardioMinutes: document.weeklyPlan.cardioMinutes ?? null,
  };
}

function validateSlots(input, template) {
  if (!Array.isArray(input) || input.length !== template.slots.length) return null;
  const slots = [];
  for (const [index, target] of template.slots.entries()) {
    const slot = input[index];
    if (!slot || ![target.exercise, ...plan.catalog[target.exercise].alternatives].includes(slot.exercise) ||
        !Array.isArray(slot.sets) || slot.sets.length !== target.sets) return null;

    const sets = [];
    for (const set of slot.sets) {
      if (!set || typeof set.checked !== "boolean") return null;
      const { count = null, weightKg = null, checked } = set;
      const reps = target.unit === "reps";
      const maximum = reps ? 1000 : target.unit === "seconds" ? 7200 : 1440;
      if ((count !== null && (!numberInRange(count, 0, maximum) || (reps && !Number.isInteger(count)))) ||
          (checked && !numberInRange(count, reps ? 1 : 0.01, maximum)) ||
          (weightKg !== null && (!reps || !numberInRange(weightKg, 0, 2000)))) return null;
      sets.push({ count, weightKg, checked });
    }
    slots.push({ exercise: slot.exercise, sets });
  }
  return slots;
}

function loggedExercises(slots, template) {
  return slots.flatMap((slot, index) => {
    const sets = slot.sets.filter(({ checked }) => checked);
    if (!sets.length) return [];
    const name = plan.catalog[slot.exercise].name;
    const unit = template.slots[index].unit;
    if (unit === "reps") {
      return [{
        name, type: "strength",
        sets: sets.map(({ count, weightKg }) => ({ reps: count, weightKg: weightKg ?? 0 })),
      }];
    }
    const seconds = sets.map(({ count }) => unit === "seconds" ? count : count * 60);
    return [{
      name, type: "timed", minutes: seconds.reduce((total, value) => total + value, 0) / 60,
      distanceKm: null, timedSetsSeconds: seconds,
    }];
  });
}

exports.getWeek = async (req, res) => {
  const start = parseDate(req.query.start);
  if (!start || start.getUTCDay() !== 1) return res.status(400).json({ error: "Choose a Monday to view the week." });
  const end = new Date(start.getTime() + 6 * weekDayMs).toISOString().slice(0, 10);

  try {
    const sessions = await Workout.find({
      userId: req.userId,
      "weeklyPlan.id": plan.id,
      date: { $gte: req.query.start, $lte: end },
    }).select(planFields).lean();
    return res.json({ plan, sessions: sessions.map(sessionResponse), accountId: String(req.userId) });
  } catch {
    return res.status(500).json({ error: "Could not load your weekly workout plan." });
  }
};

exports.saveDay = async (req, res) => {
  const day = parseDate(req.params.date);
  const body = req.body ?? {};
  const { revision, completed, bodyWeightKg = null, cardioMinutes = null, slots: input } = body;
  const hasCardio = Object.hasOwn(body, "cardioMinutes");
  if (!day || !Number.isInteger(revision) || revision < 0 || typeof completed !== "boolean" ||
      (bodyWeightKg !== null && !numberInRange(bodyWeightKg, 10, 600)) ||
      (cardioMinutes !== null && !numberInRange(cardioMinutes, 0.01, 1440))) {
    return res.status(400).json({ error: "Check your workout date, progress, weigh-in, or cardio minutes." });
  }

  const template = plan.days[(day.getUTCDay() + 6) % 7];
  const slots = validateSlots(input, template);
  if (!slots) return res.status(400).json({ error: "Check the exercise, reps, time, or load." });
  const exercises = loggedExercises(slots, template);
  if (completed && !exercises.length) {
    return res.status(400).json({ error: "Check off at least one set or timed activity to finish." });
  }

  const filter = { userId: req.userId, date: req.params.date, "weeklyPlan.id": plan.id };
  try {
    await Workout.init();
    let savedCardioMinutes = cardioMinutes;
    if (!hasCardio && revision > 0) {
      const previous = await Workout.findOne({ ...filter, "weeklyPlan.revision": revision })
        .select("weeklyPlan.cardioMinutes").lean();
      savedCardioMinutes = previous?.weeklyPlan?.cardioMinutes ?? null;
    }
    if (savedCardioMinutes !== null) {
      exercises.push({ name: "Optional cardio", type: "timed", minutes: savedCardioMinutes, distanceKm: null });
    }

    let document;
    try {
      document = await Workout.findOneAndUpdate(
        { ...filter, "weeklyPlan.revision": revision },
        { $set: {
          name: template.title,
          bodyWeightKg,
          exercises,
          weeklyPlan: { id: plan.id, revision: revision + 1, completed, cardioMinutes: savedCardioMinutes, slots },
        } },
        { new: true, upsert: revision === 0, runValidators: true },
      ).select(planFields).lean();
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
    if (document) return res.json(sessionResponse(document));

    const current = await Workout.findOne(filter).select(planFields).lean();
    return res.status(409).json({
      error: "This workout changed since you opened it.",
      current: current ? sessionResponse(current) : null,
    });
  } catch {
    return res.status(500).json({ error: "Could not save workout progress. Try again." });
  }
};

exports.getRecords = async (req, res) => {
  const exercises = [
    { $match: { userId: req.userId, $or: [{ weeklyPlan: { $exists: false } }, { "weeklyPlan.completed": true }] } },
    { $unwind: "$exercises" },
  ];
  try {
    const strength = Workout.aggregate([
      ...exercises,
      { $match: { "exercises.type": "strength" } },
      { $unwind: "$exercises.sets" },
      { $sort: { "exercises.sets.weightKg": -1, "exercises.sets.reps": -1, date: 1 } },
      { $group: {
        _id: { $toLower: { $trim: { input: "$exercises.name" } } },
        name: { $first: "$exercises.name" },
        date: { $first: "$date" },
        set: { $first: "$exercises.sets" },
      } },
      { $sort: { name: 1 } },
      { $project: { _id: 0, name: 1, date: 1, set: 1 } },
    ]).allowDiskUse(true);
    // Older clients expect strength records only.
    if (req.query.timed !== "1") return res.json(await strength);

    const timed = Workout.aggregate([
      ...exercises,
      { $match: { "exercises.type": "timed" } },
      { $set: { seconds: { $ifNull: [{ $max: "$exercises.timedSetsSeconds" }, { $multiply: ["$exercises.minutes", 60] }] } } },
      { $sort: { seconds: -1, date: 1 } },
      { $group: {
        _id: { $toLower: { $trim: { input: "$exercises.name" } } },
        name: { $first: "$exercises.name" },
        date: { $first: "$date" },
        seconds: { $first: "$seconds" },
      } },
      { $sort: { name: 1 } },
      { $project: { _id: 0, name: 1, date: 1, seconds: 1 } },
    ]).allowDiskUse(true);
    return res.json((await Promise.all([strength, timed])).flat());
  } catch {
    return res.status(500).json({ error: "Could not load personal records." });
  }
};
