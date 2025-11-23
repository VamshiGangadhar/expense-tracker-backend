const Savings = require("../models/Savings");

// Add a new savings transaction (deposit or withdrawal)
module.exports.addSavingsTransaction = async function (req, res) {
  try {
    const { amount, type, description, category, date } = req.body;

    const newSavingsTransaction = new Savings({
      userId: req.userId,
      amount,
      type,
      description,
      category,
      date: date || new Date(),
    });

    const savedTransaction = await newSavingsTransaction.save();
    res.status(201).json(savedTransaction);
  } catch (error) {
    console.error("Error adding savings transaction:", error);
    res.status(500).json({ error: "Error adding savings transaction" });
  }
};

// Get all savings transactions for the authenticated user
module.exports.getSavingsTransactions = async function (req, res) {
  try {
    const transactions = await Savings.find({ userId: req.userId }).sort({
      date: -1,
    });
    res.json(transactions);
  } catch (error) {
    console.error("Error fetching savings transactions:", error);
    res.status(500).json({ error: "Error fetching savings transactions" });
  }
};

// Get savings summary (total deposits, total withdrawals, balance)
module.exports.getSavingsSummary = async function (req, res) {
  try {
    const transactions = await Savings.find({ userId: req.userId });

    let totalDeposits = 0;
    let totalWithdrawals = 0;

    transactions.forEach((transaction) => {
      if (transaction.type === "deposit") {
        totalDeposits += transaction.amount;
      } else if (transaction.type === "withdrawal") {
        totalWithdrawals += transaction.amount;
      }
    });

    const balance = totalDeposits - totalWithdrawals;

    res.json({
      totalDeposits,
      totalWithdrawals,
      balance,
      transactionCount: transactions.length,
    });
  } catch (error) {
    console.error("Error fetching savings summary:", error);
    res.status(500).json({ error: "Error fetching savings summary" });
  }
};

// Get monthly savings breakdown
module.exports.getMonthlySavings = async function (req, res) {
  try {
    const transactions = await Savings.find({ userId: req.userId });

    const monthlyData = {};

    transactions.forEach((transaction) => {
      const date = new Date(transaction.date);
      const monthKey = `${date.getFullYear()}-${String(
        date.getMonth() + 1
      ).padStart(2, "0")}`;

      if (!monthlyData[monthKey]) {
        monthlyData[monthKey] = {
          month: monthKey,
          deposits: 0,
          withdrawals: 0,
          net: 0,
        };
      }

      if (transaction.type === "deposit") {
        monthlyData[monthKey].deposits += transaction.amount;
      } else {
        monthlyData[monthKey].withdrawals += transaction.amount;
      }

      monthlyData[monthKey].net =
        monthlyData[monthKey].deposits - monthlyData[monthKey].withdrawals;
    });

    const sortedMonthlyData = Object.values(monthlyData).sort((a, b) =>
      b.month.localeCompare(a.month)
    );

    res.json(sortedMonthlyData);
  } catch (error) {
    console.error("Error fetching monthly savings:", error);
    res.status(500).json({ error: "Error fetching monthly savings" });
  }
};

// Delete a savings transaction
module.exports.deleteSavingsTransaction = async function (req, res) {
  try {
    const { id } = req.params;
    const deletedTransaction = await Savings.findOneAndDelete({
      _id: id,
      userId: req.userId,
    });

    if (!deletedTransaction) {
      return res.status(404).json({ error: "Transaction not found" });
    }

    res.json({ message: "Transaction deleted successfully" });
  } catch (error) {
    console.error("Error deleting savings transaction:", error);
    res.status(500).json({ error: "Error deleting savings transaction" });
  }
};
