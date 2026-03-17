import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { FirestoreService, MedicalRecord } from './firestore.service';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root'
})
export class ConsultationService {
  private http = inject(HttpClient);
  private firestoreService = inject(FirestoreService);
  private authService = inject(AuthService);

  private apiUrl = 'http://127.0.01:8000/api/consultation';

  processAudio(audioBlob: Blob): Observable<any> {
    const formData = new FormData();
    formData.append('audio_file', audioBlob, 'consultation.webm');
    return this.http.post(`${this.apiUrl}/process`, formData);
  }

  updateKnowledgeBase(data: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/update-knowledge`, data);
  }

  async saveClinicalResult(data: any, patientInfo: any): Promise<MedicalRecord | null> {
    const user = this.authService.currentUser;
    if (!user || !patientInfo) return null;

    const doctorProfile = await this.firestoreService.getUserProfile(user.uid);
    const doctorName = doctorProfile?.fullName || user.email?.split('@')[0] || 'Doctor';
    const patientName = patientInfo.fullName || patientInfo.patientName || 'Patient';

    const record: MedicalRecord = {
      patientId: patientInfo.patientId || patientInfo.uid,
      patientName: patientName,
      doctorId: user.uid,
      doctorName: doctorName,
      date: new Date(),
      diagnosis: data.extracted_data?.diseases?.join(', ') || 'General Consultation',
      symptoms: data.extracted_data?.symptoms || [],
      cause: data.extracted_data?.cause || '',
      prescription: data.extracted_data?.prescription || [],
      transcription: data.transcription || '',
      summary: data.summary || '',
      additionalNotes: data.care_suggestions || ''
    };

    try {
      if (!record.patientId) {
        console.error("Patient ID is missing, cannot save record");
        return null;
      }

      await this.firestoreService.addMedicalRecord(record);

      // Training simulation: update knowledge base
      this.updateKnowledgeBase(record).subscribe({
        next: () => console.log("AI Knowledge Base updated"),
        error: (err) => console.error("K-Base update failed", err)
      });

      // If there's an appointment ID, mark it as completed
      if (patientInfo.id) {
        await this.firestoreService.updateAppointmentStatus(patientInfo.id, 'completed');
      }

      return record;
    } catch (err) {
      console.error("Failed to save record", err);
      return null;
    }
  }

  explainConsultation(data: { clinical_summary: string, care_suggestions: string, prescription: string }): Observable<any> {
    const backendUrl = this.apiUrl.replace('/consultation', ''); // Get base API URL
    return this.http.post(`${backendUrl}/audio/explain-consultation`, data);
  }
}
