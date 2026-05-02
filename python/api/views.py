from rest_framework.decorators import api_view, parser_classes
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from django.conf import settings
import os
import json
import uuid
import datetime

# Import the agent functions
from agents.transcription_agent import transcribe_audio
from agents.medical_extractor import extract_medical_info
from agents.care_suggestion_service import care_service
import re

def clean_text_for_speech(text):
    if not text:
        return ""
    # Remove all HTML tags completely (e.g., <p class="...">)
    text = re.sub(r'<[^>]+>', ' ', text)
    # Remove markdown bold, italic, and asterisks
    text = re.sub(r'(\*\*|__|\*|_)', ' ', text)
    # Remove bullet points and replace with period for natural pause
    text = re.sub(r'^\s*[-*]\s+', '. ', text, flags=re.MULTILINE)
    # Remove special symbols but keep letters, numbers, spaces, periods, commas, and apostrophes
    text = re.sub(r'[^a-zA-Z0-9\s.,\']', ' ', text)
    # Normalize whitespace
    text = re.sub(r'\s+', ' ', text).strip()
    return text

BASE_DIR = settings.BASE_DIR
HISTORY_FILE = os.path.join(BASE_DIR, "history.json")
PRESCRIPTIONS_FILE = os.path.join(BASE_DIR, "prescriptions.json")

# Removed JSON storage functions as data is now stored in Firestore by the frontend

@api_view(['GET'])
def health_check(request):
    """Simple health check endpoint."""
    print("Health check request received")
    return Response({
        "status": "online",
        "message": "Healthcare Assistant API is running",
        "gemini_key_loaded": bool(settings.GEMINI_API_KEY),
        "timestamp": datetime.datetime.now().isoformat()
    })

@api_view(['POST'])
@parser_classes([MultiPartParser])
def process_consultation(request):
    """
    Process consultation audio: Transcription -> Extraction -> Suggestions.
    Returns the processed data without local persistence.
    """
    print("Process consultation request received")
    if 'audio_file' not in request.FILES:
        return Response({"detail": "No audio_file parameter found"}, status=400)
    
    file = request.FILES['audio_file']
    if not file.name.endswith(('.wav', '.mp3', '.m4a', '.webm', '.ogg')):
        return Response({"detail": "Invalid file type."}, status=400)

    audio_dir = os.path.join(BASE_DIR, "audio")
    os.makedirs(audio_dir, exist_ok=True)
    
    file_path = os.path.join(audio_dir, file.name)
    with open(file_path, "wb") as buffer:
        for chunk in file.chunks():
            buffer.write(chunk)

    try:
        print(f"\n--- Consultation Processing Started ---")
        print(f"File: {file.name} ({file.size} bytes)")
        
        # 1. Transcription
        print("step [1/4]: Starting transcription...")
        cleaned_text, summary = transcribe_audio(input_file=file_path)
        
        if not cleaned_text or cleaned_text.strip() == "":
            print("step [1/4]: FAILED - No speech detected")
            return Response({
                "success": True,
                "message": "No speech detected in the audio. Please try recording again.",
                "data": {
                    "transcription": "",
                    "summary": "No speech detected.",
                    "extracted_data": {"best_diagnosis": "", "suggested_diseases": [], "symptoms": [], "prescription": []},
                    "care_suggestions": "Please ensure you are speaking clearly into the microphone."
                }
            })
        print(f"step [1/4]: DONE - {len(cleaned_text)} chars transcribed")

        # 2. Medical Extraction
        print("step [2/4]: Extracting medical information...")
        medical_data = extract_medical_info(cleaned_text)
        print("step [2/4]: DONE")

        # 3. Care Suggestions (ML-Based)
        print("step [3/4]: Generating care suggestions using ML model...")
        primary_disease = medical_data.get("diseases", [None])[0] if medical_data.get("diseases") else ""
        symptoms = ", ".join(medical_data.get("symptoms", [])) if medical_data.get("symptoms") else ""
        
        # Combine disease and symptoms for the ML model
        model_input = f"{primary_disease} {symptoms}".strip()
        
        care_map = care_service.get_care_suggestions(model_input)
        formatted_suggestions = care_service.format_suggestions(care_map)
        print("step [3/4]: DONE")

        # 4. Packaging Result
        print("step [4/4]: Finalizing result packet...")
        result_data = {
            "transcription": cleaned_text,
            "summary": summary,
            "extracted_data": medical_data,
            "care_suggestions": formatted_suggestions,
            "metadata": {
                "engine": "whisper-gemini-v1",
                "processed_at": datetime.datetime.now().isoformat()
            }
        }
        
        # Cleanup audio file after processing
        try:
            os.remove(file_path)
            print(f"Cleanup: Removed {file_path}")
        except:
            pass

        print(f"--- Consultation Processing SUCCESSFUL ---\n")
        return Response({
            "success": True,
            "data": result_data
        })
        
    except Exception as e:
        import traceback
        error_trace = traceback.format_exc()
        print(f"!!! Error processing consultation: {str(e)}")
        
        # Log to file for debugger to see
        log_dir = os.path.join(BASE_DIR, "logs")
        os.makedirs(log_dir, exist_ok=True)
        with open(os.path.join(log_dir, "error.log"), "a") as f:
            f.write(f"\n[{datetime.datetime.now().isoformat()}] ERROR: {str(e)}\n")
            f.write(error_trace)
            f.write("-" * 40 + "\n")

        return Response({
            "success": False,
            "detail": str(e),
            "traceback": error_trace if settings.DEBUG else None
        }, status=500)
@api_view(['POST'])
def update_knowledge_base(request):
    """
    Appends a new clinical case to the knowledge base.
    This simulates the 'training' process requested by the user.
    """
    from agents.knowledge_agent import KnowledgeAgent
    ka = KnowledgeAgent()
    
    data = request.data
    # Map from MedicalRecord format to CSV format
    new_case = {
        "Name": data.get("patientName", ""),
        "DateOfBirth": "", # Not captured in current record
        "Gender": "",
        "Symptoms": ", ".join(data.get("symptoms", [])) if isinstance(data.get("symptoms"), list) else data.get("symptoms", ""),
        "Causes": data.get("cause", ""),
        "Disease": data.get("diagnosis", ""),
        "Medicine": ", ".join([m.get("name", "") for m in data.get("prescription", [])]) if isinstance(data.get("prescription"), list) else ""
    }
    
    success = ka.update_knowledge(new_case)
    if success:
        return Response({"success": True, "message": "Knowledge base updated successfully"})
    else:
        return Response({"success": False, "message": "Failed to update knowledge base"}, status=500)

@api_view(['POST'])
def explain_consultation(request):
    """
    Combines consultation data into a natural paragraph and converts it to speech.
    """
    from gtts import gTTS
    import time
    
    summary = clean_text_for_speech(request.data.get('clinical_summary', ''))
    suggestions = clean_text_for_speech(request.data.get('care_suggestions', ''))
    prescription = clean_text_for_speech(request.data.get('prescription', ''))
    
    # Create the natural explanation paragraph
    explanation_text = (
        f"Here is the consultation summary. The patient condition is: {summary}. "
        f"Recommended care suggestions include: {suggestions}. "
        f"The prescribed medications are: {prescription}. "
        "Please follow the doctor's advice and monitor the symptoms."
    )
    
    try:
        # Create media directory if it doesn't exist
        media_audio_dir = os.path.join(settings.MEDIA_ROOT, 'audio')
        os.makedirs(media_audio_dir, exist_ok=True)
        
        # Generate a unique filename
        filename = f"explain_consultation_{int(time.time())}_{uuid.uuid4().hex[:8]}.mp3"
        file_path = os.path.join(media_audio_dir, filename)
        
        # Convert text to speech
        tts = gTTS(text=explanation_text, lang='en')
        tts.save(file_path)
        
        # Build the audio URL
        audio_url = request.build_absolute_uri(f"{settings.MEDIA_URL}audio/{filename}")
        
        return Response({
            "success": True,
            "audio_url": audio_url
        })
    except Exception as e:
        print(f"Error generating TTS: {str(e)}")
        return Response({
            "success": False,
            "detail": f"Failed to generate audio explanation: {str(e)}"
        }, status=500)
