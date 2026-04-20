NexCareer 🚀

**NexCareer** is an AI-powered academic and career guidance platform that delivers data-driven career recommendations, personalized learning paths, and intelligent skill gap analysis to help students transition effectively from education to industry.

---

## ✨ Key Features

* 🎯 **Personalized Career Mapping** – AI-driven recommendations based on user profile and goals
* 📊 **Skill Gap Analysis** – Identify missing competencies for target careers
* 🧠 **AI-Powered Recommendations** – Uses NLP and ML models for intelligent insights
* 🗺️ **Academic Roadmaps** – Structured plans for achieving career objectives
* 🔐 **Secure Authentication** – JWT-based user authentication and profile management

---

## 🏗️ Architecture Overview

NexCareer follows a **microservice-oriented architecture**:

* **Client (Frontend)**
  Built with Next.js for a fast, responsive, and modern UI

* **Server-Node (Backend API)**
  Handles business logic, authentication, and user data

* **Server-AI (AI Microservice)**
  Performs machine learning, NLP processing, and recommendations

---

## 📂 Project Structure

```text
NexCareer/
├── client/           # Frontend (Next.js)
├── server-node/      # Backend API (Node.js/Express)
├── server-ai/        # AI Service (Python/FastAPI)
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

## 🖥️ Frontend Setup

```bash
cd client
npm install
npm run dev
```

Runs on: `http://localhost:3000`

---

## 🔧 Backend Setup (Node.js)

```bash
cd ../server-node
npm install
npm run dev   # Development mode
# OR
npm start     # Production mode
```

Runs on: `http://localhost:5000`

---

## 🤖 AI Server Setup (Python)

### Windows:

```bash
cd ../server-ai
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

### Mac/Linux:

```bash
cd ../server-ai
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python3 app.py
```

---

## 🔐 Environment Variables

Create `.env` files in respective directories:

### `server-node/.env`

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secure_random_string
```

### `server-ai/.env`

```env
DATABASE_URL=your_database_url
```

---

## 🧰 Tech Stack

### Frontend

* Next.js
* Tailwind CSS
* Redux

### Backend

* Node.js
* Express.js

### AI / ML

* Python
* PyTorch
* Scikit-Learn
* HuggingFace Transformers

### Database

* MongoDB / PostgreSQL

### Testing

* Playwright
* Cucumber
* Allure

---

## 🧪 Testing

Run tests (example for Node backend):

```bash
npm test
```

---

## 🚀 Deployment (Suggested)

* **Frontend**: Vercel
* **Backend**: Render / AWS / Railway
* **AI Service**: Docker + Cloud VM (AWS EC2 / GCP)

---

## 👥 Contributors

* **Muhammad Saad** – Developer
* **Muhammad Saood** – Developer
* **Muhammad Sohaib** – Developer
* **Sohaib** – Contributor

---

## 📌 Roadmap

* [ ] Advanced recommendation engine
* [ ] Resume analysis module
* [ ] Real-time job market integration
* [ ] Mobile app version

---

## 📝 License

This project is developed as a Final Year Project (FYP) at FAST-NUCES.
All rights reserved.

---

## ⭐ Support

If you find this project useful, consider giving it a ⭐ on GitHub!
