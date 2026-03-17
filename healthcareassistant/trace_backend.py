import sys
sys.path.append(r"C:\projects\Healthcare Assistant2")
import traceback
try:
    from agents.transcription_agent import transcribe_audio
    transcribe_audio(r"C:\projects\Healthcare Assistant2\audio\recording.webm")
except Exception as e:
    traceback.print_exc()
