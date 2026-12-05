const express = require("express");
const auth = require("../middleware/auth");
const { analyze, listMeals, saveMeal } = require("../controllers/dietController");

const router = express.Router();
router.use(auth);
router.get("/", listMeals);
router.post("/", express.json({ limit: "32kb" }), saveMeal);
router.post("/analyze", express.json({ limit: "2mb" }), analyze);
router.use((error, req, res, next) => {
  if (error.type === "entity.too.large") return res.status(413).json({ error: "Choose a smaller photo or meal." });
  if (error.type === "entity.parse.failed") return res.status(400).json({ error: "Could not read the request." });
  return next(error);
});

module.exports = router;
