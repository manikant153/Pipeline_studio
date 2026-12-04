# RISC Pipeline Studio — Full-Stack Monorepo (`frontend/` + `backend/`)

Production-grade full-stack application with clean separation between **Backend** (TypeScript REST API + RISC Assembly Parser & Pipeline Simulation Engine) and **Frontend** (React 19 + TypeScript + Vite + Zustand + Three.js + Tailwind CSS v4 Neo-Brutalist UI).

## Architecture Overview
```text
risc-pipeline-studio-fullstack/
├── shared/                     # Shared TypeScript contracts (API request/response types)
├── backend/                    # Node + Express + TypeScript Pipeline Simulation API
└── frontend/                   # Vite + React 19 + TypeScript + Three.js Neo-Brutalist Studio UI
```

## Quick Start
1. **Start Backend API (Port 4000):**
   ```bash
   cd backend
   npm install
   npm run dev
   ```
2. **Start Frontend Studio (Port 5173):**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
*(Note: The frontend also includes a built-in client-side fallback engine so it works seamlessly even if you run `frontend` standalone!)*
