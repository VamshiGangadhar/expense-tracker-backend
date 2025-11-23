const express = require("express");
const lendingController = require("../controllers/lendingController");
const auth = require("../middleware/auth");
const router = express.Router();

// Add a new lending record
router.post("/add", auth, lendingController.addLending);

// Get all lending records
router.get("/list", auth, lendingController.getLendings);

// Update a lending record (for repayment)
router.put("/:id", auth, lendingController.updateLending);

// Get lending summary
router.get("/summary", auth, lendingController.getLendingSummary);

// Delete a lending record
router.delete("/:id", auth, lendingController.deleteLending);

module.exports = router;
