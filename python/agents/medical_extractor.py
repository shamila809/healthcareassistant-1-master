import spacy
import json
import sys
import re
import os
import google.generativeai as genai
from spacy.matcher import PhraseMatcher, Matcher

# Add project root to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from config.settings import GEMINI_API_KEY
from agents.knowledge_agent import KnowledgeAgent

# Load English tokenizer, tagger, parser and NER
try:
    nlp = spacy.load("en_core_web_sm")
except OSError:
    nlp = spacy.blank("en")

# Initialize Agents
if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)
knowledge_agent = KnowledgeAgent()

def extract_medical_info(text):
    """
    Uses Gemini to extract structured medical information from transcription.
    Informs extraction with historical dataset context.
    """
    if not text:
        return {"diseases": [], "symptoms": [], "prescription": [], "cause": "Unknown"}

    # Fetch context from knowledge agent
    clinical_context = knowledge_agent.get_context_for_ai(text)

    prompt = f"""
    You are a medical data extraction and diagnostic expert. 
    Analyze the clinical transcription below and extract structured information.
    
    {clinical_context}

    Your goal is to provide a complete "Diagnostic Impression":
    1. Extract explicitly mentioned diseases, symptoms, and prescriptions.
    2. Suggest the TOP 3 most likely diseases based on the symptoms.
    3. Identify the "best_diagnosis" from the suggestions.
    4. If medications are NOT explicitly mentioned, suggest appropriate medicines for the best_diagnosis.

    Return ONLY a valid JSON object with the following structure:
    {{
        "best_diagnosis": "Most likely disease name",
        "suggested_diseases": ["best_diagnosis", "alternative 1", "alternative 2"],
        "symptoms": ["list", "of", "extracted", "symptoms"],
        "cause": "Specific cause if mentioned or suspected",
        "prescription": [
            {{
                "name": "Medicine Name",
                "dosage": "Dosage (e.g. 500mg)",
                "frequency": "Frequency (e.g. 1-0-1)",
                "duration": "Duration (e.g. 5 days)",
                "timing": "Timing (e.g. After food)"
            }}
        ]
    }}

    Transcription: "{text}"
    """

    try:
        model = genai.GenerativeModel('gemini-2.5-flash')
        response = model.generate_content(prompt)
        
        # Parse JSON from response
        # Gemini sometimes wraps JSON in code blocks
        json_text = response.text.replace('```json', '').replace('```', '').strip()
        data = json.loads(json_text)
        return data
    except Exception as e:
        print(f"❌ Gemini Extraction Error: {e}")
        # Fallback to empty structure matching the new schema
        return {
            "diseases": [], 
            "symptoms": [], 
            "prescription": [], 
            "cause": "Clinical Investigation Needed"
        }

def main():
    # Determine project root
    BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    TRANSCRIPTIONS_DIR = os.path.join(BASE_DIR, "transcriptions")
    
    # Ensure directory exists even if we just want to read (good practice)
    if not os.path.exists(TRANSCRIPTIONS_DIR):
         os.makedirs(TRANSCRIPTIONS_DIR, exist_ok=True)

    input_file = os.path.join(TRANSCRIPTIONS_DIR, "transcription_output.txt")
    output_file = os.path.join(TRANSCRIPTIONS_DIR, "medical_data.json")
    
    # Allow command line arg for file
    if len(sys.argv) > 1:
        input_file = sys.argv[1]

    print(f"📄 Reading from: {input_file}")
    
    try:
        with open(input_file, "r", encoding="utf-8") as f:
            text = f.read()
    except FileNotFoundError:
        print(f"❌ File not found: {input_file}")
        sys.exit(1)

    print("🧩 Extracting medical info...")
    info = extract_medical_info(text)
    
    output_json = json.dumps(info, indent=2)
    print("\n✅ Extraction Complete:")
    print(output_json)
    
    # Save to file
    with open(output_file, "w", encoding="utf-8") as f:
        f.write(output_json)
    print(f"\n💾 Saved to '{output_file}'")

if __name__ == "__main__":
    main()