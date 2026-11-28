# System Architecture & Technology Stack — FindIt

**Owner:** Enes Şaduman (System Architect)  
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
    FastAPI <-->|"SQL / ORM"| MySQL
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
* **Justification:** FastAPI offers rapid REST API development, automatic request/response validation via Pydantic, and built-in interactive OpenAPI/Swagger documentation (`/docs`), allowing frontend and backend developers to integrate seamlessly within a tight schedule.
* **Considered Alternatives:**
  * *Node.js + Express:* Strong ecosystem, but Python + FastAPI requires less boilerplate code and provides native schema validation out of the box.
  * *Java Spring Boot:* Enterprise-grade, but overly heavy configuration overhead for a 1-week sprint.

### 2.3 Data Persistence Layer (Database)
* **Selected Stack:** MySQL (Relational Database)
* **Justification:** Campus lost-and-found workflows require strict relational integrity between users, reported items, ownership claims, and handover logs. Additionally, the team already has active hands-on experience with MySQL, eliminating any learning curve risk.
* **Considered Alternatives:**
  * *MongoDB (NoSQL):* Flexible schema, but lacks native multi-table relational constraints needed for claim verification and audit trails, and introduces unnecessary learning overhead.
  * *SQLite:* Easy for local testing, but unsuitable for concurrent multi-user cloud deployment.

### 2.4 Deployment & Runtime Environment
* **Selected Strategy:** Localhost Development + Cloud PaaS Demo (Vercel for Frontend, Render/Railway for Backend & MySQL)
* **Justification:** Team members develop and test independently on local machines using seed data via GitHub. For the final presentation and 2-minute demo video, the frontend is hosted on Vercel and the FastAPI + MySQL backend is deployed to a free cloud PaaS instance, providing a single live public URL.
* **Considered Alternatives:**
  * *Localhost-only execution:* Zero deployment effort, but prevents live multi-device testing during the in-class presentation.
  * *Manual VPS / Docker Swarm setup:* High control, but unnecessary DevOps overhead for the project timeline.

---

## 3. Security & KVKK Data Privacy Considerations
* **Authentication & Role-Based Access Control (RBAC):** Separate permissions for standard students/staff (report/claim items) and campus security/admin personnel (approve handovers, moderate listings).
* **KVKK Compliance (Personal Data Protection):** Lost items such as student IDs, wallets, or credit cards often contain sensitive personal data. Public item listings mask sensitive fields (e.g., blurred photos or hidden ID numbers), revealing full details only to authorized staff during physical handover verification.
