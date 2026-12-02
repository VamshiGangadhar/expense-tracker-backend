const { DailyHabit, booleanHabits, gymSessions } = require("../models/DailyHabit");

const entryFields = ["date", "gym", ...booleanHabits, "note", "-_id"].join(" ");

function isCalendarDate(value) {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function getEntries(req, res) {
  const { from, to } = req.query;
  if (!isCalendarDate(from) || !isCalendarDate(to) || from > to) {
    return res.status(400).json({ error: "Choose a valid date range." });
  }

  try {
    const entries = await DailyHabit.find({ userId: req.userId, date: { $gte: from, $lte: to } })
      .select(entryFields)
      .sort({ date: -1 })
      .lean();
    res.json(entries);
  } catch (error) {
    console.error("Error loading habit check-ins:", error);
    res.status(500).json({ error: "Could not load habit check-ins." });
  }
}

async function saveEntry(req, res) {
  const { date } = req.params;
  if (!isCalendarDate(date)) {
    return res.status(400).json({ error: "Choose a valid date." });
  }

  const body = req.body ?? {};
  const gym = body.gym ?? null;
  const note = body.note ?? "";
  const answers = Object.fromEntries(booleanHabits.map((habit) => [habit, body[habit] ?? null]));

  if (gym !== null && !gymSessions.includes(gym)) {
    return res.status(400).json({ error: "Choose a valid gym session." });
  }
  if (Object.values(answers).some((answer) => answer !== null && typeof answer !== "boolean")) {
    return res.status(400).json({ error: "Choose Yes or No for each answered habit." });
  }
  if (gym === null && Object.values(answers).every((answer) => answer === null)) {
    return res.status(400).json({ error: "Answer at least one habit before saving." });
  }
  if (typeof note !== "string" || note.length > 300) {
    return res.status(400).json({ error: "Keep the note to 300 characters or fewer." });
  }

  try {
    await DailyHabit.init();
    const entry = await DailyHabit.findOneAndUpdate(
      { userId: req.userId, date },
      { $set: { gym, ...answers, note: note.trim() } },
      { new: true, upsert: true, runValidators: true }
    ).select(entryFields).lean();
    res.json(entry);
  } catch (error) {
    console.error("Error saving habit check-in:", error);
    res.status(500).json({ error: "Could not save the check-in. Try again." });
  }
}

module.exports = { getEntries, saveEntry };
