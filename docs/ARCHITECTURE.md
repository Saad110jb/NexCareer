# NexCareer Architecture

## Overview

NexCareer is an AI-powered university career and skill development platform built as a monorepo
with the following services:

```
┌──────────────┐     ┌──────────────┐
│   Frontend   │────▶│    Nginx     │
│  React/Vite  │     │ Reverse Proxy│
└──────────────┘     └──────┬───────┘
                            │
                    ┌───────▼────────┐
                    │    Backend     │
                    │   FastAPI      │
                    │  (Port 8000)   │
                    └──┬────┬───┬───┘
                       │    │   │
              ┌────────┘    │   └────────┐
              ▼             ▼            ▼
        ┌──────────┐ ┌──────────┐ ┌──────────┐
        │ AI Engine│ │  MongoDB │ │  Redis   │
        │ (internal)│ │    7     │ │    7     │
        └──────────┘ └──────────┘ └──────────┘
              │
              ▼
        ┌──────────────────────────────────────┐
        │         Celery Workers               │
        │  worker | beat | scraper-worker      │
        └──────────────────────────────────────┘
              │
              ▼
        ┌──────────┐
        │ Sandbox  │
        │ Runner   │
        └──────────┘
```

## Roles
- **student** — Profile, predictions, assessments, market intelligence
- **counselor** — Student oversight, overrides, messaging, meetings
- **admin** — Catalog, syllabus, access management, analytics
- **super_admin** — Model management, scraper governance, system admin

## Key Design Decisions
1. Single FastAPI backend (no Node.js)
2. AI Engine as separate internal service (never publicly exposed)
3. Async everywhere (Motor, httpx, Celery for heavy jobs)
4. Whitelist-first access control
5. Canonical skills taxonomy as single source of truth
6. Human-in-the-loop: counselor override > AI recommendation

*Expanded in subsequent phases.*
