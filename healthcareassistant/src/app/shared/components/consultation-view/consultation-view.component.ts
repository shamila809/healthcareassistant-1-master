import { Component, Input, Output, EventEmitter, inject, signal, OnDestroy } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { ConsultationService } from '../../../services/consultation.service';
import { SpeechService } from '../../../services/speech.service';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

@Component({
  selector: 'app-consultation-view',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './consultation-view.component.html',
  styleUrl: './consultation-view.component.scss'
})
export class ConsultationViewComponent implements OnDestroy {
  @Input() item: any;
  @Input() message: string = '';
  @Input() userRole: string = '';
  @Output() editDetails = new EventEmitter<any>();
  @Output() viewTable = new EventEmitter<any>();

  private consultationService = inject(ConsultationService);
  private speechService = inject(SpeechService);
  
  isExplaining = signal(false);
  cachedAudioUrl = signal<string | null>(null);

  get data() {
    return this.item || {};
  }

  get ext() {
    // Check if it's the old nested structure or new flat structure
    return this.item?.result?.extracted_data || this.item?.extracted_data || {
      medicines: this.item?.prescription || [],
      diseases: this.item?.diagnosis ? [this.item.diagnosis] : [],
      symptoms: this.item?.symptoms || [],
      cause: this.item?.cause || 'Infection'
    };
  }

  get cause() {
    return this.item?.cause || this.ext?.cause || 'Infection';
  }

  get diseases() {
    return this.ext.diseases || [];
  }

  get symptoms() {
    return this.ext.symptoms || [];
  }

  get medicines() {
    return this.ext.medicines || [];
  }

  onEditClick() {
    this.editDetails.emit(this.item);
  }

  onViewTableClick() {
    this.viewTable.emit(this.data);
  }

  copyTranscription() {
    if (this.data?.transcription) {
      navigator.clipboard.writeText(this.data.transcription);
      alert('Transcription copied to clipboard!');
    }
  }

  formatMedicalText(text: string) {
    if (!text) return '';
    
    // 1. Clean markdown bolding but keep some structure if needed
    let processed = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    
    // 2. Handle Lists: Convert lines starting with -, *, or • into <li> tags
    const lines = processed.split('\n');
    let inList = false;
    let htmlResult = '';

    lines.forEach(line => {
      const trimmedLine = line.trim();
      if (trimmedLine.startsWith('- ') || trimmedLine.startsWith('* ') || trimmedLine.startsWith('• ')) {
        if (!inList) {
          htmlResult += '<ul class="medical-list">';
          inList = true;
        }
        htmlResult += `<li>${trimmedLine.substring(2)}</li>`;
      } else if (trimmedLine === '') {
        if (inList) {
          htmlResult += '</ul>';
          inList = false;
        }
        htmlResult += '<div class="spacer-sm"></div>';
      } else {
        if (inList) {
          htmlResult += '</ul>';
          inList = false;
        }
        htmlResult += `<p class="medical-para">${trimmedLine}</p>`;
      }
    });

    if (inList) {
      htmlResult += '</ul>';
    }

    return htmlResult;
  }

  explainConsultation() {
    if (this.cachedAudioUrl()) {
      this.playAudio(this.cachedAudioUrl()!);
      return;
    }

    this.isExplaining.set(true);
    
    // Construct the data for the API
    const prescriptionStr = this.medicines
      .map((m: any) => `${m.name} (${m.dosage}, ${m.frequency})`)
      .join(', ') || 'No specific medications prescribed';
      
    const payload = {
      clinical_summary: this.formatMedicalText(this.data.summary || 'General health consultation'),
      care_suggestions: this.data.additionalNotes || 'Follow standard recovery protocols',
      prescription: prescriptionStr
    };

    this.consultationService.explainConsultation(payload).subscribe({
      next: (res: { success: boolean, audio_url?: string }) => {
        this.isExplaining.set(false);
        if (res.success && res.audio_url) {
          const fullUrl = res.audio_url;
          this.cachedAudioUrl.set(fullUrl);
          this.playAudio(fullUrl);
        }
      },
      error: (err: Error) => {
        this.isExplaining.set(false);
        console.error('Failed to get consultation explanation', err);
        alert('Could not generate speech explanation at this time.');
      }
    });
  }

  downloadPDF() {
    const doc = new jsPDF();
    const patientName = this.data.patientName || this.data.patient_info?.name || 'Patient';
    const doctorName = this.data.doctorName || 'Dr. Specialist';
    const consultationDate = new Date(this.data.timestamp?.seconds * 1000 || Date.now());
    const dateStr = new DatePipe('en-US').transform(consultationDate, 'dd-MM-yyyy') || '';

    // Header
    doc.setFontSize(22);
    doc.setTextColor(37, 99, 235); // Primary Blue
    doc.text('Consultation Report', 105, 20, { align: 'center' });

    doc.setDrawColor(226, 232, 240);
    doc.line(20, 25, 190, 25);

    // Basic Info
    doc.setFontSize(12);
    doc.setTextColor(30, 41, 59); // Dark Slate
    doc.setFont('helvetica', 'bold');
    doc.text(`Patient:`, 20, 35);
    doc.setFont('helvetica', 'normal');
    doc.text(patientName, 45, 35);

    doc.setFont('helvetica', 'bold');
    doc.text(`Doctor:`, 20, 42);
    doc.setFont('helvetica', 'normal');
    doc.text(doctorName, 45, 42);

    doc.setFont('helvetica', 'bold');
    doc.text(`Date:`, 20, 49);
    doc.setFont('helvetica', 'normal');
    doc.text(dateStr, 45, 49);

    let currentY = 60;

    // Clinical Insight
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(37, 99, 235);
    doc.text('Clinical Insight', 20, currentY);
    currentY += 8;

    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');

    const symptomsText = `Symptoms: ${this.symptoms.join(', ') || 'N/A'}`;
    const diagnosisText = `Diagnosis: ${this.diseases.join(', ') || 'Processing'}`;
    const etiologyText = `Etiology: ${this.cause}`;

    doc.text(symptomsText, 25, currentY);
    currentY += 6;
    doc.text(diagnosisText, 25, currentY);
    currentY += 6;
    doc.text(etiologyText, 25, currentY);
    currentY += 12;

    // Clinical Summary
    if (this.data.summary) {
        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(37, 99, 235);
        doc.text('Clinical Summary', 20, currentY);
        currentY += 8;

        doc.setFontSize(10);
        doc.setTextColor(51, 65, 85);
        doc.setFont('helvetica', 'normal');
        
        const splitSummary = doc.splitTextToSize(this.data.summary.replace(/\*\*/g, ''), 165);
        doc.text(splitSummary, 25, currentY);
        currentY += (splitSummary.length * 5) + 8;
    }

    // Care Suggestions
    const careText = this.data.careSuggestions || this.data.additionalNotes;
    if (careText) {
        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(5, 150, 105); // Emerald
        doc.text('Care Suggestions', 20, currentY);
        currentY += 8;

        doc.setFontSize(10);
        doc.setTextColor(51, 65, 85);
        doc.setFont('helvetica', 'normal');

        const splitCare = doc.splitTextToSize(careText.replace(/\*\*/g, '').replace(/[•*-] /g, '  • '), 165);
        doc.text(splitCare, 25, currentY);
        currentY += (splitCare.length * 5) + 12;
    }

    // Prescription Table
    if (this.medicines.length > 0) {
        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(37, 99, 235);
        doc.text('Prescription', 20, currentY);
        currentY += 5;

        autoTable(doc, {
            startY: currentY,
            head: [['Medicine', 'Dosage', 'Frequency', 'Duration']],
            body: this.medicines.map((m: any) => [m.name, m.dosage, m.frequency, m.duration]),
            headStyles: { fillColor: [37, 99, 235] },
            margin: { left: 20, right: 20 }
        });
    }

    // Footer Disclaimer
    const pageCount = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text('Disclaimer: This report is for informational purposes only. Consult your doctor for treatment decisions.', 105, 290, { align: 'center' });
    }

    const filename = `consultation_report_${patientName.toLowerCase().replace(/\s+/g, '_')}_${dateStr}.pdf`;
    doc.save(filename);
  }

  private playAudio(url: string) {
    this.speechService.playAudio(url);
  }

  ngOnDestroy() {
    this.speechService.stopAll();
  }
}
