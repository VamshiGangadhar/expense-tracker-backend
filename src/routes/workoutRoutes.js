const express = require("express");
const auth = require("../middleware/auth");
const { listWorkouts, saveWorkout } = require("../controllers/workoutController");

const { getWeek, saveDay, getRecords } = require("../controllers/weeklyWorkoutController");

const router = express.Router();
router.use(auth, (req, res, next) => {
  if (req.user.workoutTrackerEnabled !== true) {
    return res.status(403).json({ error: "Enable Workout tracker in Settings." });
  }
  return next();
});
router.get("/", listWorkouts);
router.get("/schedule/week", getWeek);
router.put("/schedule/:date", saveDay);
router.get("/records", getRecords);
router.put("/:id", saveWorkout);

module.exports = router;
