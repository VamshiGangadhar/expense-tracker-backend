const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const booleanSettings = ["studyMode", "workoutTrackerEnabled"];
const measurementRanges = { heightCm: [30, 300], bodyWeightKg: [10, 600] };
const settingKeys = [...booleanSettings, ...Object.keys(measurementRanges)];

function trackerSettings(user) {
  return {
    studyMode: user.studyMode === true,
    workoutTrackerEnabled: user.workoutTrackerEnabled === true,
    heightCm: user.heightCm ?? null,
    bodyWeightKg: user.bodyWeightKg ?? null,
  };
}

exports.getSettings = (req, res) => {
  res.json(trackerSettings(req.user));
};

exports.updateSettings = async (req, res) => {
  const body = req.body ?? {};
  const keys = settingKeys.filter((key) => Object.hasOwn(body, key));
  if (!keys.length || booleanSettings.some((key) => Object.hasOwn(body, key) && typeof body[key] !== "boolean")) {
    return res.status(400).json({ error: "Choose whether each setting is on or off." });
  }
  for (const [key, [min, max]] of Object.entries(measurementRanges)) {
    if (!Object.hasOwn(body, key) || body[key] === null) continue;
    if (!Number.isFinite(body[key]) || body[key] < min || body[key] > max) {
      return res.status(400).json({ error: "Enter height in centimetres and weight in kilograms." });
    }
  }

  try {
    const updates = Object.fromEntries(keys.map((key) => [key, body[key]]));
    const user = await User.findByIdAndUpdate(req.userId, { $set: updates }, { new: true, runValidators: true })
      .select(settingKeys.join(" ")).lean();
    if (!user) return res.status(401).json({ error: "Invalid token." });
    return res.json(trackerSettings(user));
  } catch (error) {
    console.error("Error saving tracker settings:", error);
    return res.status(500).json({ error: "Could not save tracker settings." });
  }
};

exports.register = async (req, res) => {
  try {
    const { username, email, password } = req.body;

    // Check if user already exists
    const existingUser = await User.findOne({
      $or: [{ username }, { email }],
    });
    if (existingUser) {
      const field = existingUser.username === username ? "Username" : "Email";
      return res.status(400).json({
        success: false,
        message: `${field} already exists`,
      });
    }

    const user = new User({ username, email, password });
    await user.save();

    const token = jwt.sign(
      { _id: user._id },
      process.env.JWT_SECRET || "your_jwt_secret"
    );

    res.status(201).json({
      success: true,
      message: "User registered successfully",
      token,
      user: {
        _id: user._id,
        username: user.username,
        email: user.email,
      },
    });
  } catch (error) {
    console.error("Registration error:", error);
    res.status(400).json({
      success: false,
      message: error.message || "Registration failed",
    });
  }
};

exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await User.findOne({ username });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({
        success: false,
        message: "Invalid username or password",
      });
    }

    const token = jwt.sign(
      { _id: user._id },
      process.env.JWT_SECRET || "your_jwt_secret"
    );

    res.json({
      success: true,
      message: "Login successful",
      token,
      user: {
        _id: user._id,
        username: user.username,
        email: user.email,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({
      success: false,
      message: error.message || "Login failed",
    });
  }
};
