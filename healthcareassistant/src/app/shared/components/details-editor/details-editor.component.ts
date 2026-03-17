import { Component, Input, Output, EventEmitter, OnInit, OnChanges, SimpleChanges, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ConsultationService } from '../../../services/consultation.service';
import { FirestoreService, MedicalRecord } from '../../../services/firestore.service';

@Component({
  selector: 'app-details-editor',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './details-editor.component.html',
  styleUrl: './details-editor.component.scss'
})
export class DetailsEditorComponent implements OnChanges {
  @Input() isOpen = false;
  @Input() consultationId: string | undefined;
  @Input() initialData: any = null;

  @Output() close = new EventEmitter<void>();
  @Output() saved = new EventEmitter<any>();

  patientName = '';
  patientAge = '';
  consultationDate = '';
  customDisease = '';
  medicines: any[] = [];
  saving = false;

  private consultationService = inject(ConsultationService);
  private firestoreService = inject(FirestoreService);

  ngOnChanges(changes: SimpleChanges) {
    if (changes['isOpen'] && this.isOpen) {
      this.initData();
    }
  }

  initData() {
    // Check if it's the old nested structure or new flat structure
    const isNew = !!this.initialData?.diagnosis || !!this.initialData?.transcription;

    if (isNew) {
      this.patientName = ''; // Records are now strictly about the consult, patient info is in the user profile
      this.consultationDate = this.initialData.date instanceof Date
        ? this.initialData.date.toISOString().split('T')[0]
        : new Date(this.initialData.date).toISOString().split('T')[0];
      this.customDisease = this.initialData.diagnosis || '';
      this.medicines = this.initialData.prescription ? JSON.parse(JSON.stringify(this.initialData.prescription)) : [];
    } else {
      const pInfo = this.initialData?.patient_info || {};
      const eData = this.initialData?.extracted_data || {};
      this.patientName = pInfo.name || '';
      this.patientAge = pInfo.age || '';
      this.consultationDate = pInfo.date || new Date().toISOString().split('T')[0];
      this.customDisease = eData.custom_disease || eData.diseases?.[0] || '';
      this.medicines = eData.medicines ? JSON.parse(JSON.stringify(eData.medicines)) : [];
    }
  }

  handleAdd() {
    this.medicines.push({ name: '', dosage: '', frequency: '', timing: '', duration: '', source: 'manual' });
  }

  handleRemove(index: number) {
    this.medicines.splice(index, 1);
  }

  async handleSave() {
    this.saving = true;
    try {
      const payload = {
        patient_name: this.patientName,
        patient_age: this.patientAge,
        consultation_date: this.consultationDate,
        custom_disease: this.customDisease,
        medicines: this.medicines
      };

      if (this.consultationId) {
        const updates: Partial<MedicalRecord> = {
          date: new Date(this.consultationDate),
          diagnosis: this.customDisease,
          prescription: this.medicines
        };

        await this.firestoreService.updateMedicalRecord(this.consultationId, updates);
        this.saved.emit(updates);
        this.onClose();
      } else {
        // Edge case: Editing a new recording not yet in history
        this.saved.emit(payload);
        this.onClose();
        this.saving = false;
      }

    } catch (error) {
      console.error("Failed to save details", error);
      alert("Failed to save changes.");
      this.saving = false;
    }
  }

  onClose() {
    this.close.emit();
  }
}
