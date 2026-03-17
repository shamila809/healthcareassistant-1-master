import sys
import os
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from agents.transcription_agent import transcribe_audio

audio_file = "audio/recording.webm"
if len(sys.argv) > 1:
    audio_file = sys.argv[1]

if not os.path.exists(audio_file):
    print(f"File not found: {audio_file}")
else:
    print(f"Transcribing {audio_file}...")
    try:
        text, summary = transcribe_audio(audio_file, model_size="tiny")
        print(f"Result: {text}")
        print(f"Summary: {summary}")
    except Exception as e:
        print(f"Error: {e}")
