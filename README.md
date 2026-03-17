# 🏥 Healthcare Assistant - AI-Powered Medical Support

![Project Status](https://img.shields.io/badge/status-active-success.svg)
![Python Version](https://img.shields.io/badge/python-3.10+-blue.svg)
![Angular Version](https://img.shields.io/badge/angular-21-red.svg)
![Django Version](https://img.shields.io/badge/django-4.x-green.svg)

An intelligent, multi-agent healthcare system designed to bridge the gap between doctor-patient communication and digital record-keeping. The system uses voice-to-text, LLM-based extraction, and machine learning to automate clinical documentation and provide proactive patient care.

---

## 🌟 Key Features

### 👨‍⚕️ For Doctors (Clinical Dashboard)
- **Voice-to-Text Transcription**: Automatically record and transcribe consultations using OpenAI Whisper.
- **AI Medical Extraction**: Structured extraction of symptoms, diagnoses, and prescriptions using Gemini 2.5 Flash.
- **Clinical Summarization**: Concise briefs of long consultations for quick reference.
- **Review & Edit**: Interactive modal to verify and adjust AI-extracted data before saving.
- **Patient History**: Immediate access to longitudinal medical records.

### 👤 For Patients (Health Hub)
- **Smart Medication Reminders**: Real-time browser notifications and Text-to-Speech alerts.
- **Adherence Tracking**: Monitor medication intake with easy "Mark as Taken" functionality.
- **Consultation Explainer**: AI-generated, simplified audio explanations of medical visits.
- **Appointment Booking**: Find and book appointments with healthcare providers.

---

## 🏗️ System Architecture

The project follows a modern, decoupled client-server architecture:

1.  **Frontend (Angular 21)**: Interactive UI built with Angular Material and Tailwind CSS.
2.  **Backend (Django REST)**: AI processing engine orchestrating multiple specialized agents.
3.  **Real-time Data (Firebase)**: Firestore for medical records and real-time synchronization.

```mermaid
graph TD
    A[Doctor Mic] --> B[Angular Frontend]
    B --> C[Django Backend]
    C --> D[Whisper Transcription]
    D --> E[Gemini Medical Extractor]
    E --> F[ML Care Suggestions]
    F --> C
    C --> G[Firebase Firestore]
    G --> B
    G --> H[Patient Dashboard]
```

---

## 🚀 Getting Started

### 🐍 Backend Setup (Django)
1. **Navigate to python folder**: `cd python`
2. **Create Virtual Environment**: `python -m venv venv`
3. **Activate**: `venv\Scripts\activate` (Windows)
4. **Install Dependencies**: `pip install -r requirements.txt`
5. **Set Environment Variables**: Create a `.env` file with your `GEMINI_API_KEY`.
6. **Run Server**: `python manage.py runserver`

### 🅰️ Frontend Setup (Angular)
1. **Navigate to frontend folder**: `cd healthcareassistant`
2. **Install Dependencies**: `npm install`
3. **Run Dev Server**: `ng serve`
4. **Access App**: Open `http://localhost:4200`

---

## ⚙️ Tech Stack

| Component | Technology |
| :--- | :--- |
| **Frontend** | Angular 21, RxJS, Angular Material, Tailwind CSS |
| **Backend** | Django, Django REST Framework |
| **AI Transcription** | OpenAI Whisper |
| **Medical Intelligence**| Google Gemini 2.5 Flash |
| **NLP & ML** | Scikit-learn, Pandas, SpaCy |
| **Database** | Google Firebase (Firestore), SQLite |
| **Voice Services** | gTTS (Google Text-to-Speech) |

---

## 📂 Project Structure

- `healthcareassistant/`: Angular frontend application.
- `python/`: Django backend and AI agent logic.
- `python/agents/`: Specialized AI agents (Transcription, Extractor, Summary, Knowledge).
- `python/dataset/`: Historical medical data for AI context.
- `care_suggestion_model/`: Local ML model for health advice.

---

## 📄 License
This project is for educational and clinical research purposes.

## 🤝 Contributors
Developed with ❤️ for better healthcare.
