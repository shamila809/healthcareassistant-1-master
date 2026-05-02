import { Component, OnInit, OnDestroy, inject, signal, computed, NgZone } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { ConsultationService } from '../services/consultation.service';
import { FirestoreService, MedicalRecord } from '../services/firestore.service';

import { ResultModalComponent } from '../shared/components/result-modal/result-modal.component';
import { DetailsEditorComponent } from '../shared/components/details-editor/details-editor.component';
import { ExtractedDataModalComponent } from '../shared/components/extracted-data-modal/extracted-data-modal.component';
import { PatientDashboardComponent } from './patient-dashboard/patient-dashboard.component';
import { DoctorDashboardV2Component } from './doctor-dashboard/doctor-dashboard.component';
import { UpdatePasswordModalComponent } from '../shared/components/update-password-modal/update-password-modal.component';
import { Subscription } from 'rxjs';
import { filter, map } from 'rxjs/operators';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    ResultModalComponent,
    DetailsEditorComponent,
    ExtractedDataModalComponent,
    PatientDashboardComponent,
    DoctorDashboardV2Component,
    UpdatePasswordModalComponent
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss'
})
export class DashboardComponent implements OnInit, OnDestroy {
  stats = { consultations: 0, schedule: 0 };
  recentHistory: any[] = [];
  private router = inject(Router);
  public authService = inject(AuthService);
  private route = inject(ActivatedRoute);
  private consultationService = inject(ConsultationService);
  private firestoreService = inject(FirestoreService);
  private ngZone = inject(NgZone);
  private subs = new Subscription();

  // Reactive User State
  user = toSignal(this.authService.user$);
  userRole = signal<'doctor' | 'patient' | 'loading'>('loading');

  // Result Modal State
  modalOpen = false;
  isProcessing = false;
  resultData: any = null;
  resultMessage: string = '';
  prescriptionModalOpen = false;

  // Editor Modal State
  editorOpen = false;
  editingItem: any = null;

  // Table Modal State
  tableOpen = false;
  tableData: any = null;

  // Password State
  weakPasswordWarning = false;
  passwordModalOpen = false;

  ngOnInit() {
    this.subs.add(
      this.route.queryParams.subscribe(params => {
        if (params['openPrescriptions'] === 'true') {
          this.prescriptionModalOpen = true;
        }
      })
    );

    if (history.state && history.state.weakPasswordWarning) {
      this.weakPasswordWarning = true;
    }

    this.subs.add(
      this.authService.user$.subscribe(user => {
        if (user) {
          this.ngZone.run(() => {
            this.fetchUserRole(user.uid);
            this.subscribeToFirestoreData(user.uid);
          });
        } else {
          this.ngZone.run(() => {
            this.userRole.set('loading');
          });
        }
      })
    );
  }

  ngOnDestroy() {
    this.subs.unsubscribe();
  }

  subscribeToFirestoreData(uid: string) {
    this.subs.add(
      this.firestoreService.getPatientMedicalHistory(uid).subscribe((history: MedicalRecord[]) => {
        this.recentHistory = history.slice(0, 3);
        this.stats.consultations = history.length;
      })
    );
  }

  async fetchUserRole(uid: string) {
    try {
      const role = await this.authService.getUserRole(uid);
      this.ngZone.run(() => {
        this.userRole.set(role);
      });
    } catch (error) {
      console.error('Error fetching user role', error);
      this.ngZone.run(() => {
        this.userRole.set('patient'); // Fallback
      });
    }
  }

  openConsultationResults(data: any) {
    this.resultData = data;
    this.modalOpen = true;
    this.isProcessing = false;
  }

  // Interactions
  openEditor(item: any) {
    this.editingItem = item;
    this.editorOpen = true;
  }

  openTable(data: any) {
    this.tableData = data;
    this.tableOpen = true;
  }

  openPasswordModal() {
    this.passwordModalOpen = true;
  }

  onPasswordUpdated() {
    this.weakPasswordWarning = false;
  }

  handleDetailsSaved(newPayload: any) {
    this.editorOpen = false;
  }

  goToHistory() {
    this.router.navigate(['/history']);
  }

  logout() {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
