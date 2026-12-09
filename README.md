# Pulseworks AI — Backend

Express + MongoDB + Socket.IO backend for Pulseworks AI.

## Prerequisites

- Node.js (v18+ recommended)
- MongoDB instance (local or Atlas)

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure environment variables in `.env` (already present in `backend/.env`).

3. Start the server:
   - Development (watch mode):
     ```bash
     npm run dev
     ```
   - Production:
     ```bash
     npm start
     ```

## Testing

Run the Jest + Supertest API test suite:
```bash
npx jest tests/api.test.js
```

## API Routes

- `GET /api/health` — Health check
- `/api/auth` — Authentication (`register`, `login`, `logout`, `me`)
- `/api/users` — User management
- `/api/tasks` — Task CRUD, assignment, and attachments
- `/api/ai` — AI task summarization
- `/api/notifications` — User notifications
- `/api/chat` — Team chat
