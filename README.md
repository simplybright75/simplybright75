# SimplyBright portfolio

Public site plus a private admin at `/admin`. Netlify serves static files and one function
(`netlify/functions/app.mjs`) that renders pages and runs the API. Neon holds the data,
login and images. There is no frontend build step.

## Deploy
1. Push this folder to a GitHub repository.
2. In Netlify: Add new project > Import an existing project > pick the repository > Deploy.
3. Add the variables from `.env.example` in Netlify, then Deploys > Trigger deploy.
4. In Neon > Auth > Configuration > Domains, add your site address (https://your-site.netlify.app).
5. In Neon > Auth > Users, create a user with your ADMIN_EMAIL (no password needed).
6. Open `/admin` > "First time or forgot password" > follow the emailed link.

The first page visit creates the tables and loads the starter content. Sign up is disabled.

## Database
`db/schema.sql` is the schema. `npm run seed` regenerates `db/seed.sql` and `server/setup-sql.mjs`.
Setup only runs on an empty database. Later schema changes: run the SQL in Neon's SQL editor.
The app uses Neon's HTTP driver, so no direct connection string is needed.

## Security
- Every `/api/admin/*` call checks the session with Neon Auth and the `admin_users` table.
- HttpOnly, SameSite=Strict cookie. Cross-origin writes are rejected. Login, reset and contact are rate limited.
- The database is reached only from the function, so row-level security is not used.
- Uploads are checked by file signature (JPG, PNG, WebP, AVIF only). No SVG uploads.
- Multi-factor login is not included.

## Local testing
    DATABASE_URL=postgres://postgres@localhost:5432/sb npm run dev
Uses a local Postgres, a fake login (`test-password-123`) and a local image folder.

## Before sharing
The projects, figures, testimonials and notes are invented starter content. Replace them in the
admin, or unpublish what you have not replaced.
