# Backend Setup

## 1. Configure Environment

1. Copy `env.example` to `.env` inside `backend/`.
2. Fill in the MySQL credentials (or Supabase if you prefer).
3. Set `JWT_SECRET` to a secure value.

## 2. Provision MySQL

```bash
mysql -u <user> -p < backend/db/schema.sql
```

The script creates:
- `users`, `courses`, `course_enrollments`
- `assignments`, `assignment_submissions`
- `discussions`, `discussion_replies`, `certificates`

## 3. Install & Run

```bash
cd backend
npm install
npm run dev
```

When MySQL env vars are present the API uses that database automatically. If the pool fails it falls back to Supabase (when configured) or the in-memory demo data so local development keeps working.





