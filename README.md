# Lab Booking

Lab Booking is a React and Flask project for managing laboratory equipment reservations. The React frontend provides login, equipment browsing, booking management, calendars, profiles, reporting, issue/return workflows, and staff-only administration views.

Interface transitions use Motion for React and CSS, with reduced-motion preferences respected. Student equipment details and staff fine entry use a shared, keyboard-accessible slideout drawer.

## Features

- User and staff role-based navigation
- Equipment catalog and equipment details
- Staff-managed equipment photos, specifications, safety rules, and locations
- Booking creation and management
- Weekly slot calendar
- User profile
- Staff dashboard
- Equipment issue and return tracking
- Equipment administration
- Staff reports
- Protected frontend routes
- Axios-based API client with JWT bearer-token support

## Technology stack

### Frontend

- React 19
- React Router 7
- Vite 8
- Bootstrap 5
- Axios
- Motion for React
- ESLint

### Backend

- Python
- Flask
- Flask-SQLAlchemy
- Flask-CORS
- APScheduler
- python-dotenv
- SQLAlchemy

## Requirements

- Node.js and npm
- Python 3.10 or newer

## Frontend setup

From the project root:

```powershell
npm install
npm run portals
```

This starts both portals in the same terminal. The student portal runs at `http://localhost:5173` and the staff portal at `http://localhost:5174`. Press Ctrl+C to stop both. Both use the same React codebase and Flask API. `.env.student` and `.env.staff` select the available route group; staff routes are also protected by the existing role checks.

The frontend sends API requests to the shared backend:

```text
http://localhost:5000/api
```

You can override this URL with `VITE_API_URL` in `.env.local`.

Example `.env.local`:

```text
VITE_API_URL=http://localhost:5000/api
```

## Backend setup

Configure `SECRET_KEY`, `DATABASE` (your MySQL SQLAlchemy URI), and optionally `UI` in `server/.env`.
Students may request multiple equipment items and have multiple active bookings. Pending or approved bookings can be cancelled any time before their slot starts, including on the booking date.
For password resets, booking approval/rejection notices, and due reminders, configure `SMTP_USER` and `SMTP_PASSWORD`. The SMTP host and port default to Gmail SSL (`smtp.gmail.com:465`); override them with `SMTP_HOST` and `SMTP_PORT` if needed. Set `STUDENT_PORTAL_URL` and `STAFF_PORTAL_URL` to the deployed portal origins when not running locally. Gmail accounts should use an app password.
`DUE_REMINDER_MINUTES` controls the return reminder lead time (default `1440`, or 24 hours). For items issued less than that long before their due time, the reminder is scheduled for 9:00 AM on the due date; it is skipped if that time has passed. All reminder scheduling uses Asia/Kolkata time.
Notification emails are queued transactionally and keyed uniquely in `email_outbox`. Delivery failures are logged and retained with a failed status; they are not retried automatically, preventing uncertain SMTP outcomes from generating duplicates.

```powershell
Set-Location server
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Run the SQLAlchemy-based migration from the `server` directory before starting the backend or seeding equipment. It applies existing column changes and creates the notification outbox table using the dialect configured by `DATABASE`:

```powershell
python migrate.py
```

The seeder also applies this migration before adding seed data:

```powershell
python seed.py
```

Use `python migrate.py` for both SQLite and MySQL databases. The legacy `.sql` files are reference scripts; do not run them directly against SQLite.

Start the backend from the `server` directory:

```powershell
python index.py
```

In a second PowerShell window, start the reminder and email delivery worker from `server`:

```powershell
python scheduler.py
```

Keep both processes running. The scheduler checks due reminders once per minute and drains the email outbox every 30 seconds.

## Available frontend commands

| Command | Description |
| --- | --- |
| `npm run portals` | Start both Vite portals together; Ctrl+C stops both. |
| `npm run student` | Start the student portal on port 5173. |
| `npm run staff` | Start the staff portal on port 5174. |
| `npm run dev` | Start Vite in its default student-mode development setup. |
| `npm run build` | Create a production build in `dist/`. |
| `npm run preview` | Preview the production build locally. |
| `npm run lint` | Run ESLint across the project. |

## Project structure

```text
lab-booking/
├── public/
│   ├── favicon.svg
│   └── icons.svg
├── server/
│   ├── config/
│   │   └── database.py
│   ├── models/
│   │   └── model.py
│   ├── routes/
│   │   ├── auth.py
│   │   ├── bookings.py
│   │   ├── equipment.py
│   │   ├── profile.py
│   │   └── reports.py
│   ├── utils/
│   │   └── auth.py
│   ├── .env
│   ├── index.py
│   ├── migrate.py
│   ├── migrations/
│   │   ├── 001_staff_dashboard.sql
│   │   ├── 002_issue_return_condition.sql
│   │   └── 003_catalog_requests.sql
│   ├── requirements.txt
│   └── seed.py
├── src/
│   ├── assets/
│   ├── components/
│   │   ├── Bookings.jsx
│   │   ├── Calendar.jsx
│   │   ├── Dashboard.jsx
│   │   ├── EquipmentDetails.jsx
│   │   ├── FilterBar.jsx
│   │   ├── Home.jsx
│   │   ├── Issues.jsx
│   │   ├── Login.jsx
│   │   ├── ManageEquipment.jsx
│   │   ├── Navbar.jsx
│   │   ├── Profile.jsx
│   │   ├── ProtectedRoute.jsx
│   │   └── Reports.jsx
│   ├── utils/
│   │   ├── FormUI.jsx
│   │   └── TableUI.jsx
│   ├── api.js
│   ├── App.jsx
│   ├── App.css
│   ├── index.css
│   └── main.jsx
├── .gitignore
├── eslint.config.js
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js
└── README.md
```

Generated directories such as `node_modules/`, `dist/`, and `server/.venv/` are excluded from version control.

## Security notes

- Keep database credentials and API secrets in `server/.env`.
- Do not commit real credentials, tokens, or private keys.
- Authentication tokens are stored in the browser's `localStorage`.
- Staff-only frontend routes should always be enforced again by the backend, not only by the React `ProtectedRoute` component.
