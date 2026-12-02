const express = require("express");
const auth = require("../middleware/auth");
const { getEntries, saveEntry } = require("../controllers/habitController");

const router = express.Router();

router.use(auth);
router.get("/", getEntries);
router.put("/:date", saveEntry);

module.exports = router;
