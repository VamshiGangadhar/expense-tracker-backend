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

  // Re-initialize to ensure it uses the latest env values if they were loaded late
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
      // If we didn't get a refresh token, it might be because the user already authorized
      // and we didn't force consent. But since we use prompt: 'consent', we should get it.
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
    oauth2Client.setCredentials({
      refresh_token: req.user.googleRefreshToken,
    });

    const gmail = google.gmail({ version: "v1", auth: oauth2Client });
    
    // Construct query: after:YYYY/MM/DD before:YYYY/MM/DD
    let query = "(from:uber OR from:rapido OR from:axis) ";
    if (startDate) query += `after:${startDate} `;
    if (endDate) query += `before:${endDate} `;

    const response = await gmail.users.messages.list({
      userId: "me",
      q: query.trim(),
    });

    const messages = response.data.messages || [];
    
    // Fetch details for each message (limited to first 20 for performance)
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

    res.json({
      total: detailedMessages.length,
      emails: detailedMessages,
    });
  } catch (error) {
    console.error("Error listing emails:", error);
    res.status(500).json({ error: "Failed to fetch emails from Gmail" });
  }
};

module.exports = {
  getAuthUrl,
  handleCallback,
  listEmails,
};
