const serverless = require("serverless-http");
const { app, connectToDatabase } = require("../../server");

const expressHandler = serverless(app, { basePath: "/.netlify/functions/api" });

exports.handler = async (event, context) => {
  context.callbackWaitsForEmptyEventLoop = false;
  try {
    await connectToDatabase();
    return await expressHandler(event, context);
  } catch (error) {
    console.error("Netlify API function failed:", error.name || "Error");
    return {
      statusCode: 503,
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ error: "The API is temporarily unavailable." })
    };
  }
};
