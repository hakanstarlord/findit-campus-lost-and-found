# FindIt – Campus Lost-and-Found Management System

FindIt is a web application for reporting and recovering lost items on campus. Students and staff list lost and found items, the system matches them with rule-based scoring and notifies the likely owner, and a lost-and-found officer verifies ownership before recording the handover.

Term project for SWE307 Software Systems Analysis and Design (fall 2026), team **Service Seven**.

> **Status:** Completed for the course submission (6 December 2026). All in-scope functions are implemented: registration and login with roles, lost and found item reports with photos, search and filters, rule-based matching with in-app notifications, ownership claims and officer verification, QR-based handover, retention and disposal of unclaimed items, the officer dashboard and the administrator settings. The project report, slides and video are submitted separately.

## Scope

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
    security.py
    matching.py
    notifications.py
    item_state.py
    test_item_state.py
    test_items_api.py
    test_claims_handover_api.py
    test_matching.py
    test_matching_notifications.py
    test_retention_dashboard_admin.py
    schema.sql
    seed.sql
    requirements.txt
    .env.example

frontend/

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

Student and staff are stored as separate database roles but belong to the same user role group in the application.

The database ER diagram is available in the `docs/` folder.

## Getting started

### Prerequisites

Make sure the following tools are installed:

- Python 3.11 or newer
- Node.js 20.19+ or 22.12+ (required for Vite)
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

The required Python packages are defined in `backend/requirements.txt`.

The main packages include:

- fastapi
- uvicorn
- mysql-connector-python
- python-dotenv
- pwdlib[argon2]
- PyJWT
- email-validator
- python-multipart
- Pillow
- pytest

### 4. Create the database

Open MySQL Workbench and connect to your local MySQL server using an administrator account.

Open and execute the following SQL files in order:

1. `backend/schema.sql`
2. `backend/seed.sql`

The schema file creates the `findit_db` database and its eight tables.

The seed file inserts sample categories, locations, users and lost and found items.

#### Updating retention periods in an existing database

The default retention period is 365 days for all seeded categories except ID Cards, which have a retention period of 30 days.

For an existing database, `INSERT IGNORE` in `seed.sql` does not update existing categories.

Run the following SQL commands in MySQL Workbench using an authorized database account:

```sql
USE findit_db;

UPDATE categories
SET retention_days = CASE
    WHEN category_name = 'ID Cards' THEN 30
    ELSE 365
END
WHERE category_id > 0;
```

Verify the updated retention periods:

```sql
SELECT category_name, retention_days
FROM categories;
```

This updates the category retention periods used for newly created found item reports.

Existing `items.retention_until` values are not automatically recalculated. Any retroactive update requires a separate decision.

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
JWT_SECRET_KEY=
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60
```

Enter your own MySQL user password in the `DB_PASSWORD` field.

Generate a secure JWT secret before starting the backend:

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

Copy the generated value into `JWT_SECRET_KEY` in `backend/.env`. The key must be at least 32 characters long. Do not leave it blank.

The backend uses HS256 for JWT signing. Access tokens expire after 60 minutes with the default configuration.

The `.env` file contains local database credentials and the JWT secret and must not be committed to GitHub.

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

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/` | Public | Check backend status |
| GET | `/categories` | Public | List categories |
| GET | `/locations` | Public | List locations |
| GET | `/items` | Public | List and filter item reports |
| GET | `/items/{item_id}` | Public | Get an item by ID |
| POST | `/items` | Authenticated | Create an item report |
| PATCH | `/items/{item_id}/storage` | Officer, Admin | Update a found item's storage location |
| POST | `/items/upload-image` | Authenticated | Upload an item image |
| GET | `/items/images/{filename}` | Public for non-sensitive linked images; Officer, Admin for sensitive images | Retrieve an item image |
| POST | `/auth/register` | Public | Register a student or staff user |
| POST | `/auth/login` | Public | Receive a JWT access token |
| GET | `/auth/me` | Authenticated | Retrieve current user information |
| GET | `/officer/access` | Officer, Admin | Test officer access |
| GET | `/admin/access` | Admin | Test administrator access |
| POST | `/claims` | Authenticated | Submit an ownership claim |
| GET | `/claims/me` | Authenticated | List own claims |
| GET | `/claims` | Officer, Admin | List all claims |
| GET | `/claims/{claim_id}` | Claim owner, Officer, Admin | Retrieve claim details |
| PATCH | `/claims/{claim_id}/verify` | Officer, Admin | Approve or reject a claim |
| POST | `/claims/{claim_id}/handover` | Officer, Admin | Record QR-based handover |
| GET | `/items/{item_id}/matches` | Report owner, Officer, Admin | List candidate matches for an item report |
| PATCH | `/items/{item_id}/dispose` | Officer, Admin | Record the disposal outcome and close an eligible found item |
| GET | `/notifications/me` | Authenticated | List own notifications |
| PATCH | `/notifications/read-all` | Authenticated | Mark all own notifications as read |
| PATCH | `/notifications/{notification_id}/read` | Notification owner | Mark one notification as read |
| GET | `/retention/due` | Officer, Admin | List open or matched found items whose retention deadline has been reached |
| GET | `/dashboard/stats` | Officer, Admin | Retrieve storage, claim and handover statistics |
| POST | `/categories` | Admin | Create a category |
| PATCH | `/categories/{category_id}` | Admin | Update a category |
| POST | `/locations` | Admin | Add a campus location |
| GET | `/users` | Admin | List user accounts |
| PATCH | `/users/{user_id}` | Admin | Update a user's role or active status |

## Authentication and Authorization

The backend uses Argon2 password hashing, JWT access tokens and role-based access control (RBAC).

JWT configuration is required before startup. See Getting started, step 6.

### User registration

Use the `POST /auth/register` endpoint to create a user account.

Example request:

```json
{
  "full_name": "Example Student",
  "email": "student.test@stu.istinye.edu.tr",
  "password": "YourStrongPassword123",
  "role": "student"
}
```

Public registration is restricted to student and staff roles.

Only the following university email domains are accepted:

- `@istinye.edu.tr`
- `@stu.istinye.edu.tr`

Email domain validation does not verify ownership of the email account.

Passwords are hashed before being stored in the database.

### User login

Use the `POST /auth/login` endpoint with the registered email address and password.

```json
{
  "email": "student.test@stu.istinye.edu.tr",
  "password": "YourStrongPassword123"
}
```

A successful login returns a JWT access token, token type and user information.

### Authorization

Protected endpoints require a valid Bearer token.

For protected API requests, send the following HTTP header:

```text
Authorization: Bearer <access_token>
```

In Swagger UI:

1. Log in using `POST /auth/login`.
2. Copy the returned access token.
3. Click Authorize.
4. Paste the raw access token.
5. Click Authorize and close the dialog.

The `GET /auth/me` endpoint can be used to retrieve the authenticated user's information.

### Provisioning officer and administrator accounts

Officer and administrator accounts cannot be created directly through public registration.

For local development:

1. Register an account using `POST /auth/register` with the student or staff role and an accepted university email domain.
2. Open MySQL Workbench and connect using an authorized database administrator account.
3. Execute the appropriate SQL statement.

To create an officer account:

```sql
USE findit_db;

UPDATE users
SET role = 'officer'
WHERE email = 'officer.test@istinye.edu.tr';
```

To create a separate administrator account:

```sql
USE findit_db;

UPDATE users
SET role = 'admin'
WHERE email = 'admin.test@istinye.edu.tr';
```

Replace the example email addresses with the actual registered account emails.

Only grant privileged roles to authorized users.

Log in again after updating the role and use the new access token.

The following endpoints can be used to verify role-based access:

- `GET /officer/access`
- `GET /admin/access`

### Authentication Testing

The following authentication checks have been completed:

- Password hashing and verification
- Successful registration
- Duplicate email rejection
- Successful login
- Invalid password rejection
- JWT token generation and validation
- Unauthorized access rejection
- Role-based access control
- Expired token handling

## Lost and Found Item Management

### Example item request

Register and log in, then click Authorize in Swagger UI and paste the access token.

Use the `POST /items` endpoint to create a sample item.

```json
{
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

The backend derives the user ID from the authenticated user's token. A hardcoded user ID is not required.

Make sure the category and location IDs exist in your local database.

A successful request returns HTTP status code `201 Created`.

### Update a found item's storage location

Officers and administrators can update the storage location of a found item using:

`PATCH /items/{item_id}/storage`

Example request:

```json
{
  "storage_location": "Shelf A-03"
}
```

Example successful response:

```json
{
  "storage_location": "Shelf A-03"
}
```

Business rules:

- Authentication is required.
- Only officers and administrators can update storage locations.
- Storage locations can only be assigned to found items.
- The storage location must contain between 1 and 150 characters after trimming whitespace.
- Empty and whitespace-only storage locations are rejected.
- The update is saved in the database using a transaction.

### Storage Endpoint Testing

The following manual tests were successfully completed using Swagger UI:

| Test | Expected HTTP status | Result |
|---|---|---|
| Officer updates storage location | 200 | Passed |
| Updated storage location retrieved using GET | 200 | Passed |
| Administrator updates storage location | 200 | Passed |
| Student attempts to update storage location | 403 | Passed |
| Staff attempts to update storage location | 403 | Passed |
| Unauthenticated storage update | 401 | Passed |
| Non-existent item | 404 | Passed |
| Empty storage location | 422 | Passed |
| Storage update for a lost item | 400 | Passed |

All nine manual storage endpoint checks passed.

## Ownership Claim Management

The backend supports ownership claims for found items.

### Claim Endpoints

| Method | Endpoint | Access |
|---|---|---|
| POST | `/claims` | Authenticated users |
| GET | `/claims/me` | Authenticated users |
| GET | `/claims` | Officer, Admin |
| GET | `/claims/{claim_id}` | Claim owner, Officer, Admin |
| PATCH | `/claims/{claim_id}/verify` | Officer, Admin |

### Example claim request

Use `POST /claims` with a valid access token.

```json
{
  "item_id": 2,
  "proof_description": "The wallet is black and has a small scratch on the front."
}
```

The item must exist, be a found item and be available for ownership claims.

A successful request returns HTTP status code `201 Created`.

### Example claim verification request

Officers and administrators can use `PATCH /claims/{claim_id}/verify` to approve or reject an ownership claim.

Example approval request:

```json
{
  "status": "approved",
  "verification_note": "Ownership verified successfully."
}
```

Example rejection request:

```json
{
  "status": "rejected",
  "verification_note": "Insufficient proof of ownership."
}
```

A successful verification returns HTTP status code `200 OK`.

### Business Rules

- Claims can only be submitted for found items.
- Items must have an open or matched status to receive new claims.
- Users cannot claim their own item reports.
- Duplicate active claims are prevented.
- New claims have a pending status.
- Officers and administrators can approve or reject claims.
- Officers and administrators cannot review their own claims.
- Attempting to review one's own claim returns HTTP 403.
- Leading and trailing whitespace is removed from proof descriptions and verification notes.
- Whitespace-only proof descriptions and verification notes are rejected.
- Proof descriptions must contain between 10 and 2000 characters after trimming.
- Verification notes must contain between 1 and 2000 characters after trimming.
- Approved claims update the item status to claimed.
- Rejected claims do not change the item status.
- Other pending claims for the same item are automatically rejected when a claim is approved.
- Reviewed claims cannot be reviewed again.
- Database transactions and row locking protect claim operations.

### Claim Testing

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

Additional review and regression checks:

- Claim rejection: verified by a teammate.
- Whitespace-only proof description rejected (422).
- Whitespace-only verification note rejected (422).
- Officer self-approval rejected (403).

### Concurrent Claim Testing

- Concurrent duplicate claim submission: PASSED (201 and 409).
- MySQL verification confirmed that only one claim was created.
- Concurrent approval of competing claims: PASSED (200 and 409).
- MySQL verification confirmed that one claim was approved and the other was automatically rejected.
- The item status was successfully updated to claimed.
- Database consistency was maintained in both tested scenarios.

## Image Upload

- `POST /items/upload-image`: Upload an item image.
- Authentication is required.
- Supported formats: JPEG, PNG, WEBP.
- Maximum file size: 5 MB.
- The endpoint returns an `image_url` to use when creating an item.
- `GET /items/images/{filename}`: Retrieve an uploaded item image.
- Sensitive item images are accessible only to officers and administrators.
- Images are stored locally in `backend/uploads/` and excluded from Git.
- Officer and administrator item details include `qr_code`, `storage_location`, `retention_until` and `image_url`.

## Item Search and Input Validation

### Search and filtering

`GET /items` supports the following optional query parameters:

- `category`: Filter by category ID.
- `location`: Filter by location ID.
- `date_from`: Filter by minimum event date.
- `date_to`: Filter by maximum event date.

Filters can be used individually or together.

Example requests:

```text
GET /items?category=1
GET /items?location=1
GET /items?date_from=2026-11-01
GET /items?date_to=2026-11-30
GET /items?category=1&location=1
GET /items?date_from=2026-11-01&date_to=2026-11-30
```

Dates must use `YYYY-MM-DD` format.

Invalid date ranges return HTTP 400.

Invalid date formats return HTTP 422.

### Registration and item validation

- Registration accepts only `@istinye.edu.tr` and `@stu.istinye.edu.tr` email domains.
- Empty or whitespace-only item descriptions are rejected.
- Future event dates are rejected.
- Invalid input returns HTTP 422.

### Sensitive categories

- ID Cards and Wallets are sensitive categories.
- Sensitive item information remains hidden in public listings.
- Public item responses hide the original title, description, brand and image URL for sensitive items.
- Officers and administrators can access authorized item details through `GET /items/{item_id}`.

### Retention periods

The seeded retention periods are:

| Category | Retention period |
|---|---|
| Electronics | 365 days |
| Books | 365 days |
| Clothing | 365 days |
| Bags | 365 days |
| Keys | 365 days |
| ID Cards | 30 days |
| Accessories | 365 days |
| Other | 365 days |
| Wallets | 365 days |

Found items receive a retention date calculated from the reported found date and the category retention period.

Existing retention dates are not automatically recalculated when category retention periods change.

## QR-Based Handover

`POST /claims/{claim_id}/handover`

- Accessible only to officers and administrators.
- Requires an approved claim and a valid QR code.
- Accepts `qr_code` (required) and `handover_note` (optional).
- Returns HTTP 201 with `handover_id` and `handover_date`.
- Returns HTTP 400 for an incorrect QR code.
- Returns HTTP 409 for invalid claim status or repeated handover.
- Records the handover and updates the item status to `returned` within a database transaction.
- Prevents duplicate and concurrent handovers.

Example request:

```json
{
  "qr_code": "YOUR_ITEM_QR_CODE",
  "handover_note": "Item returned to its verified owner."
}
```

Replace `YOUR_ITEM_QR_CODE` with the actual QR code of the found item.

## State Design Pattern

The item lifecycle is managed through `ItemContext` and concrete state classes in `backend/item_state.py`.

Supported states:

- `open`
- `matched`
- `claimed`
- `returned`
- `closed`

The State Pattern is integrated into claim creation, claim approval, and handover operations. Invalid state transitions are rejected.

## Testing

Run the State Pattern unit tests from the backend directory:

```bash
python -m unittest test_item_state -v
```

Test results:

- All 10 State Pattern unit tests passed.
- Claim creation, approval, and handover regression tests passed.
- Concurrent handover testing passed before State Pattern integration.
- Successful handover records and returned item status were verified in MySQL.
- All nine manual storage endpoint checks passed.

### Automated API Testing

Run all automated tests from the backend directory:

```bash
python -m pytest -v
```
### Claim, Verification and Handover Testing

75 new automated API tests were added in
`test_claims_handover_api.py` for Issue #13.

The tests cover:

- Claim creation with ownership proof.
- Claim listing and detail access.
- Claim approval and rejection.
- Role-based authorization.
- QR-based handover.
- Invalid QR and duplicate handover prevention.
- State Pattern transitions.
- Input validation.
- Database commit and rollback behavior.

Automated test results (2 December 2026):

- Existing tests: 61 passed.
- New tests: 75 passed.
- Total: 136 passed, 0 failed.
- One existing Starlette/httpx deprecation warning.




### Image Upload and Privacy Testing

26 automated API tests were added in
`backend/test_photo_upload_api.py` as part of Issue #19.

The tests cover:

- JPEG, PNG and WEBP image uploads.
- MPO-to-JPEG conversion.
- Empty, invalid and unsupported image files.
- Original and processed image size limits (5 MB).
- Maximum image resolution (50 megapixels).
- EXIF and GPS metadata removal.
- EXIF orientation correction.
- Authentication and unique image filenames.
- Public and sensitive image access permissions.
- Missing and unlinked image handling.
- Image response security headers.

The tests use temporary files and mocked database connections
without modifying existing uploads or MySQL records.

Test results:

- Existing tests: 149 passed.
- New image API tests: 26 passed.
- Total: 175 passed, 0 failed.
- Execution time: 3.48 seconds.
- One existing Starlette deprecation warning.

### Manual MySQL Integration Testing
The following operations were verified using Swagger
and the local MySQL database:

- Found item creation: 201 Created.
- Claim submission: 201 Created.
- Claim approval: 200 OK.
- Item state transition to claimed.
- Invalid QR rejection: 400 Bad Request.
- Successful handover: 201 Created.
- Duplicate handover prevention: 409 Conflict.
- Final item state: returned.
- Storage location update: 200 OK.

Automated API tests use mocked database connections.
Manual integration checks use the real MySQL database.

Storage location is updated successfully through the
dedicated PATCH endpoint. Its behavior during initial
item creation requires further review.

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

Protected API requests must include the JWT access token in the Authorization header.

The authenticated user's ID and role can be retrieved using `GET /auth/me`.

## Development notes

- Locations are stored using location IDs instead of free-text values.
- Colors are restricted to a predefined list to support consistent matching.
- Brand information can be used by the matching module.
- Found items receive a unique QR identifier.
- The retention date is calculated using the category retention period and the reported found date.
- For sensitive categories, public item responses hide the original title, description, brand and image URL.
- Authenticated officers and administrators can access authorized item details through `GET /items/{item_id}`.
- `GET /items` continues to hide sensitive information for all users.
- Storage locations can be updated by officers and administrators through the storage endpoint.
- Disposal outcomes are supported by the database.
- Sample users are for development and testing only.
- The seeded retention period is 365 days for all categories except ID Cards, which have a 30-day retention period.
- Retention periods are set to 365 days for all categories except ID Cards, which have a 30-day retention period.

### Known limitations and remaining work

- Expired found items without pending or approved claims can be closed through `PATCH /items/{item_id}/dispose`; items in sensitive categories can only be handed over to the authority.
- The registration form asks the user to accept a privacy notice (KVKK), but the notice text itself is not yet included.
- Email domain validation does not verify ownership of university email accounts.
- The matching module is integrated with the State Pattern to transition open items to matched.
- Automated item reporting and search tests have been implemented and successfully passed.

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