const { google } = require("googleapis");
const User = require("../models/User");

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

const getAuthUrl = (req, res) => {
  console.log("GOOGLE_CLIENT_ID:", process.env.GOOGLE_CLIENT_ID ? "Found" : "Missing");
  console.log("GOOGLE_REDIRECT_URI:", process.env.GOOGLE_REDIRECT_URI);

  const scopes = ["https://www.googleapis.com/auth/gmail.readonly"];

  const client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );

  const url = client.generateAuthUrl({
    access_type: "offline",
    scope: scopes,
    prompt: "consent",
    state: req.userId.toString(),
    redirect_uri: process.env.GOOGLE_REDIRECT_URI,
  });

  res.json({ url });
};

const handleCallback = async (req, res) => {
  const { code, state } = req.query;
  const userId = state;

  try {
    const { tokens } = await oauth2Client.getToken({
      code,
      redirect_uri: process.env.GOOGLE_REDIRECT_URI,
    });
    
    if (tokens.refresh_token) {
      await User.findByIdAndUpdate(userId, {
        googleRefreshToken: tokens.refresh_token,
      });
      res.send("Authentication successful! You can close this window.");
    } else {
      res.send("Authentication successful, but no refresh token received. If listing fails, try again.");
    }
  } catch (error) {
    console.error("Error exchanging code for tokens:", error);
    res.status(500).json({ error: "Failed to authenticate with Google" });
  }
};

const listEmails = async (req, res) => {
  const { startDate, endDate } = req.query;

  if (!req.user.googleRefreshToken) {
    return res.status(401).json({ error: "Google account not linked. Please authenticate first." });
  }

  try {
    const client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI
    );

    client.setCredentials({
      refresh_token: req.user.googleRefreshToken,
    });

    const gmail = google.gmail({ version: "v1", auth: client });
    
    let query = "(from:uber OR from:rapido OR from:axis) ";
    if (startDate) query += `after:${startDate} `;
    if (endDate) query += `before:${endDate} `;

    const response = await gmail.users.messages.list({
      userId: "me",
      q: query.trim(),
    });

    const messages = response.data.messages || [];
    
    const detailedMessages = await Promise.all(
      messages.slice(0, 20).map(async (msg) => {
        const detail = await gmail.users.messages.get({
          userId: "me",
          id: msg.id,
        });
        
        const headers = detail.data.payload.headers;
        const subject = headers.find((h) => h.name === "Subject")?.value;
        const from = headers.find((h) => h.name === "From")?.value;
        const date = headers.find((h) => h.name === "Date")?.value;

        return {
          id: msg.id,
          threadId: msg.threadId,
          subject,
          from,
          date,
          snippet: detail.data.snippet,
        };
      })
    );

    // --- Regex-Based Extraction (Fast & Reliable) ---
    const extractedExpenses = detailedMessages.map(m => {
      const subject = m.subject.toLowerCase();
      const snippet = m.snippet.toLowerCase();
      const from = m.from.toLowerCase();
      const content = (m.subject + " " + m.snippet).toLowerCase();

      let merchant = "Unknown";
      let category = "General";

      if (from.includes("uber") || subject.includes("uber")) {
        merchant = "Uber";
        category = "Transport";
      } else if (from.includes("rapido") || subject.includes("rapido")) {
        merchant = "Rapido";
        category = "Transport";
      } else if (from.includes("axis") || subject.includes("axis")) {
        merchant = "Axis Bank";
        category = "Banking";
      }

      // Regex to find amounts: looks for currency symbols (INR, Rs, ₹) followed by numbers
      // Handles formats like: Rs. 150, INR 150.00, ₹150, etc.
      const amountRegex = /(?:INR|Rs\.?|₹)\s*([\d,]+(?:\.\d{2})?)/i;
      const amountMatch = content.match(amountRegex);
      
      let amount = 0;
      if (amountMatch) {
        // Remove commas and convert to float
        amount = parseFloat(amountMatch[1].replace(/,/g, ""));
      }

      // Only return if we found a valid merchant and an amount
      if (merchant !== "Unknown" && amount > 0) {
        return {
          merchant,
          amount,
          date: new Date(m.date).toISOString().split('T')[0],
          category,
          subject: m.subject
        };
      }
      return null;
    }).filter(exp => exp !== null);

    res.json({
      total: detailedMessages.length,
      emails: detailedMessages,
      extractedExpenses: extractedExpenses
    });
  } catch (error) {
    console.error("Error listing emails:", error);
    const errorMessage = error.message || "";
    if (errorMessage.includes("invalid_request") || errorMessage.includes("invalid_grant")) {
      return res.status(401).json({ 
        error: "Google session expired. Please re-authenticate.",
        reauthUrl: "/api/google/auth" 
      });
    }
    res.status(500).json({ error: "Failed to fetch emails from Gmail" });
  }
};

module.exports = {
  getAuthUrl,
  handleCallback,
  listEmails,
};
