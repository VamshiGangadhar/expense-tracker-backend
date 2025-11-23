const express = require("express");
const savingsController = require("../controllers/savingsController");
const auth = require("../middleware/auth");
const router = express.Router();

// Add a savings transaction (deposit or withdrawal)
router.post("/add", auth, savingsController.addSavingsTransaction);

// Get all savings transactions
router.get("/transactions", auth, savingsController.getSavingsTransactions);

// Get savings summary
router.get("/summary", auth, savingsController.getSavingsSummary);

// Get monthly savings breakdown
router.get("/monthly", auth, savingsController.getMonthlySavings);

// Delete a savings transaction
router.delete("/:id", auth, savingsController.deleteSavingsTransaction);

module.exports = router;
