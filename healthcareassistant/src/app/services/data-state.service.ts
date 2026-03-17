import { Injectable, inject, signal, computed } from '@angular/core';
import { FirestoreService, MedicalRecord, Appointment, Reminder } from './firestore.service';
import { AuthService } from './auth.service';
import { Observable, Subscription, filter, switchMap, take, tap, of, catchError, map } from 'rxjs';
import { toObservable } from '@angular/core/rxjs-interop';

@Injectable({
  providedIn: 'root'
})
export class DataStateService {
  private firestoreService = inject(FirestoreService);
  private authService = inject(AuthService);

  // Reactive State (Signals)
  history = signal<MedicalRecord[]>([]);
  appointments = signal<Appointment[]>([]);
  prescriptions = computed(() => 
    this.history().filter(r => r.prescription && r.prescription.length > 0)
  );
  
  // Observables for backward compatibility or async pipes
  history$ = toObservable(this.history);
  appointments$ = toObservable(this.appointments);
  prescriptions$ = toObservable(this.prescriptions);

  loadingHistory = signal(false);
  loadingAppointments = signal(false);

  private historySub?: Subscription;
  private apptSub?: Subscription;

  constructor() {
    this.init();
  }

  private init() {
    this.authService.user$.pipe(
      filter(user => !!user)
    ).subscribe(user => {
      this.refreshAll(user!.uid);
    });
  }

  getDoctors(): Observable<any[]> {
    return this.firestoreService.getUsersByRole('doctor');
  }

  refreshAll(userId: string) {
    this.fetchHistory(userId);
    this.fetchAppointments(userId);
  }

  private fetchHistory(userId: string) {
    if (this.historySub) this.historySub.unsubscribe();
    this.loadingHistory.set(true);
    
    this.historySub = this.firestoreService.getPatientMedicalHistory(userId).subscribe({
      next: (data) => {
        this.history.set(data);
        this.loadingHistory.set(false);
      },
      error: (err) => {
        console.error('DataState: History fetch failed', err);
        this.loadingHistory.set(false);
      }
    });
  }

  private fetchAppointments(userId: string) {
    if (this.apptSub) this.apptSub.unsubscribe();
    this.loadingAppointments.set(true);

    this.apptSub = this.firestoreService.getPatientAppointments(userId).subscribe({
      next: (data) => {
        this.appointments.set(data);
        this.loadingAppointments.set(false);
      },
      error: (err) => {
        console.error('DataState: Appts fetch failed', err);
        this.loadingAppointments.set(false);
      }
    });
  }

  clear() {
    this.history.set([]);
    this.appointments.set([]);
    this.historySub?.unsubscribe();
    this.apptSub?.unsubscribe();
  }
}
