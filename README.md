# FindIt – Campus Lost-and-Found Management System

FindIt is a web application for reporting and recovering lost items on campus. Students and staff list lost and found items, the system matches them with rule-based scoring and notifies the likely owner, and a lost-and-found officer verifies ownership before recording the handover.

Term project for SWE307 Software Systems Analysis and Design (fall 2026), team **Service Seven**.

> **Status:** In development. The initial database schema, sample data, ER diagram and backend API have been implemented. Authentication, matching, claims, notifications and other planned features are still under development.

## Planned scope

Draft. The scope is fixed when the requirements analysis is finished.

1. Registration and login with three roles: user (student or staff), lost-and-found officer, administrator
2. Lost item reports: category, color, brand, location, date, description, photo
3. Found item reports; the officer checks the item into storage and prints a QR label
4. Search and filtering by category, location and date
5. Rule-based matching of lost reports and found items, with in-app notification (e-mail optional)
6. Ownership claims with distinguishing features as proof
7. Claim verification and handover, recorded by the officer with a QR scan
8. Retention handling for unclaimed items: donate, dispose or hand to the authorities
9. Dashboard for officers and administrators

Out of scope: image recognition, native mobile app, university single sign-on, SMS, multiple campuses, payments.

## Technology stack

- Backend: Python and FastAPI
- Database: MySQL
- Database design: MySQL Workbench
- API documentation and testing: Swagger UI
- Frontend: React + TypeScript (Vite, Tailwind CSS, React Router)
- Version control: Git and GitHub

For more information about the system architecture, see [Architecture Documentation](docs/architecture.md).

## Repository structure

```text
backend/
    main.py
    database.py
    schema.sql
    seed.sql
    requirements.txt
    .env.example

docs/
    architecture.md
    findit_erd.mwb
    findit_erd.png

README.md
.gitignore
```

## Database design

The FindIt database contains eight tables:

| Table | Description |
|---|---|
| users | User accounts and roles |
| categories | Item categories, retention periods and sensitivity settings |
| locations | Standard campus locations and buildings |
| items | Lost and found item reports |
| matches | Potential matches and matching scores |
| claims | Ownership claims and verification |
| handovers | Records of completed item handovers |
| notifications | In-app user notification records |

The database supports:

- Student, staff, officer and administrator roles
- Standard location IDs
- Predefined item colors
- Brand information
- Storage and shelf locations
- Unique QR identifiers
- Category-based retention periods
- Sensitive category identification
- Disposal outcomes for unclaimed items

Student and staff are stored as separate database roles but belong to the same user role group in the planned application.

The database ER diagram is available in the `docs/` folder.

## Getting started

### Prerequisites

Make sure the following tools are installed:

- Python 3.10 or newer
- MySQL Server 8.0 or newer
- MySQL Workbench
- Git

### 1. Clone the repository

Open a terminal and run:

```bash
git clone https://github.com/hakanstarlord/findit-campus-lost-and-found.git
cd findit-campus-lost-and-found
```

### 2. Create a virtual environment

Open the backend folder:

```powershell
cd backend
```

Create a Python virtual environment:

```powershell
python -m venv .venv
```

Activate it on Windows PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
```

For macOS or Linux:

```bash
source .venv/bin/activate
```

### 3. Install dependencies

Run the following command from the backend folder:

```bash
python -m pip install -r requirements.txt
```

The required Python packages are:

- fastapi
- uvicorn
- mysql-connector-python
- python-dotenv

### 4. Create the database

Open MySQL Workbench and connect to your local MySQL server using an administrator account.

Open and execute the following SQL files in order:

1. `backend/schema.sql`
2. `backend/seed.sql`

The schema file creates the `findit_db` database and its eight tables.

The seed file inserts sample categories, locations, users and lost and found items.

#### Resetting an older development database

If you already have an older version of the FindIt database, running `schema.sql` alone does not automatically update existing tables.

For a local development database that does not contain important data, run the following command in MySQL Workbench:

```sql
DROP DATABASE IF EXISTS findit_db;
```

Then execute the following files again in order:

1. `backend/schema.sql`
2. `backend/seed.sql`

**Warning:** Dropping the database permanently deletes all existing tables and data. Back up any important data before running this command. If existing data must be preserved, use a database migration instead.

### 5. Create a MySQL user

Run the following SQL commands in MySQL Workbench:

```sql
CREATE USER IF NOT EXISTS 'findit_user'@'localhost'
IDENTIFIED BY 'YOUR_LOCAL_PASSWORD';

GRANT SELECT, INSERT, UPDATE, DELETE
ON findit_db.*
TO 'findit_user'@'localhost';
```

Replace `YOUR_LOCAL_PASSWORD` with a password of your choice before executing the commands.

If the database user already exists, use its existing password.

### 6. Configure environment variables

Create a `.env` file inside the backend folder using `.env.example` as a template.

For Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

For macOS or Linux:

```bash
cp .env.example .env
```

If a `.env` file already exists, edit it instead of replacing it.

The configuration should contain:

```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=findit_user
DB_PASSWORD=
DB_NAME=findit_db
```

Enter your own MySQL user password in the `DB_PASSWORD` field.

The `.env` file contains local database credentials and must not be committed to GitHub.

### 7. Test the database connection

From the backend folder, run:

```bash
python database.py
```

If the configuration is correct, the following message should appear:

```text
Database connection successful!
```

### 8. Start the backend

Make sure the virtual environment is active and the MySQL server is running.

From the backend folder, run:

```bash
python -m uvicorn main:app --reload
```

The backend will be available at:

http://127.0.0.1:8000

Swagger API documentation:

http://127.0.0.1:8000/docs

## Available API endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | Check backend status |
| GET | `/categories` | List all categories |
| GET | `/locations` | List all locations |
| GET | `/items` | List item reports |
| GET | `/items/{item_id}` | Get an item by ID |
| POST | `/items` | Create a lost or found item report |

### Example item request

Use the `POST /items` endpoint in Swagger UI to create a sample item.

```json
{
  "user_id": 1,
  "category_id": 1,
  "location_id": 1,
  "title": "Blue Headphones",
  "description": "I lost my headphones in the library.",
  "item_type": "lost",
  "color": "Blue",
  "brand": "Sony",
  "event_date": "2026-11-28",
  "image_url": null
}
```

Make sure the user, category and location IDs exist in your local database.

A successful request returns HTTP status code `201 Created`.

## Frontend integration

CORS is configured to allow requests from the following React development server origins:

```text
http://localhost:5173
http://127.0.0.1:5173
```

Both origins are included because browsers treat localhost and 127.0.0.1 as different origins.

The frontend can use the following backend API base URL:

```text
http://127.0.0.1:8000
```

The frontend can retrieve categories and locations from the corresponding API endpoints and use them in item reporting forms.

## Development notes

- Locations are stored using location IDs instead of free-text values.
- Colors are restricted to a predefined list to support consistent matching.
- Brand information can be used by the matching module.
- Found items receive a unique QR identifier.
- The retention date is calculated using the category retention period and the reported found date.
- For categories marked as sensitive, the item title is replaced with the category name, while the description, brand and image URL are hidden from all clients of the public item endpoints because authentication and role-based authorization are not implemented yet.
- Storage locations and disposal outcomes are supported by the database.
- Sample users are for development and testing only.
- The default retention period is currently 30 days as a temporary development value.
- Final retention periods and campus building names will be determined based on the relevant guidelines and the stakeholder interview.

QR image generation, QR scanning, authentication, role-based authorization, storage management and disposal workflows are not implemented yet.

The current API is intended for local development and testing, not production use.

## How we work

- `main` always holds a version that runs. Do not commit directly to `main`.
- One branch per task, named `<area>/<short-description>`, for example `backend/claim-api` or `frontend/report-form`.
- Open a pull request when the task is ready and ask a teammate to look at it before it is merged.
- Write commit messages that say what changed and why.
- Never commit passwords, API keys or `.env` files.
- If an AI tool helped with a change, say so in the pull request description. The project report lists every use of AI.

## Milestones

| Date | Milestone |
|---|---|
| 28 Nov 2026 | Project skeleton, development environment and database schema |
| 2 Dec 2026 | Login, lost and found reports, search and matching |
| 4 Dec 2026 | Feature freeze: claims, handover, notifications, retention and dashboard |
| 5 Dec 2026 | System testing and bug fixing |
| 6 Dec 2026 | Submission |

## Team

Service Seven has seven members in these roles: project manager, business analyst, QA / test engineer, system architect, back-end developer, front-end developer and UX/UI designer, value / finance analyst.

## Authentication and Authorization

The backend uses Argon2 password hashing, JWT access
tokens and role-based access control (RBAC).

### Environment Variables

Add the following variables to backend/.env:

```env
JWT_SECRET_KEY=your_generated_secret_key
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60
```

Generate a secure secret key using:

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

Never commit the actual .env file.

### Authentication Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | /auth/register | Register a student or staff user |
| POST | /auth/login | Authenticate and receive a JWT token |
| GET | /auth/me | Retrieve authenticated user information |
| GET | /officer/access | Test officer access |
| GET | /admin/access | Test administrator access |

### Authorization

Protected endpoints require a valid Bearer token.

Public registration is restricted to student and staff roles.
Officer and administrator accounts must be provisioned separately.

### Authentication Testing

- Password hashing and verification
- Successful registration
- Duplicate email rejection
- Successful login
- Invalid password rejection
- JWT token generation and validation
- Unauthorized access rejection
- Role-based access control

## Ownership Claim Management

The backend supports ownership claims for found items.

### Claim Endpoints

| Method | Endpoint | Access |
|--------|----------|--------|
| POST | /claims | Authenticated users |
| GET | /claims/me | Authenticated users |
| GET | /claims | Officer, Admin |
| GET | /claims/{claim_id} | Claim owner, Officer, Admin |
| PATCH | /claims/{claim_id}/verify | Officer, Admin |

### Business Rules

- Claims can only be submitted for found items.
- Users cannot claim their own item reports.
- Duplicate active claims are prevented.
- New claims have a pending status.
- Officers and administrators can approve or reject claims.
- Approved claims update the item status to claimed.
- Other pending claims for the same item are automatically rejected.
- Reviewed claims cannot be reviewed again.
- Database transactions and row locking protect claim operations.

### Testing

The following tests were successfully completed using Swagger UI:

- JWT authentication
- Claim creation (201)
- Duplicate claim prevention (409)
- Personal claim listing (200)
- Claim detail retrieval (200)
- Unauthorized claim listing prevention (403)
- Unauthorized claim verification prevention (403)
- Officer claim listing (200)
- Claim approval (200)
- Item status update to claimed
- Repeated claim verification prevention (409)
- Expired token handling (401)

Rejection and concurrent claim operations require further testing.
