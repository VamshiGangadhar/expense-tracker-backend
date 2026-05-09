const express = require("express");
const router = express.Router();
const googleController = require("../controllers/googleController");
const auth = require("../middleware/auth");

// Route to get the Google Auth URL
router.get("/auth", auth, googleController.getAuthUrl);

// Callback route for Google OAuth
router.get("/callback", googleController.handleCallback);

// Route to list emails within a date range
router.get("/emails", auth, googleController.listEmails);

module.exports = router;
