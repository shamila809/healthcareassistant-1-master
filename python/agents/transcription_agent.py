import whisper
import static_ffmpeg
static_ffmpeg.add_paths()
import os
import sys

# Add project root to sys.path to ensure we can import agents module if needed
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from agents.post_whisper_accuracy_pipeline import PostWhisperAccuracyPipeline
from agents.summary_agent import SummaryAgent


# Load model once at startup to avoid re-downloads and overhead
print("🔄 Loading Whisper model ('tiny')...")
try:
    # Use explicit download_root to avoid HOME mismatch issues
    DOWNLOAD_ROOT = os.path.join(os.path.expanduser("~"), ".cache", "whisper")
    WHISPER_MODEL = whisper.load_model("tiny", download_root=DOWNLOAD_ROOT)
    print("✅ Whisper model loaded successfully.")
except Exception as e:
    print(f"⚠️ Initial Whisper load failed: {e}. Will retry in transcribe_audio.")
    WHISPER_MODEL = None

def transcribe_audio(input_file="audio/cleaned.wav", model_size="tiny"):
    """
    Transcribe audio file to English text using OpenAI Whisper.
    
    Args:
        input_file (str): Path to the input audio file.
        model_size (str): Size of the Whisper model to use (tiny, base, small, medium, large).
        
    Returns:
        str: Transcribed English text.
    """
    if not os.path.exists(input_file):
        raise FileNotFoundError(f"Audio file not found: {input_file}")

    print(f"🔄 Audio file size: {os.path.getsize(input_file)} bytes")
    
    # Pre-process: Convert to WAV if not already WAV (requires ffmpeg)
    base, ext = os.path.splitext(input_file)
    wav_file = input_file
    temp_wav = False
    
    if ext.lower() != ".wav":
        print(f"🔄 Converting {ext} to .wav for better compatibility...")
        wav_file = base + "_converted.wav"
        import subprocess
        try:
            # Use ffmpeg to convert to 16kHz mono WAV
            subprocess.run([
                "ffmpeg", "-y", "-i", input_file, 
                "-ar", "16000", "-ac", "1", wav_file
            ], check=True, capture_output=True)
            temp_wav = True
            print(f"✅ Conversion successful: {wav_file}")
        except Exception as e:
            print(f"⚠️ Conversion failed: {e}. Attempting direct processing...")
            wav_file = input_file

    global WHISPER_MODEL
    if WHISPER_MODEL is None:
        print(f"🔄 Loading Whisper model ('{model_size}')...")
        WHISPER_MODEL = whisper.load_model(model_size)
    
    model = WHISPER_MODEL
    
    print(f"🎧 Transcribing '{wav_file}' to English...")
    # task="translate" ensures the output is in English regardless of input language
    result = model.transcribe(wav_file, task="translate")
    
    # Cleanup temp wav if created
    if temp_wav and os.path.exists(wav_file):
        try:
            os.remove(wav_file)
        except:
            pass
    
    transcribed_text = result["text"].strip()
    
    print("✅ Transcription complete:")
    print(f"📝 Raw Whisper: \"{transcribed_text}\"")

    # -------------------------------------------------------
    # Post-Processing Integration
    # -------------------------------------------------------
    print("\nStarting Post-Whisper Accuracy Pipeline...")
    
    # Initialize pipeline (Entities can be passed dynamically in a real app)
    # For now, using default known entities or empty
    pipeline = PostWhisperAccuracyPipeline(known_entities={
        "name": "Aysha Saheera", 
        "college": "KMCT Institute of Emerging Technology and Management"
    })
    
    # Use 'en' as default or detect from whisper result if available (result['language'])
    # Whisper result object has language info: result['language']
    detected_lang = result.get('language', 'en')
    
    final_cleaned_text = pipeline.process(transcribed_text, detected_language=detected_lang)
    
    print("\n✨ Cleaned & Corrected Text:")
    print(f"👉 \"{final_cleaned_text}\"")
    
    # -------------------------------------------------------
    # Summary Generation Integration
    # -------------------------------------------------------
    print("\nGenerating Clinical Summary (Gemini)...")
    try:
        summary_agent = SummaryAgent()
        summary = summary_agent.generate_summary(final_cleaned_text)
        print("\n📝 Final Clinical Summary:")
        print(f"{summary}")
    except Exception as e:
        error_msg = str(e)
        if "quota" in error_msg.lower() or "429" in error_msg:
            print("⚠️ Gemini Quota Exceeded. Summary will be skipped.")
            summary = "Summary unavailable due to AI service rate limits. Please try again later."
        else:
            print(f"Warning: Could not generate summary: {e}")
            summary = f"Error generating summary: {e}"
    
    return final_cleaned_text, summary

if __name__ == "__main__":
    transcribe_audio()
