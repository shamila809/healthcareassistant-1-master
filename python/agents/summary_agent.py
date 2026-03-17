"""
Summary Agent
Uses Google's Gemini API to generate concise medical summaries from transcribed text.
"""

import google.generativeai as genai
import sys
import os

# Add project root to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from config.settings import GEMINI_API_KEY
from agents.knowledge_agent import KnowledgeAgent

class SummaryAgent:
    def __init__(self):
        if not GEMINI_API_KEY:
            raise ValueError("GEMINI_API_KEY is missing. Please set it in .env or environment variables.")
        
        genai.configure(api_key=GEMINI_API_KEY)
        self.model = genai.GenerativeModel('gemini-2.5-flash')
        self.knowledge_agent = KnowledgeAgent()

    def generate_summary(self, text):
        """
        Generates a concise clinical summary from the provided text, 
        informed by historical medical data.
        """
        if not text:
            return "No text provided for summary."

        # Fetch clinical context from historical dataset
        # We assume the text contains some symptoms to query for
        clinical_context = self.knowledge_agent.get_context_for_ai(text)

        prompt = f"""
        You are an expert healthcare assistant.
        Create a beautiful, highly-readable, structured medical summary from the transcription below.
        
        {clinical_context}

        Use the historical cases above ONLY for general clinical context/guidance. 
        Focus strictly on the details from the transcription for the current patient.

        Use the following professional format EXACTLY (No markdown bolding like **Section**):
        
        Clinical Symptoms: [list symptoms clearly, use bullet points if many]
        Reported Duration: [if mentioned]
        Observed Severity: [if mentioned]
        Diagnostic Impression: [based on symptoms and context]
        Etiology / Probable Cause: [reasoning based on context]
        Plan / Recommendations: [suggest from context if appropriate, or list from text]
        
        Rules:
        1. DO NOT use markdown bolding (**) for the labels.
        2. Put each section on its own line.
        3. Make it concise, professional, and easy to read at a glance.
        4. Do not add any medical information not found in the text unless framed as a "Clinical Suggestion".
        5. IMPORTANT: Do NOT include the patient's name in the summary output.
        
        Transcription: "{text}"
        """
        
        try:
            response = self.model.generate_content(prompt)
            return response.text
        except Exception as e:
            return f"Error generating summary: {e}"

if __name__ == "__main__":
    # Test block
    agent = SummaryAgent()
    sample_text = "My name is Aysha Sahira and I have had a severe headache since yesterday. I also feel a bit feverish."
    print("Generating summary...")
    print(agent.generate_summary(sample_text))
