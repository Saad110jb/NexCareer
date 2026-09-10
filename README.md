# NexCareer 🚀

**NexCareer** is an AI-powered academic and career guidance platform designed for university students, faculty advisors, and institutional administrators. It delivers data-driven career recommendations, intelligent elective course waitlist/enrollment management, fine-tuned AI skill-gap analysis, interactive Assessment Labs, and role-based institutional governance to bridge the transition from higher education to industry.

---

## ✨ Key Features & Architecture Highlights

### 🎓 Student Experience
* 🎯 **AI Career Path & Domain Mapping**: XGBoost-powered pipeline predicting career suitability and domain fit based on academic performance and technical skills.
* 📚 **Elective Registration & Automated Waitlist**: Automated seat allotment, real-time CGPA gating (min threshold 2.0), automated promotion upon course expansion/withdrawal, and Dean Exemption requests.
* 🧪 **Interactive Assessment Lab**: Real-time coding and skill evaluation environment with live automated feedback and benchmark scoring.
* 💡 **Fine-Tuned SBERT Course Recommendations**: Semantic match engine mapping student skill profiles and target job roles to elective syllabi.

### 🛡️ Admin & Head Admin Governance
* 📊 **Operations Overview & Analytics**: Live seat occupancy charts, waitlist telemetry, roster CSV export, and 1-click reports.
* 🔓 **Head Admin Emergency Seat Override**: Glassmorphic modal controls allowing Head Admins to bump course capacities (e.g., 50 → 60 seats) with an immutable audit log and mandatory justification recording.
* 📢 **Live Incident Center & System Broadcast**: Broadcast high-priority system announcements globally or role-targeted (`STUDENT`, `COUNSELOR`, `ADMIN`).
* 🔐 **Role-Based Access Control (RBAC) Matrix**: Configure functional permissions dynamically per role, manage university email allowlists (e.g., `@nu.edu.pk`, `@fast.edu.pk`), and set semester elective allotment caps.

---

## 🤖 AI / Machine Learning Engine Architecture (`server-ai`)

The AI engine runs as a high-performance **FastAPI microservice** (`server-ai/main.py`) serving three specialized ML pipelines:

1. **XGBoost Career Path Classifier Pipeline (`nexcareer_cs_xgb_pipeline.joblib`)**:
   - Multi-feature machine learning model combining academic metrics, CGPA thresholds, and vectorized skills (`TF-IDF` + `StandardScaler`).
   - Predicts target career paths and domain alignment scores.

2. **Fine-Tuned SBERT Semantic Embeddings (`SentenceTransformer`)**:
   - Custom fine-tuned SBERT model (`model.safetensors`) with fallback to `all-MiniLM-L6-v2`.
   - Computes cosine similarity between student skill gaps and RAG-indexed course syllabi descriptions.

3. **Fine-Tuned Qwen2.5-1.5B LoRA Language Model (`Lora/`)**:
   - Specialized causal language model loaded via `peft` and `transformers`.
   - Powers conversational academic counseling, automated interview feedback, and career guidance queries.

---

## 🏗️ Architecture Overview

```text
NexCareer/
├── client/           # React 19 + Vite + Tailwind CSS + Framer Motion (Frontend UI)
├── server-node/      # Node.js + Express + MongoDB (Backend REST API & Auth)
├── server-ai/        # FastAPI + Python + PyTorch + XGBoost + SBERT + PEFT LoRA (AI Microservice)
└── README.md         # Documentation
```

---

## ⚙️ Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/Saad110jb/NexCareer.git
cd NexCareer
```

---

## 🖥️ 1. Frontend Setup (`client`)

Built with **React 19**, **Vite**, **Tailwind CSS**, **Framer Motion**, and **Lucide React**.

```bash
cd client
npm install
npm run dev
```

* **Development Server**: `http://localhost:5173` (or `http://localhost:3000` depending on Vite port configuration)

---

## 🔧 2. Backend API Setup (`server-node`)

Built with **Node.js**, **Express**, **MongoDB (Mongoose)**, **JWT Authentication**, and **Multer** for file handling.

```bash
cd ../server-node
npm install
npm run dev   # Runs via nodemon with auto-reload
# OR
node src/app.js  # Production start
```

* **API Server**: `http://localhost:5000`

---

## 🤖 3. AI Service Setup (`server-ai`)

Built with **FastAPI**, **Uvicorn**, **PyTorch**, **SentenceTransformers**, **PEFT/LoRA**, and **XGBoost**.

### Windows (PowerShell / CMD):

```bash
cd ../server-ai
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python main.py
# OR
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

### Mac / Linux:

```bash
cd ../server-ai
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python3 main.py
```

* **AI Microservice**: `http://localhost:8000`
* **Swagger API Docs**: `http://localhost:8000/docs`

---

## 🔐 Environment Variables Configuration

Create `.env` files in the respective directories before launching the application:

### `server-node/.env`

```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/nexcareer # Or your MongoDB Atlas URI
JWT_SECRET=your_super_secret_jwt_key
AI_SERVICE_URL=http://localhost:8000
```

### `server-ai/.env`

```env
PORT=8000
MODEL_PATH=./venv/nexcareer_cs_xgb_pipeline.joblib
LORA_PATH=./venv/Lora
```

---

## 👥 Roles & Access Tiers

| Role Tier | Default Capabilities | Governance Controls |
| :--- | :--- | :--- |
| **STUDENT** | View career recommendations, enroll/withdraw electives, complete assessment labs, request Dean CGPA exemptions. | Restricted to max elective allotment cap (default: 2). Min CGPA 2.0 gated. |
| **COUNSELOR** | View student career analytics, review assessment scores, provide direct academic interventions. | Read/Write access to assigned advisee profiles. |
| **DEPARTMENT ADMIN** | Manage elective course catalogs, upload syllabi, view enrollment analytics, export student CSV rosters. | Blocked from emergency capacity overrides and role RBAC edits. |
| **HEAD ADMIN** | Full institutional authority: emergency seat capacity overrides, manual waitlist promotion, RBAC matrix editor, domain allowlist management, system broadcast alerts. | Access to immutable audit log history. |
| **SUPER ADMIN** | System-wide root security vault, scraper controls, model retraining endpoints, brute-force lockout management. | Full root system access (`/super-admin`). |

---

## 🧰 Tech Stack Summary

* **Frontend**: React 19, Vite, Tailwind CSS, Framer Motion, Chart.js, Monaco Editor, Lucide Icons.
* **Backend**: Node.js, Express.js, MongoDB / Mongoose, JWT, Multer.
* **AI / ML**: Python 3.10+, FastAPI, PyTorch, HuggingFace Transformers, PEFT (LoRA), Sentence-Transformers (SBERT), XGBoost, Scikit-Learn.
* **Testing & Quality**: Vitest / Jest, Supertest, ESLint.

---

## 👥 Project Team & Contributors

* **Muhammad Saad** (`Saad110jb`) – Full-Stack & AI Lead
* **Muhammad Saood** – Contributor
* **Muhammad Sohaib** – Contributor

---

## 📝 License & Project Notice

Developed as a Final Year Project (FYP) at **FAST-NUCES**. All rights reserved.
