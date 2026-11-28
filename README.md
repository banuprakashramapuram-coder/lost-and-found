# The Lost Ledger — Campus Lost & Found Portal

A responsive, mysterious expedition / treasure-hunt themed campus lost-and-found website built for the Sai University Web Technology project.

## Included
- Responsive themed frontend with search, type/category filters, report form, sign-in/register modal and claim submission
- Express REST API with registration/login, JWT authentication, item reports, personal listings/claims and admin claim/status endpoints
- MongoDB models for users, items and claims
- Input validation and centralized error handling

## Requirements
- Node.js 18+
- MongoDB local instance or MongoDB Atlas connection string

## Run locally
1. Extract the project and open its folder in a terminal.
2. Install dependencies: `npm install`
3. Copy `.env.example` to `.env`; set `MONGODB_URI` and a long random `JWT_SECRET`.
4. Start MongoDB, then run `npm run dev` (or `npm start`).
5. Open `http://localhost:3000`.

## API routes
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/items` (supports `q`, `type`, `category`, `location`)
- `POST /api/items` (authenticated)
- `GET /api/me/items`, `GET /api/me/claims` (authenticated)
- `POST /api/items/:id/claims` (authenticated)
- `GET /api/admin/overview`, `GET /api/admin/claims`
- `PATCH /api/admin/claims/:id` with `{ "status": "approved" | "rejected" }`
- `PATCH /api/admin/items/:id/status` with `{ "status": "open" | "claimed" | "returned" }`

## Important project notes
- The clue cards shown in the initial HTML are visual sample content. Live listings load from MongoDB after the server starts.
- The admin API requires a user whose database role is `admin`. For a local demo, change that user's `role` field in MongoDB after registering. Do not expose admin credentials or use a public admin-registration route.
- Before deployment, use HTTPS, configure CORS for your deployed origin, use a strong secret, add rate limiting and stricter validation, and test all routes with Postman.
- This is a starter implementation. Complete your instructor's required dashboard screens, image upload handling, and at least eight Postman test cases before submission. Be prepared to explain and modify the code during your viva.
