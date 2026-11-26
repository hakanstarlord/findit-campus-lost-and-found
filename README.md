# FindIt – Campus Lost-and-Found Management System

FindIt is a web application for reporting and recovering lost items on campus. Students and staff list lost and found items, the system matches them with rule-based scoring and notifies the likely owner, and a lost-and-found officer verifies ownership before recording the handover.

Term project for SWE307 Software Systems Analysis and Design (fall 2026), team **Service Seven**.

> **Status:** project setup. The technology stack has not been chosen yet. This README is updated when it is.

## Planned scope

Draft. The scope is fixed when the requirements analysis is finished.

1. Registration and login with three roles: user, lost-and-found officer, administrator
2. Lost item reports: category, color, brand, location, date, description, photo
3. Found item reports; the officer checks the item into storage and prints a QR label
4. Search and filtering by category, location and date
5. Rule-based matching of lost reports and found items, with e-mail notification
6. Ownership claims with distinguishing features as proof
7. Claim verification and handover, recorded by the officer with a QR scan
8. Retention handling for unclaimed items: donate, dispose or hand to the authorities
9. Dashboard for officers and administrators

Out of scope: image recognition, native mobile app, university single sign-on, SMS, multiple campuses, payments.

## Repository structure

```
docs/        design documents and diagrams that belong with the code
README.md    this file
```

Source folders are added when the technology stack is chosen.

## Getting started

To be written with the first runnable version: prerequisites, installation, configuration and how to start the application.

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

Service Seven has seven members in these roles: project manager, business analyst, analysis and research, system architect, back-end developer, front-end developer and UX/UI designer, finance analyst and QA engineer.
