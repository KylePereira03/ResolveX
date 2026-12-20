<div align="center">

# ResolveX

**Complaint management for colleges.**
Students raise issues. Departments resolve them. Everything is tracked.

[![Live Demo](https://img.shields.io/badge/Live_Demo-Visit-2ea44f?style=flat-square)](https://resolvex-kbu5.onrender.com/)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express_5-000000?style=flat-square&logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![License](https://img.shields.io/badge/License-ISC-blue?style=flat-square)

</div>

<br>

<!--
Add screenshots here once available:

<p align="center">
  <img src="docs/screenshots/student-dashboard.png" width="48%" alt="Student dashboard">
  <img src="docs/screenshots/admin-complaint.png" width="48%" alt="Admin complaint view">
</p>
-->

## Overview

ResolveX replaces scattered emails and notice-board requests with a single, structured workflow. Students submit complaints under a category and follow them to resolution. Admins handle only the complaints that belong to their department, respond, and update status, and every change is recorded in an audit history.

```mermaid
flowchart LR
    A[Submitted] --> B[Under Review] --> C[In Progress] --> D[Resolved]
```

## Live Demo

**[`https://resolvex-kbu5.onrender.com/`](https://resolvex-kbu5.onrender.com/)**

| Role | Sign in at | Email | Password |
| --- | --- | --- | --- |
| Student | `/login` | `demo.student@college.edu` | `VE6fz-qxCFm-8JczA$19` |
| Hostel admin | `/admin/login` | `demo.hostel@college.edu` | `NB3HU-d6GGk-LyHDv%61` |

> Shared demo accounts with sample data only. Please don't upload personal information. Data may be reset periodically.

**Suggested walkthrough:** submit a complaint as the student, respond to it as the department admin, then return to the student account to see the update. Finish with the super admin to view all departments and manage admins.

## Features

| Feature | Student | Department admin | Super admin |
| --- | :---: | :---: | :---: |
| **Submit complaints**<br>Category, description, and an optional attachment (JPG, PNG, PDF, Word; 5 MB max) | ✓ | | |
| **Track status**<br>Submitted, Under Review, In Progress, Resolved | ✓ | ✓ | ✓ |
| **Personal dashboard**<br>Status counts and recent complaints | ✓ | ✓ | ✓ |
| **Comment threads**<br>Two-way discussion on every complaint | ✓ | ✓ | ✓ |
| **Attachment downloads**<br>Restricted to the owner and authorized admins | ✓ | ✓ | ✓ |
| **Search and filter**<br>By title, status, and category, 25 per page | | ✓ | ✓ |
| **Respond and update status**<br>Written response with each status change | | ✓ | ✓ |
| **Audit history**<br>Every change logged with author, time, and comment | | ✓ | ✓ |
| **Cross-department access**<br>View and manage complaints in every category | | | ✓ |
| **Admin management**<br>Create department admins and review admin accounts | | | ✓ |

**Scope:** students see only their own complaints. Department admins see only complaints in their assigned category, so their department must match a category name (an admin assigned to "Hostel" handles Hostel complaints only). Super admins see everything.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Server | Node.js, Express 5 |
| Database | PostgreSQL (`pg`), sessions stored via `connect-pg-simple` |
| Views | EJS, plain CSS, Lucide icons |
| Auth and security | bcrypt, CSRF tokens, `express-rate-limit` |
| Uploads | multer |

## Getting Started

**Prerequisites:** Node.js (LTS) and PostgreSQL.

```bash
git clone https://github.com/KylePereira03/ResolveX.git
cd ResolveX
npm install
```

**1. Create the database**

```bash
createdb resolvex
psql -d resolvex -f database/schema.sql
```

**2. Seed categories and the super admin**

The seed creates `admin@college.edu` with a pre-hashed password. Generate your own hash, paste it into the `password_hash` value in `database/seed.sql`, then seed:

```bash
node -e "require('bcrypt').hash('YourStrongPassword', 10).then(console.log)"
psql -d resolvex -f database/seed.sql
```

**3. Configure the environment**

Create a `.env` file in the project root:

```env
PORT=3000
SESSION_SECRET=replace-with-a-long-random-string

DB_HOST=localhost
DB_PORT=5432
DB_NAME=resolvex
DB_USER=postgres
DB_PASSWORD=your-db-password
```

| Variable | Required | Description |
| --- | :---: | --- |
| `SESSION_SECRET` | Yes | Secret used to sign session cookies |
| `PORT` | No | Port to listen on (default `3000`) |
| `DATABASE_URL` | No | Connection string. Replaces the `DB_*` variables and connects over SSL |
| `DB_*` | Without `DATABASE_URL` | Host, port, name, user, and password for Postgres |

For a local Postgres without SSL, use the `DB_*` variables. The session table is created automatically on first run.

**4. Run**

```bash
npm start        # production
npm run dev      # development with auto-restart
```

The app is served at `http://localhost:3000`.

## Project Structure

```
app.js              Application setup and routing
db.js               Database pool and transaction helper
database/           schema.sql, seed.sql
middleware/         auth, csrf, rateLimit, upload
routes/             auth, student, admin
utils/              Validation, session, and attachment helpers
views/              EJS templates (admin, student, auth, partials)
public/             Static assets
uploads/            Uploaded files (git-ignored)
```

## Security

| Area | Measure |
| --- | --- |
| Passwords | bcrypt hashing, 72-byte limit enforced |
| CSRF | Per-session token required on every state-changing request |
| Brute force | 10 failed logins per 15 minutes per IP |
| Sessions | Regenerated on login, `httpOnly` cookies, 8-hour lifetime |
| Uploads | Random filenames, type filtering, 5 MB limit, owner or authorized-admin access only |
| Database | Parameterized queries; transactions for multi-step writes |

For production, serve over HTTPS and set the session cookie's `secure` flag.

## License

Released under the ISC License.