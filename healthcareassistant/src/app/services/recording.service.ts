import { Injectable } from '@angular/core';
import { Subject, Observable, BehaviorSubject } from 'rxjs';

export interface RecordingState {
    isRecording: boolean;
    isProcessing: boolean;
    duration: number;
}

@Injectable({
    providedIn: 'root'
})
export class RecordingService {
    private initialState: RecordingState = { isRecording: false, isProcessing: false, duration: 0 };
    private stateSubject = new BehaviorSubject<RecordingState>(this.initialState);
    state$ = this.stateSubject.asObservable();

    private audioResultSubject = new Subject<Blob>();
    audioResult$ = this.audioResultSubject.asObservable();

    private mediaRecorder: MediaRecorder | null = null;
    private audioChunks: Blob[] = [];
    private recordingInterval: any;

    async startRecording() {
        // Cleanup if already recording
        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
            this.mediaRecorder.stop();
        }
        if (this.recordingInterval) {
            clearInterval(this.recordingInterval);
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
                ? 'audio/webm;codecs=opus'
                : 'audio/webm';

            this.mediaRecorder = new MediaRecorder(stream, { mimeType });
            this.audioChunks = [];

            this.mediaRecorder.ondataavailable = (e) => {
                if (e.data.size > 0) this.audioChunks.push(e.data);
            };

            this.mediaRecorder.onstop = () => {
                const audioBlob = new Blob(this.audioChunks, { type: mimeType });
                this.audioResultSubject.next(audioBlob);
                stream.getTracks().forEach(track => track.stop());
            };

            this.mediaRecorder.start();
            this.stateSubject.next({ isRecording: true, isProcessing: false, duration: 0 });

            let duration = 0;
            this.recordingInterval = setInterval(() => {
                duration++;
                this.stateSubject.next({ isRecording: true, isProcessing: false, duration });
            }, 1000);

        } catch (err) {
            console.error("Mic access denied", err);
            throw err;
        }
    }

    stopRecording() {
        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
            try {
                this.mediaRecorder.stop();
            } catch(e) {
                console.error("Error stopping media recorder", e);
            }
        }
        if (this.recordingInterval) {
            clearInterval(this.recordingInterval);
            this.recordingInterval = null;
        }
        this.stateSubject.next({ isRecording: false, isProcessing: true, duration: 0 });
    }

    resetState() {
        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
            this.mediaRecorder.stop();
        }
        if (this.recordingInterval) {
            clearInterval(this.recordingInterval);
        }
        this.stateSubject.next(this.initialState);
    }
}
