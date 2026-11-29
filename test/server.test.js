const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createServer } = require("node:http");
const { after, before, test } = require("node:test");
const jwt = require("jsonwebtoken");
const vercelHandler = require("../api/[...path]");
const { app } = require("../server");

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

test("serves the static application without connecting to MongoDB", async () => {
  const response = await fetch(baseUrl);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /THE LOST LEDGER/);
});

test("reports function availability without requiring MongoDB", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("Vercel function routes health requests without opening a database connection", async () => {
  const functionServer = createServer(vercelHandler);
  functionServer.listen(0, "127.0.0.1");
  await once(functionServer, "listening");
  try {
    const response = await fetch(`http://127.0.0.1:${functionServer.address().port}/api/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "ok" });
  } finally {
    await new Promise((resolve, reject) => functionServer.close(error => error ? reject(error) : resolve()));
  }
});

test("rejects API mutations without a JSON body", async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, { method: "POST" });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "A JSON request body is required." });
});

test("returns a client error for malformed JSON", async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{"
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "The JSON request body is invalid." });
});

test("strips the Bearer scheme before checking API permissions", async () => {
  const originalVerify = jwt.verify;
  let verifiedToken;
  jwt.verify = token => {
    verifiedToken = token;
    return { id: "test-user", role: "user" };
  };
  try {
    const response = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { authorization: "Bearer test-token" }
    });
    assert.equal(response.status, 403);
    assert.equal(verifiedToken, "test-token");
  } finally {
    jwt.verify = originalVerify;
  }
});
