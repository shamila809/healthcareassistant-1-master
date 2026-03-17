import { Component, OnInit, inject, signal, computed, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { ConsultationViewComponent } from '../shared/components/consultation-view/consultation-view.component';
import { DetailsEditorComponent } from '../shared/components/details-editor/details-editor.component';
import { ExtractedDataModalComponent } from '../shared/components/extracted-data-modal/extracted-data-modal.component';
import { ConsultationService } from '../services/consultation.service';
import { FirestoreService, MedicalRecord } from '../services/firestore.service';
import { AuthService } from '../services/auth.service';

import { ResultModalComponent } from '../shared/components/result-modal/result-modal.component';

@Component({
  selector: 'app-history',
  standalone: true,
  imports: [CommonModule, FormsModule, ResultModalComponent, DetailsEditorComponent, ExtractedDataModalComponent],
  templateUrl: './history.component.html',
  styleUrl: './history.component.scss'
})
export class HistoryComponent implements OnInit {
  // Reactive State
  history = signal<MedicalRecord[]>([]);
  searchQuery = signal<string>('');
  currentUserRole = signal<string>('');

  filteredHistory = computed(() => {
    const rawHistory = this.history();
    const query = this.searchQuery().toLowerCase();

    if (!query) return rawHistory;

    return rawHistory.filter(item =>
      (item.diagnosis?.toLowerCase().includes(query)) ||
      (item.transcription?.toLowerCase().includes(query)) ||
      (item.patientName?.toLowerCase().includes(query)) ||
      (item.doctorName?.toLowerCase().includes(query))
    );
  });

  currentPage = 1;
  pageSize = 5;
  totalRecords = 0;
  hasMore = false;

  private router = inject(Router);
  private firestoreService = inject(FirestoreService);
  private authService = inject(AuthService);
  private ngZone = inject(NgZone);

  // Modal states
  viewModalOpen = false;
  selectedRecord: any = null;
  editorOpen = false;
  editingItem: any = null;
  tableOpen = false;
  tableData: any = null;

  ngOnInit() {
    this.fetchHistory();
  }

  fetchHistory() {
    this.authService.user$.subscribe(async user => {
      if (!user) return;

      try {
        const role = await this.authService.getUserRole(user.uid);
        this.ngZone.run(() => {
          this.currentUserRole.set(role);
        });

        const history$ = role === 'doctor'
          ? this.firestoreService.getDoctorConsultationHistory(user.uid)
          : this.firestoreService.getPatientMedicalHistory(user.uid);

        history$.subscribe({
          next: (data: MedicalRecord[]) => {
            this.ngZone.run(() => {
              this.history.set(data);
              this.totalRecords = data.length;
              this.hasMore = false;
              console.log(`${role === 'doctor' ? 'Consultation' : 'Medical'} history fetched successfully`, data);
            });
          },
          error: (err: any) => console.error('Failed to fetch history', err)
        });
      } catch (err) {
        console.error('Failed to get user role', err);
      }
    });
  }

  onSearch(event: any) {
    this.searchQuery.set(event.target.value);
  }

  loadMore() {
    this.currentPage++;
    this.fetchHistory();
  }

  openEditor(item: any) {
    this.editingItem = item;
    this.editorOpen = true;
  }

  openTable(data: any) {
    this.tableData = data;
    this.tableOpen = true;
  }

  async handleDeleteHistory(id: string) {
    if (confirm("Are you sure you want to delete this consultation record?")) {
      try {
        await this.firestoreService.deleteMedicalRecord(id);
        this.ngZone.run(() => {
          this.history.update(h => h.filter(item => item.id !== id));
        });
      } catch (err) {
        console.error("Failed to delete record", err);
        alert("Failed to delete record.");
      }
    }
  }

  handleDetailsSaved(updates: Partial<MedicalRecord>) {
    this.ngZone.run(() => {
      this.history.update(h => h.map(item => {
        if (item.id === this.editingItem.id) {
          return { ...item, ...updates };
        }
        return item;
      }));
    });
  }

  viewConsultation(record: any) {
    this.selectedRecord = record;
    this.viewModalOpen = true;
  }

  deleteRecord(id: string) {
    this.handleDeleteHistory(id);
  }

  formatDate(date: any) {
    if (!date) return '';
    const d = date instanceof Date ? date : new Date(date);
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  }

  goBack() {
    this.router.navigate(['/dashboard']);
  }
}

