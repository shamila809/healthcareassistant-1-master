import { Component, Input, Output, EventEmitter, inject, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RecordingService, RecordingState } from '../../../services/recording.service';
import { ConsultationService } from '../../../services/consultation.service';
import { FirestoreService, MedicalRecord } from '../../../services/firestore.service';
import { AuthService } from '../../../services/auth.service';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-consultation-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (isOpen) {
      <div class="modal-overlay" (click)="closeModal()">
        <div class="modal-card glass" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h2>Consultation: {{ patient?.fullName || patient?.patientName || 'Patient' }}</h2>
            <button class="close-btn" (click)="closeModal()">&times;</button>
          </div>

          <div class="modal-body">
            <!-- Step 1: Recording -->
            @if (stage === 'recording') {
              <div class="recording-flow">
                <div class="status-indicator" [class.active]="state.isRecording">
                  @if (state.isRecording) {
                    <span class="pulse-red"></span>
                    <span class="timer">{{ state.duration }}s</span>
                    <p>Recording patient consultation...</p>
                  } @else {
                    <p>Ready to start recording.</p>
                  }
                </div>

                <div class="controls">
                  @if (!state.isRecording) {
                    <button class="btn-primary start-btn" (click)="start()">
                      <span class="icon">🎤</span> Start Recording
                    </button>
                  } @else {
                    <button class="btn-danger stop-btn" (click)="stop()">
                      <span class="icon">🛑</span> Stop & Process
                    </button>
                  }
                </div>
              </div>
            }

            <!-- Step 2: Processing -->
            @if (stage === 'processing') {
              <div class="processing-flow">
                <div class="spinner"></div>
                <h3>AI is processing the consultation...</h3>
                <p>Extracting diagnosis and prescriptions.</p>
              </div>
            }

            <!-- Step 3: Results -->
            @if (stage === 'results') {
               <div class="results-flow">
                  <div class="success-banner">
                    Consultation Processed Successfully
                  </div>
                  <div class="result-actions">
                    <button class="btn-primary" (click)="viewFullResults()">Review & Save</button>
                  </div>
               </div>
            }
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.4); backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; z-index: 2000; animation: fadeIn 0.3s; }
    .modal-card { width: 90%; max-width: 500px; background: white; border-radius: 2rem; padding: 2.5rem; display: flex; flex-direction: column; gap: 2rem; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25); }
    .modal-header { display: flex; justify-content: space-between; align-items: center; }
    .modal-header h2 { margin: 0; font-size: 1.5rem; color: #1e293b; }
    .close-btn { background: none; border: none; font-size: 2rem; color: #94a3b8; cursor: pointer; }

    .recording-flow, .processing-flow, .results-flow { display: flex; flex-direction: column; align-items: center; gap: 2rem; padding: 2rem 0; }
    
    .status-indicator { text-align: center; }
    .timer { font-size: 3rem; font-weight: 800; color: #1e293b; display: block; margin: 1rem 0; }
    .pulse-red { display: inline-block; width: 12px; height: 12px; background: #ef4444; border-radius: 50%; animation: pulse 1.5s infinite; margin-right: 0.5rem; }

    .btn-primary, .btn-danger { display: flex; align-items: center; gap: 0.75rem; padding: 1rem 2rem; border-radius: 1rem; border: none; font-weight: 700; cursor: pointer; transition: all 0.2s; font-size: 1.1rem; }
    .btn-primary { background: #3b82f6; color: white; }
    .btn-primary:hover { transform: scale(1.05); background: #2563eb; }
    .btn-danger { background: #ef4444; color: white; }
    .btn-danger:hover { transform: scale(1.05); background: #dc2626; }

    .spinner { width: 4rem; height: 4rem; border: 4px solid #f1f5f9; border-top-color: #3b82f6; border-radius: 50%; animation: spin 1s linear infinite; }
    
    @keyframes spin { to { transform: rotate(360deg); } }
    @keyframes pulse { 0% { transform: scale(0.95); opacity: 1; } 50% { transform: scale(1.1); opacity: 0.7; } 100% { transform: scale(0.95); opacity: 1; } }
    @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }

    .success-banner { background: #dcfce7; color: #166534; padding: 1rem; border-radius: 1rem; font-weight: 600; width: 100%; text-align: center; }
  `]
})
export class ConsultationModalComponent implements OnInit, OnDestroy {
  @Input() isOpen = false;
  @Input() patientView: any = null;
  @Output() close = new EventEmitter<void>();
  @Output() resultGenerated = new EventEmitter<any>();

  private recordingService = inject(RecordingService);
  private consultationService = inject(ConsultationService);
  private firestoreService = inject(FirestoreService);
  private authService = inject(AuthService);

  stage: 'recording' | 'processing' | 'results' = 'recording';
  state: RecordingState = { isRecording: false, isProcessing: false, duration: 0 };
  private subs = new Subscription();

  ngOnInit() {
    this.subs.add(this.recordingService.state$.subscribe((s: RecordingState) => {
      this.state = s;
      if (s.isProcessing) this.stage = 'processing';
    }));

    this.subs.add(this.recordingService.audioResult$.subscribe((blob: Blob) => {
      this.processAudio(blob);
    }));
  }

  ngOnDestroy() {
    this.subs.unsubscribe();
  }

  get patient() {
    return this.patientView;
  }

  async start() {
    await this.recordingService.startRecording();
  }

  stop() {
    this.recordingService.stopRecording();
  }

  processAudio(blob: Blob) {
    if (blob.size < 1000) {
      console.warn("Recorded audio is too short or empty.");
      alert("No audio data was captured. Please try recording again.");
      this.stage = 'recording';
      this.recordingService.resetState();
      return;
    }

    this.consultationService.processAudio(blob).subscribe({
      next: async (res: any) => {
        if (res.success && res.data) {
          await this.saveResultToFirestore(res.data);
          this.stage = 'results';
          this.resultGenerated.emit(res.data);
          // Automatically transition to parent result modal
          setTimeout(() => this.closeModal(), 800);
        } else {
          throw new Error(res.message || "Failed to process audio");
        }
      },
      error: (err: any) => {
        console.error("Processing failed", err);
        alert("Audio processing failed. Please try again.");
        this.stage = 'recording';
        this.recordingService.resetState();
      }
    });
  }

  private async saveResultToFirestore(data: any) {
    const user = this.authService.currentUser;
    if (!user || !this.patientView) return;

    const doctorProfile = await this.firestoreService.getUserProfile(user.uid);
    const doctorName = doctorProfile?.fullName || user.email?.split('@')[0] || 'Doctor';
    const patientName = this.patientView.fullName || this.patientView.patientName || 'Patient';

    const record: MedicalRecord = {
      patientId: this.patientView.patientId || this.patientView.uid,
      patientName: patientName,
      doctorId: user.uid,
      doctorName: doctorName,
      date: new Date(),
      diagnosis: data.extracted_data?.diseases?.join(', ') || 'Consultation Results',
      symptoms: data.extracted_data?.symptoms || [],
      cause: data.extracted_data?.cause || '',
      prescription: data.extracted_data?.medicines || [],
      transcription: data.transcription || '',
      additionalNotes: data.care_suggestions || ''
    };

    try {
      await this.firestoreService.addMedicalRecord(record);

      // Training simulation: update knowledge base with this new case
      this.consultationService.updateKnowledgeBase(record).subscribe({
        next: () => console.log("AI Knowledge Base updated with new case"),
        error: (err) => console.error("Failed to update AI Knowledge Base", err)
      });

      // If there's an appointment ID, mark it as completed
      if (this.patientView.id) {
        await this.firestoreService.updateAppointmentStatus(this.patientView.id, 'completed');
      }

      console.log("Record saved to Firestore successfully");
    } catch (err) {
      console.error("Failed to save record to Firestore", err);
    }
  }

  viewFullResults() {
    this.closeModal();
  }

  closeModal() {
    this.recordingService.resetState();
    this.stage = 'recording';
    this.close.emit();
  }
}
