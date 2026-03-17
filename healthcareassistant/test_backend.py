import requests
import io

url = "http://localhost:8000/api/consultation/process"
files = {'file': ('recording.webm', io.BytesIO(b"dummy audio content"), 'audio/webm')}
try:
    response = requests.post(url, files=files)
    print(f"Status: {response.status_code}")
    print(f"Response: {response.text}")
except Exception as e:
    print(f"Error: {e}")
