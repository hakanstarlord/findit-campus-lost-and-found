# System Architecture & Technology Stack — FindIt

**Task:** 3.2.1 Architecture diagram and technology stack  
**Author:** Enes Şaduman (System Architect)  
**Related Issue:** Refs #4  

---

## 1. High-Level System Architecture

**FindIt** follows a **3-Tier Client–Server Architecture** with a decoupled Single Page Application (SPA) frontend and a RESTful API backend:

```mermaid
graph TD
    subgraph Client_Layer ["Presentation Layer (Client)"]
        Browser["Web / Mobile Browser"]
        ReactApp["React + TypeScript SPA<br/>(Vite, Tailwind CSS, React Router)"]
        Browser --> ReactApp
    end

    subgraph Application_Layer ["Application & API Layer (Backend)"]
        FastAPI["Python FastAPI REST Server"]
        Auth["Authentication & KVKK Data Masking Middleware"]
        MatchingEngine["Item Matching Engine (Strategy Pattern)"]
        Notifier["Notification Service (Observer Pattern)"]
        
        FastAPI --> Auth
        FastAPI --> MatchingEngine
        FastAPI --> Notifier
    end

    subgraph Data_Layer ["Data Persistence Layer"]
        MySQL[("MySQL Relational Database<br/>(Users, Items, Claims, Matches)")]
    end

    ReactApp <-->|"HTTPS / JSON (REST API)"| FastAPI
    FastAPI <-->|"SQL"| MySQL
```

---

## 2. Technology Stack Decisions & Alternatives

### 2.1 Presentation Layer (Frontend)
* **Selected Stack:** React + TypeScript (Vite), Tailwind CSS, React Router
* **Justification:** Component-based architecture enables rapid UI development with strong type safety (TypeScript). Vite provides fast local builds, and Tailwind CSS ensures responsive mobile-first layouts for campus users.
* **Considered Alternatives:**
  * *Vanilla HTML/CSS/JavaScript:* Simpler setup, but harder to maintain state across multi-step item reporting and claim verification flows.
  * *Java Swing (Desktop):* Not suitable for quick browser/mobile access on campus and difficult to deploy as a public web demo.

### 2.2 Application Layer (Backend)
* **Selected Stack:** Python 3 + FastAPI
* **Justification:** FastAPI offers rapid REST API development, automatic request/response validation via Pydantic, and built-in interactive OpenAPI/Swagger documentation (`/docs`), allowing frontend and backend developers to integrate seamlessly across our 3 sprints (12-day development plan).
* **Considered Alternatives:**
  * *Node.js + Express:* Strong ecosystem, but Python + FastAPI requires less boilerplate code and provides native schema validation out of the box.
  * *Java Spring Boot:* Enterprise-grade, but overly heavy configuration overhead for a 12-day (3-sprint) project timeline.

### 2.3 Data Persistence Layer (Database)
* **Selected Stack:** MySQL (Relational Database)
* **Justification:** Campus lost-and-found workflows require strict relational integrity between users, reported items, ownership claims, and handover logs. Additionally, the team already has active hands-on experience with MySQL, eliminating any learning curve risk.
* **Considered Alternatives:**
  * *MongoDB (NoSQL):* Flexible schema, but lacks native multi-table relational constraints needed for claim verification and audit trails, and introduces unnecessary learning overhead.
  * *SQLite:* Easy for local testing, but unsuitable for concurrent multi-user deployment.

### 2.4 Deployment & Runtime Environment
* **Selected Strategy:** Localhost Development + Planned Cloud PaaS Demo (Vercel for Frontend; Railway trial / cloud hosting for Backend & MySQL, with Localhost fallback for the live demo)
* **Justification:** Team members develop and test independently on local machines using seed data via GitHub. For the final presentation and 2-minute demo video, cloud deployment (Vercel + Railway) is planned; if trial limits restrict database hosting, the live demonstration will run reliably from a configured localhost environment.
* **Considered Alternatives:**
  * *Render Free Tier (All-in-One):* Considered initially, but Render's free tier only supports PostgreSQL rather than MySQL.
  * *Manual VPS / Docker Swarm setup:* High control, but unnecessary DevOps overhead for the 12-day project schedule.

---

## 3. Security & KVKK Data Privacy Considerations
* **Authentication & Role-Based Access Control (RBAC):** Three distinct system access levels aligned with the database schema:
  * **Standard Users (`student` and `staff`):** Report lost/found items, view public listings, and submit ownership claims.
  * **Duty Officer (`officer`):** Verify ownership proofs, approve/reject claims, and record physical handovers.
  * **System Administrator (`admin`):** Manage system categories, campus locations, and user account settings.
* **KVKK Compliance (Personal Data Protection):** Lost items under sensitive categories (such as ID cards, student cards, or wallets) often contain personal data. Public item listings hide photos and sensitive identification numbers from general view, revealing full details only to authorized duty officers (`officer`) during physical handover verification.
