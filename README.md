# Smart Incident Intelligence Agent

> "Don't just fix incidents. Remember them, learn from them, and prevent them from happening again."

An AI-powered incident diagnostics, persistent memory, recurrence detection, and fix-outcome tracking platform built with **React + TypeScript + Tailwind CSS**, **Express + Node.js**, **Gemini API (`@google/genai`)**, **Firebase Firestore & Auth**, and **Recharts**.

---

## Core Capabilities

1. **Executive Operations Dashboard**
   - Live KPIs computed directly from stored Firestore incidents and fix records: Total Incidents, Critical Severity, Resolved Incidents, Recurring Incidents, Resolution Success Rate, and Average Resolution Time.
   - Interactive Recharts visualizations: Incidents Over Time, Severity Distribution, Fix Outcome Telemetry, and Most Common Error Categories.
2. **AI Incident Analyzer**
   - Upload `.txt` or `.log` files (up to 512 KB) or paste raw stack traces directly.
   - Queries historical incident memory first and passes top matching incidents into **Gemini (`gemini-4-hydrogen`)** via the server-side `@google/genai` Interactions API.
   - Returns structured error summary, category, severity, probable root cause hypothesis (with explicit confidence—never claiming false certainty), technical explanation, patterns, recommended fixes, troubleshooting steps, and prevention recommendations.
3. **Similar Incident Search & Historical Failed-Fix Warnings**
   - Ranks prior incidents using normalized error signatures, tokenized text similarity, category matching, and tech stack overlap.
   - Cross-checks AI-recommended fixes against failed fixes from similar historical incidents and displays explicit warnings with evidence before a developer repeats a failed fix.
4. **Fix Outcome Tracking & Continuous Learning**
   - Mark any fix as **Successful**, **Failed**, **Partially Successful**, or **Not Tested** with developer notes, or log custom fixes.
   - Record final confirmed root causes and resolution times so future Gemini analyses and incident searches benefit from verified outcomes.
5. **Recurring Incident Detection**
   - Clusters incidents by normalized error signatures, category, and timestamps to surface statistical recurrence warnings.
6. **AI Incident Assistant Chat**
   - Grounded Q&A panel persisted in Firestore (`/incidents/{incidentId}/messages`) with access to the current incident log, fix attempts, and similar historical incidents.

---

## Project Architecture

```text
├── server.ts                      # Express server + Vite middleware + /api/* routes
├── server/
│   └── geminiService.ts           # Server-side @google/genai Interactions API logic
├── src/
│   ├── App.tsx                    # Main workspace, Auth gate, navigation, Firestore sync
│   ├── main.tsx                   # React root with ErrorBoundary
│   ├── index.css                  # Tailwind CSS + typography styles
│   ├── types/incident.ts          # Domain TypeScript interfaces
│   ├── lib/
│   │   ├── firebase.ts            # Firebase initialization + structured error handlers
│   │   ├── incidentStore.ts       # Firestore CRUD, fix syncing, demo seeding
│   │   ├── similarity.ts          # Signature normalization, similarity scoring, recurrence clusters
│   │   ├── demoIncidents.ts       # 7 realistic sample incidents with worked/failed fixes
│   │   └── validation.ts          # Synchronized volumetric limits & file checks
│   └── components/
│       ├── DashboardView.tsx      # KPIs, Recharts analytics, recent incidents table
│       ├── AnalyzerView.tsx       # File upload, log editor, Gemini analysis, similarity panel
│       ├── IncidentDetailPanel.tsx# Diagnosis, fix tracking, resolution learning, embedded chat
│       ├── IncidentHistoryView.tsx# Search, filter, sort across all stored incidents
│       ├── RecurrenceView.tsx     # Statistical recurrence clusters & fix evidence
│       ├── IncidentChatPanel.tsx  # Persistent AI Incident Assistant chat
│       ├── StatusIndicators.tsx   # Accessible semantic labels & date formatters
│       ├── ToastContainer.tsx     # Notification toasts
│       └── ErrorBoundary.tsx      # React recovery boundary
├── firebase-blueprint.json        # Entity schemas and Firestore collection IR
├── firestore.rules                # Hardened Firestore security rules
└── firebase-applet-config.json    # Provisioned Firebase client configuration
```

---

## API Documentation

### `GET /api/health`
Returns server status and whether `GEMINI_API_KEY` is configured (never exposes secret values).

### `POST /api/incidents/analyze`
Analyzes an untrusted raw error log alongside optional historical context using Gemini.
- **Body**: `{ title?, errorLog, techStack, environment, severityHint?, historicalContext? }`
- **Response**: `{ analysis: IncidentAnalysisResult }`

### `POST /api/incidents/chat`
Answers developer questions grounded in a specific incident, its fix history, and similar past incidents.
- **Body**: `{ incident, fixes, similarIncidents, history, question }`
- **Response**: `{ answer: string }`

---

## Environment Variables & Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and set your Gemini API key:
   ```env
   GEMINI_API_KEY="your-gemini-api-key"
   APP_URL="http://localhost:3000"
   ```
   *(In Google AI Studio, `GEMINI_API_KEY` is configured via **Settings > Secrets** and injected automatically on the backend.)*

3. **Firebase configuration**:
   - `firebase-applet-config.json` contains your provisioned Firebase Web config and `firestoreDatabaseId`.
   - Security rules are defined in `firestore.rules` (enforcing verified Google sign-in, strict owner isolation, schema bounds, and timestamp integrity).
   - If running in your own Firebase project outside AI Studio, deploy rules with:
     ```bash
     firebase deploy --only firestore:rules
     ```

4. **Run locally**:
   ```bash
   npm run dev
   ```
   The app serves both the Express API and Vite frontend on `http://localhost:3000`.

5. **Production build & start**:
   ```bash
   npm run build
   npm start
   ```

---

## Quick Demo Walkthrough

1. Sign in with Google on the welcome screen.
2. Click **Load Demo Incidents** in the bottom-left sidebar to seed 7 realistic incidents (Java `NullPointerException`, MySQL `1045 Access Denied`, API Timeout, Python `ModuleNotFoundError`, React rendering error, and two recurring `HikariPool-1` connection failures).
3. Explore the **Dashboard** charts and click **INC-1007** to see an active **Historical Failed-Fix Warning** referencing **INC-1006**.
4. Open **Incident Analyzer**, click **Insert Sample Log**, and run **Analyze Incident with Gemini AI** to test live Gemini analysis, similarity matching, and automatic Firestore persistence.
5. Ask follow-up questions in the **AI Assistant** tab and mark fixes as Successful/Failed to observe continuous memory updates.
