# Agents Workflow Guide

This document explains the four core AI agent modules used in the audio-to-text medical processing pipeline, detailing how they work individually and the specific order in which they execute. 

> Note: This guide is purely for your understanding of the underlying logic and system architecture.

---

## 🚀 1. Order of Execution (The Pipeline)

The system is designed to run in a structured layout where data passes seamlessly from one module to the next. The operational order is:

1. **Audio to Text (Transcription)** ➡️ `transcription_agent.py`
2. **Text Normalization & Correction** ➡️ `post_whisper_accuracy_pipeline.py` (called intrinsically by step 1)
3. **Medical Summarization** ➡️ `summary_agent.py` (called intrinsically by step 1)
4. **Structured JSON Extraction** ➡️ `medical_extractor.py` (runs completely independently parsing the final output of the first 3 steps)

---

## 🛠️ 2. Module Explanations

### A. `transcription_agent.py` (The Orchestrator)
**Purpose:** Serves as the main entryway handling raw patient audio. It's not just a transcriber, but the orchestrator bridging the AI models together.
**Working:**
- Takes an input audio file (typically `audio/cleaned.wav`).
- If the file is not a standard `.wav`, it converts it using `ffmpeg` to a 16kHz Mono WAV to ensure maximum compatibility.
- Uses OpenAI's **Whisper** model (via `tiny` model configuration by default) to perform Speech-to-Text conversion (`task="translate"` forces an English text output).
- After receiving the raw transcription, the script automatically sends this raw text to the **Post Whisper Accuracy Pipeline**.
- Once cleaned by the pipeline, it ships the text one last time to the **Summary Agent**.

### B. `post_whisper_accuracy_pipeline.py` (The Detail Cleaner)
**Purpose:** Eliminates Whisper transcription hallucinations, grammatical errors, and misspellings while normalizing context.
**Working:**
- Takes the raw English Whisper transcription sent by the `transcription_agent`.
- Queries the **Gemini 2.5 Flash** Model with a strict set of rules instructing the LLM to act as a language/medical expert.
- Corrects misspellings.
- Expands and normalizes medical shorthand (e.g. converting "BP" into "Blood pressure").
- Employs a `known_entities` dictionary constraint to **protect specific proper nouns** (like the user "Aysha Saheera" or a college name) from being mistakenly autocorrected by the AI.

### C. `summary_agent.py` (The Report Writer)
**Purpose:** Composes a neat, structured, and rapid clinical summary intended for a doctor or visual dashboard.
**Working:**
- Fed the "cleaned text" resulting from the Accuracy Pipeline. 
- Communicates with a `KnowledgeAgent` locally to fetch historical clinical comparisons (contextually matching current symptoms to past data in your system).
- Uses **Gemini** to output a highly specific clinical note structure containing:
  - *Clinical Symptoms*
  - *Reported Duration / Severity*
  - *Diagnostic Impression*
  - *Etiology / Probable Cause*
  - *Plan / Recommendations*
- Contains a strict directive to **never log the patient's name** to maintain privacy in the clinical summary block.

### D. `medical_extractor.py` (The Data Miner)
**Purpose:** Pulls explicit machine-readable entities out of conversational text to be used in databases safely (Outputting to `medical_data.json`).
**Working:**
- Functions autonomously reading from the final saved transcript: `transcriptions/transcription_output.txt`.
- Leverages the historical background once more through the `KnowledgeAgent`.
- Instructs **Gemini** to pull specific objects and output them in a strict **JSON format**:
  - `best_diagnosis`: Analyzes symptoms and confidently guesses the most likely illness.
  - `suggested_diseases`: Extracts the top 3 likelihoods.
  - `symptoms` & `cause`.
  - `prescription`: If medicines aren't mentioned, it recommends appropriate medicines referencing the symptoms with specific dosage, frequency, duration, and timing rules.
- Saves compiling results securely to `transcriptions/medical_data.json`.
