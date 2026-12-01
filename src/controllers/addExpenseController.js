const Expense = require("../models/Expenses");

const withoutRepayment = {
  isRepaid: { $ne: true },
  repaidAmount: { $not: { $gt: 0 } },
};

function isExpenseId(value) {
  return value.length === 24 && /^[a-fA-F0-9]+$/.test(value);
}

module.exports.addExpense = async function (req, res) {
  try {
    const { description, amount, category, date, paymentMethod } = req.body;

    // Create a new expense with user ID
    const newExpense = new Expense({
      description,
      amount,
      category,
      date,
      paymentMethod: paymentMethod || "self",
      userId: req.userId, // From auth middleware
    });

    // Save the expense to the database
    const savedExpense = await newExpense.save();
    res.status(201).json(savedExpense);
  } catch (error) {
    res.status(500).json({ error: "Error adding expense" });
  }
};

module.exports.getExpenses = async function (req, res) {
  try {
    // Only get expenses for the authenticated user
    const expenses = await Expense.find({ userId: req.userId });
    res.json(expenses);
  } catch (error) {
    console.error("Error fetching expenses:", error);
    res.status(500).json({ error: "Error fetching expenses" });
  }
};

module.exports.updateExpense = async function (req, res) {
  const { expenseId } = req.params;
  if (!isExpenseId(expenseId)) {
    return res.status(400).json({ error: "Invalid expense ID." });
  }

  const body = req.body;
  const changes = {};
  for (const [field, value] of Object.entries(body || {})) {
    switch (field) {
      case "description":
      case "category":
      case "paymentMethod":
        if (typeof value !== "string" || !value.trim()) {
          return res.status(400).json({ error: `Enter a valid ${field === "paymentMethod" ? "payment method" : field}.` });
        }
        changes[field] = value.trim();
        break;
      case "amount":
        if (!Number.isFinite(value)) {
          return res.status(400).json({ error: "Enter a valid amount." });
        }
        changes.amount = value;
        break;
      case "date": {
        if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
          return res.status(400).json({ error: "Enter a valid date." });
        }
        const date = new Date(value);
        if (!Number.isFinite(date.getTime()) || !date.toISOString().startsWith(value)) {
          return res.status(400).json({ error: "Enter a valid date." });
        }
        changes.date = date;
        break;
      }
      default:
        return res.status(400).json({ error: "This expense field cannot be edited." });
    }
  }

  if (Object.keys(changes).length === 0) {
    return res.status(400).json({ error: "No expense changes were provided." });
  }

  const owner = { _id: expenseId, userId: req.userId };
  const changesRepaymentTerms = "amount" in changes || "paymentMethod" in changes;
  const filter = changesRepaymentTerms
    ? { ...owner, ...withoutRepayment }
    : owner;

  try {
    const expense = await Expense.findOneAndUpdate(filter, { $set: changes }, { new: true, runValidators: true });
    if (expense) return res.json(expense);
    if (changesRepaymentTerms && await Expense.exists(owner)) {
      return res.status(409).json({ error: "Undo the repayment before changing the amount or payment method." });
    }
    return res.status(404).json({ error: "Expense not found." });
  } catch (error) {
    console.error("Error updating expense:", error);
    return res.status(500).json({ error: "Could not update the expense." });
  }
};

module.exports.deleteExpense = async function (req, res) {
  const { expenseId } = req.params;
  if (!isExpenseId(expenseId)) {
    return res.status(400).json({ error: "Invalid expense ID." });
  }

  const owner = { _id: expenseId, userId: req.userId };
  try {
    const { deletedCount } = await Expense.deleteOne({ ...owner, ...withoutRepayment });
    if (deletedCount > 0) return res.sendStatus(204);
    if (await Expense.exists(owner)) {
      return res.status(409).json({ error: "Undo the repayment before deleting this expense." });
    }
    return res.status(404).json({ error: "Expense not found." });
  } catch (error) {
    console.error("Error deleting expense:", error);
    return res.status(500).json({ error: "Could not delete the expense." });
  }
};

module.exports.testGet = async function (req, res) {
  try {
    res.status(200).json({ message: "Test GET endpoint is working!" });
  } catch (error) {
    res.status(500).json({ error: "Error on test GET endpoint" });
  }
};
