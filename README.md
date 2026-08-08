# RightsEngine India (Nyaya) ⚖️

> **Full-Stack, Multi-Agent Consumer Rights Copilot for India with Real-Time Reasoning Transparency**

RightsEngine India (Nyaya) is an autonomous, multi-agent AI application designed to empower Indian consumers to resolve dispute claims seamlessly — from initial complaint intake to classification, legal rights research, formal legal complaint drafting, filing instructions, and automated deadline tracking.

---

## 🌟 Key Features

- **🤖 9 Specialized Autonomous Agents**:
  1. **Orchestrator Agent**: Coordinates case workflow, state management, and real-time SSE activity streaming.
  2. **Intake Agent**: Extracts structured facts (parties involved, dates, amounts, reference IDs) from plain language complaints.
  3. **Classifier Agent**: Maps grievances to the correct jurisdiction (E-Commerce Grievance Officer, NCH, TRAI, Banking Ombudsman, District/State/National Consumer Commissions, CPGRAMS, or RTI).
  4. **Rights Research Agent**: Identifies statutory provisions (Consumer Protection Act 2019, E-Commerce Rules 2020, RBI Circulars, TRAI Regulations, RTI Act 2005) and calculates statutory timelines.
  5. **Evidence Organizer Agent**: Catalogues and organizes uploaded receipts, invoices, and correspondence.
  6. **Complaint Drafter Agent**: Generates production-grade, highly structured formal legal complaints using official templates.
  7. **Filing Agent**: Computes step-by-step portal filing instructions, required verification documents, and fees.
  8. **Deadline Tracker Agent**: Monitors statutory response windows and flags overdue complaints.
  9. **Escalation Agent**: Automatically drafts appeal documents when initial response deadlines expire.

- **🔍 Reasoning Transparency Layer**:
  - **"Why this forum?" Expandable Panel**: Plain-language explanations of forum selection, governing laws, and ruled-out alternatives.
  - **Qualitative Confidence Indicator**: Color-coded confidence score (High/Medium/Low) with actionable tips to increase clarity.
  - **Segment-Level Clause Citations**: Clause-by-clause visual highlighting in draft preview linking every legal statement directly to statutory rules and user-provided facts.
  - **Live Reasoning Stream**: Real-time agent thought fragments streamed via Server-Sent Events (SSE).

- **🔐 Flexible Authentication**:
  - Native secure Cookie/Session authentication using Node `crypto.scrypt`.
  - Google OAuth2 Single Sign-On (SSO) integration.

---

## 🏗️ Technology Stack

- **Frontend**: Vanilla JavaScript (ES6+), Modern Vanilla CSS Design System with CSS Custom Properties, Inter Typography, Responsive Glassmorphism UI.
- **Backend**: Node.js, Express.js.
- **Database**: SQLite3 (`better-sqlite3`) with automatic table migrations.
- **Real-Time Data**: Server-Sent Events (SSE) bus for live agent activity streaming.
- **Charts & Visualizations**: Chart.js for analytics.

---

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v18.0.0 or higher recommended)
- `npm` (bundled with Node.js)

### Installation

1. **Clone the repository**:
   ```bash
   git clone https://github.com/RohanKumarGupta/RightsEngine-India.git
   cd RightsEngine-India
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure Environment Variables (Optional for Google OAuth2)**:
   Set environment variables or create a `.env` file if configuring Google OAuth:
   ```env
   PORT=3000
   GOOGLE_CLIENT_ID=your_google_client_id
   GOOGLE_CLIENT_SECRET=your_google_client_secret
   GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback
   ```

4. **Start the application**:
   ```bash
   npm start
   ```
   Or run in development watch mode:
   ```bash
   npm run dev
   ```

5. **Access the application**:
   Open your browser and navigate to `http://localhost:3000`.

---

## 📁 Repository Structure

```
├── data/
│   ├── knowledge-base.json        # Statutory rules, forums, sections & company mapping
│   └── templates/                 # Formal legal complaint templates (Consumer Court, Banking, CPGRAMS, RTI)
├── public/                        # Static Web Assets (HTML, CSS, JS)
│   ├── css/style.css              # Custom Design Tokens & UI Styles
│   ├── js/                        # App Logic & Page Controllers
│   ├── index.html                 # Dashboard & Authentication Page
│   ├── intake.html                # 4-Step Conversational Complaint Wizard
│   ├── case.html                  # Case Detail & Live Agent SSE Feed
│   ├── preview.html               # Clause-Level Segmented Complaint Editor
│   └── analytics.html             # Analytics & Case Performance Dashboard
├── server/
│   ├── agents/                    # 9 Autonomous Sub-Agent Modules
│   ├── auth.js                    # Crypto Session Auth & Google OAuth Handlers
│   ├── bus.js                     # EventEmitter for Real-Time SSE Broadcasting
│   ├── db.js                      # SQLite Database Schema & Migration Queries
│   ├── index.js                   # Express App & REST API Routes
│   ├── orchestrator.js            # Multi-Agent Workflow Pipeline Coordinator
│   └── upload.js                  # Multer File Upload Middleware
├── package.json
└── README.md
```

---

## ⚖️ Governing Statutes & Knowledge Base Covered

- **Consumer Protection Act, 2019** (Sections 2(7), 2(11), 2(47), 35, 38, 69, 72)
- **Consumer Protection (E-Commerce) Rules, 2020** (Rules 4, 5, 6)
- **Reserve Bank - Integrated Ombudsman Scheme, 2021** & Circulars on Unauthorized Transactions
- **Telecom Consumers Protection & Redressal of Grievances Regulations, 2012** (TRAI)
- **Right to Information Act, 2005** (Sections 6, 7, 19)

---

## 📄 License

This project is licensed under the MIT License.
