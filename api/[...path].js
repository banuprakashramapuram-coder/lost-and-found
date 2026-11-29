const { app, connectToDatabase } = require("../server");

module.exports = async function handler(req, res) {
  const requestPath = new URL(req.url, "http://localhost").pathname;
  if (requestPath !== "/api/health") {
    try {
      await connectToDatabase();
    } catch (error) {
      console.error("Vercel API function failed:", error.name || "Error");
      return res.status(503).json({ error: "The API is temporarily unavailable." });
    }
  }

  return app(req, res);
};
