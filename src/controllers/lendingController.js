const Lending = require("../models/Lending");

// Add a new lending record
module.exports.addLending = async function (req, res) {
  try {
    const {
      borrowerName,
      amount,
      purpose,
      lendDate,
      expectedReturnDate,
      notes,
    } = req.body;

    const newLending = new Lending({
      userId: req.userId,
      borrowerName,
      amount,
      purpose,
      lendDate: lendDate || new Date(),
      expectedReturnDate,
      notes,
    });

    const savedLending = await newLending.save();
    res.status(201).json(savedLending);
  } catch (error) {
    console.error("Error adding lending record:", error);
    res.status(500).json({ error: "Error adding lending record" });
  }
};

// Get all lending records for the authenticated user
module.exports.getLendings = async function (req, res) {
  try {
    const lendings = await Lending.find({ userId: req.userId }).sort({
      lendDate: -1,
    });
    res.json(lendings);
  } catch (error) {
    console.error("Error fetching lending records:", error);
    res.status(500).json({ error: "Error fetching lending records" });
  }
};

// Update lending record (for partial or full repayment)
module.exports.updateLending = async function (req, res) {
  try {
    const { id } = req.params;
    const { returnedAmount, notes } = req.body;

    const lending = await Lending.findOne({ _id: id, userId: req.userId });

    if (!lending) {
      return res.status(404).json({ error: "Lending record not found" });
    }

    lending.returnedAmount = returnedAmount;

    // Update status based on returned amount
    if (returnedAmount >= lending.amount) {
      lending.status = "fully_returned";
    } else if (returnedAmount > 0) {
      lending.status = "partially_returned";
    } else {
      lending.status = "pending";
    }

    if (notes) {
      lending.notes = notes;
    }

    const updatedLending = await lending.save();
    res.json(updatedLending);
  } catch (error) {
    console.error("Error updating lending record:", error);
    res.status(500).json({ error: "Error updating lending record" });
  }
};

// Get lending summary
module.exports.getLendingSummary = async function (req, res) {
  try {
    const lendings = await Lending.find({ userId: req.userId });

    let totalLent = 0;
    let totalReturned = 0;
    let pendingAmount = 0;

    lendings.forEach((lending) => {
      totalLent += lending.amount;
      totalReturned += lending.returnedAmount;
    });

    pendingAmount = totalLent - totalReturned;

    const statusCounts = {
      pending: lendings.filter((l) => l.status === "pending").length,
      partially_returned: lendings.filter(
        (l) => l.status === "partially_returned"
      ).length,
      fully_returned: lendings.filter((l) => l.status === "fully_returned")
        .length,
    };

    res.json({
      totalLent,
      totalReturned,
      pendingAmount,
      statusCounts,
      totalRecords: lendings.length,
    });
  } catch (error) {
    console.error("Error fetching lending summary:", error);
    res.status(500).json({ error: "Error fetching lending summary" });
  }
};

// Delete a lending record
module.exports.deleteLending = async function (req, res) {
  try {
    const { id } = req.params;
    const deletedLending = await Lending.findOneAndDelete({
      _id: id,
      userId: req.userId,
    });

    if (!deletedLending) {
      return res.status(404).json({ error: "Lending record not found" });
    }

    res.json({ message: "Lending record deleted successfully" });
  } catch (error) {
    console.error("Error deleting lending record:", error);
    res.status(500).json({ error: "Error deleting lending record" });
  }
};
