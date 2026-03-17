import { Component, OnInit, inject, NgZone, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { trigger, transition, style, animate, query, stagger } from '@angular/animations';
import { FirestoreService, Appointment, MedicalRecord, Reminder, MedicineLog } from '../../services/firestore.service';
import { AuthService } from '../../services/auth.service';
import { DataStateService } from '../../services/data-state.service';
import { ReminderService } from '../../services/reminder.service';
import { ReminderEngineService } from '../../services/reminder-engine.service';
import { Observable, of, from, combineLatest } from 'rxjs';
import { filter, switchMap, catchError, map, tap, take } from 'rxjs/operators';

@Component({
  selector: 'app-patient-dashboard',
  standalone: true,
  imports: [CommonModule],
  animations: [
    trigger('shrinkOut', [
      transition(':leave', [
        style({ height: '*', opacity: 1, transform: 'scale(1)', marginBottom: '*' }),
        animate('300ms cubic-bezier(0.4, 0, 0.2, 1)', 
          style({ height: 0, opacity: 0, transform: 'scale(0.95)', marginBottom: 0, padding: 0 }))
      ])
    ]),
    trigger('listAnimation', [
      transition('* => *', [
        query(':enter', [
          style({ opacity: 0, transform: 'translateY(10px)' }),
          stagger(50, [
            animate('300ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))
          ])
        ], { optional: true })
      ])
    ])
  ],
  template: `
    <div class="patient-dashboard-premium">
      <!-- Top Row: Profile & Quick Stats -->
      <div class="top-row">
        <section class="profile-card-compact glass">
          <div class="p-header-main">
            <div class="p-avatar-large">P</div>
            <div class="p-title">
               <h2>{{ userProfile?.fullName || 'Patient' }}</h2>
               <p>{{ userProfile?.email }}</p>
            </div>
          </div>
          <div class="p-stats-grid">
            <div class="ps-item">
              <label>Blood Group</label>
              <span class="blood-group-tag">{{ userProfile?.bloodGroup || 'N/A' }}</span>
            </div>
            <div class="ps-item">
              <label>Age</label>
              <span>{{ userProfile?.age || 'N/A' }}y</span>
            </div>
            <div class="ps-item">
              <label>Height</label>
              <span>{{ userProfile?.height || 'N/A' }} <small>cm</small></span>
            </div>
            <div class="ps-item">
              <label>Weight</label>
              <span>{{ userProfile?.weight || 'N/A' }} <small>kg</small></span>
            </div>
          </div>
        </section>
      </div>

      <div class="main-content-grid">
        <!-- Reminders Section (Patient Only) -->
        <div class="col-reminders">
          <section class="reminders-card glass">
            <div class="section-heading">
              <h3>💊 Today's Medications</h3>
              <div class="header-actions">
                <button class="btn-test-notif" (click)="testNotification()">Test Notification</button>
                <span class="adherence-badge">{{ overallAdherence() }}% Adherence</span>
              </div>
            </div>


            <div class="reminders-list" [@listAnimation]="(todaysReminders$ | async)?.length">
              @for (rem of (todaysReminders$ | async); track rem.id) {
                <div class="reminder-item" @shrinkOut>
                  <div class="rem-time">
                    <span class="alarm-icon">⏰</span>
                    <strong>{{ formatTime(rem.time) }}</strong>
                  </div>
                  <div class="rem-info">
                    <span class="rem-med">{{ rem.medicine }}</span>
                    <span class="rem-dose">{{ rem.dosage }}</span>
                  </div>
                  <button class="btn-taken" (click)="markAsTaken(rem)">
                    Mark as Taken
                  </button>
                </div>
              } @empty {
                <div class="empty-reminders success-state">
                  <div class="success-icon">🎉</div>
                  <p>All medications for today have been taken. Great job!</p>
                </div>
              }
            </div>

            <div class="adherence-tracker" style="margin-top: 2rem;">
               <label>Medication Insight</label>
               <div class="adherence-bars">
                 @for (stat of adherenceStats(); track stat.medicine) {
                   <div class="med-stat">
                     <div class="ms-info">
                       <span>{{ stat.medicine }}</span>
                       <small>{{ stat.adherence }}%</small>
                     </div>
                     <div class="ms-bar-bg">
                       <div class="ms-bar-fg" [style.width.%]="stat.adherence"></div>
                     </div>
                   </div>
                 }
               </div>
            </div>
          </section>

        </div>

        <!-- Right Column: Appointments & Booking -->
        <div class="col-calendar">
          <section class="sub-section">
            <div class="section-heading">
                <h3>Appointments</h3>
            </div>
            <div class="appointments-stack">
              @for (appt of (appointments$ | async); track appt.id) {
                <div class="appt-item-p glass" [class.pending]="appt.status === 'pending'">
                  <div class="appt-p-icon">👨‍⚕️</div>
                  <div class="appt-p-info">
                    <strong>Dr. {{ appt.doctorName }}</strong>
                    <span>{{ appt.date | date:'MMM d • h:mm a' }}</span>
                  </div>
                  <span class="status-badge" [class]="appt.status">{{ appt.status }}</span>
                </div>
              } @empty {
                <div class="empty-compact-p">No upcoming appointments.</div>
              }
            </div>
          </section>

          <section class="sub-section mt-15">
            <div class="section-heading">
                <h3>Find Doctors</h3>
            </div>
            <div class="doctors-compact-grid">
              @for (doctor of (doctors$ | async); track doctor.uid) {
                <div class="doc-card-mini glass">
                   <div class="doc-m-info">
                     <strong>Dr. {{ doctor.fullName || doctor.email?.split('@')?.[0] }}</strong>
                     <span class="spec">General Health</span>
                   </div>
                   <button class="btn-book-premium" (click)="bookAppointment(doctor)">Book</button>
                </div>
              }
            </div>
          </section>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .patient-dashboard-premium { display: flex; flex-direction: column; gap: 1.5rem; animation: slideUp 0.6s cubic-bezier(0.16, 1, 0.3, 1); }
    
    .top-row { display: grid; grid-template-columns: 1fr; }
    .profile-card-compact { padding: 1.5rem 2rem; border-radius: 1.5rem; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 2rem; border: 1px solid rgba(255,255,255,0.4); }
    
    .p-header-main { display: flex; align-items: center; gap: 1.25rem; }
    .p-avatar-large { width: 64px; height: 64px; border-radius: 18px; background: linear-gradient(135deg, var(--primary-blue), var(--accent-purple)); color: white; display: flex; align-items: center; justify-content: center; font-size: 1.8rem; font-weight: 800; }
    .p-title h2 { font-size: 1.5rem; margin: 0; color: var(--text-main); font-weight: 800; }
    .p-title p { font-size: 0.85rem; color: var(--text-muted); margin: 0; font-weight: 500; }

    .p-stats-grid { display: flex; gap: 2.5rem; }
    .ps-item { display: flex; flex-direction: column; }
    .ps-item label { font-size: 0.7rem; color: var(--text-muted); font-weight: 700; text-transform: uppercase; margin-bottom: 2px; }
    .ps-item span { font-size: 1.2rem; font-weight: 800; color: var(--text-main); letter-spacing: -0.02em; }
    .ps-item small { font-size: 0.75rem; font-weight: 600; color: var(--text-muted); }
    .blood-group-tag { color: #ef4444 !important; }

    .main-content-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }
    @media (max-width: 1100px) { .main-content-grid { grid-template-columns: 1fr; } }

    .col-reminders { display: flex; flex-direction: column; gap: 1.5rem; }
    .reminders-card { padding: 1.5rem; border-radius: 1.5rem; background: rgba(255, 255, 255, 0.7); }
    .adherence-badge { font-size: 0.75rem; font-weight: 800; color: #059669; background: #ecfdf5; padding: 4px 10px; border-radius: 8px; }
    
    .reminders-list { display: flex; flex-direction: column; gap: 1rem; margin-top: 1rem; }
    .reminder-item { display: flex; align-items: center; justify-content: space-between; padding: 1rem; background: white; border-radius: 1rem; border: 1px solid #f1f5f9; transition: all 0.2s; }
    .reminder-item.taken { opacity: 0.6; background: #f8fafc; border-color: #e2e8f0; }
    
    .rem-time { display: flex; align-items: center; gap: 0.5rem; min-width: 100px; }
    .alarm-icon { font-size: 1.1rem; }
    .rem-time strong { font-size: 1rem; color: #1e293b; }
    
    .rem-info { flex: 1; display: flex; flex-direction: column; padding: 0 1rem; }
    .rem-med { font-size: 0.95rem; font-weight: 700; color: #1e293b; }
    .rem-dose { font-size: 0.8rem; color: #64748b; font-weight: 600; }
    
    .btn-taken { background: white; border: 2px solid #3b82f6; color: #3b82f6; padding: 6px 14px; border-radius: 8px; font-weight: 700; font-size: 0.8rem; cursor: pointer; transition: all 0.2s; }
    .btn-taken:hover:not(:disabled) { background: #3b82f6; color: white; }
    .btn-taken:disabled { border-color: #10b981; color: #10b981; cursor: default; }

    .adherence-tracker label { font-size: 0.7rem; font-weight: 800; text-transform: uppercase; color: #94a3b8; display: block; margin-bottom: 0.75rem; letter-spacing: 0.05em; }
    .adherence-bars { display: flex; flex-direction: column; gap: 0.75rem; }
    .med-stat { display: flex; flex-direction: column; gap: 0.25rem; }
    .ms-info { display: flex; justify-content: space-between; align-items: center; font-size: 0.85rem; font-weight: 700; color: #475569; }
    .ms-bar-bg { height: 6px; background: #f1f5f9; border-radius: 3px; overflow: hidden; }
    .ms-bar-fg { height: 100%; background: linear-gradient(90deg, #10b981, #34d399); border-radius: 3px; transition: width 1s ease-out; }

    .section-divider { height: 1px; background: #f1f5f9; margin: 0.5rem 0; }

    .empty-reminders.success-state {
      text-align: center;
      padding: 2.5rem 1.5rem;
      background: #f0fdf4;
      border: 2px dashed #86efac;
      border-radius: 1.25rem;
      animation: fadeIn 0.5s ease-out;

      .success-icon { font-size: 2.5rem; margin-bottom: 0.75rem; }
      p { font-size: 0.95rem; font-weight: 700; color: #166534; margin: 0; }
    }

    @keyframes fadeIn { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }

    .section-heading { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
    .section-heading h3 { font-size: 1.15rem; font-weight: 800; color: var(--text-main); }
    .count-tag { font-size: 0.7rem; background: rgba(59, 130, 246, 0.1); color: var(--primary-blue); padding: 2px 8px; border-radius: 6px; font-weight: 700; }

    .header-actions { display: flex; align-items: center; gap: 1rem; }
    .btn-test-notif { background: rgba(59, 130, 246, 0.1); color: #3b82f6; border: 1px solid rgba(59, 130, 246, 0.2); padding: 4px 10px; border-radius: 8px; font-size: 0.7rem; font-weight: 700; cursor: pointer; transition: all 0.2s; }
    .btn-test-notif:hover { background: #3b82f6; color: white; }


    .col-records { display: flex; flex-direction: column; height: 500px; }
    .history-list-compact { display: flex; flex-direction: column; gap: 1.25rem; overflow-y: auto; flex: 1; padding: 0.5rem 1rem 0.5rem 0.25rem; }
    .record-card-compact { padding: 1.5rem; border-radius: 1.5rem; border: 1px solid rgba(255,255,255,0.6); background: rgba(255,255,255,0.5); backdrop-filter: blur(8px); transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1); box-shadow: 0 4px 12px rgba(0,0,0,0.02); }
    .record-card-compact:hover { transform: translateY(-4px); background: white; box-shadow: 0 12px 24px -8px rgba(0,0,0,0.06); border-color: rgba(59, 130, 246, 0.2); }
    .rc-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1rem; }
    .rc-main h4 { font-size: 1.15rem; margin: 0; font-weight: 800; color: #1e293b; letter-spacing: -0.01em; }
    .rc-date { font-size: 0.75rem; color: #64748b; font-weight: 700; text-transform: uppercase; letter-spacing: 0.02em; }
    
    /* ── Clinical Report Card (Synced with Doctor View) ── */
    .rc-summary-report { margin-bottom: 1.25rem; }
    .clinical-report-card { 
      background: #f9fafb; 
      border-radius: 1.2rem; 
      border: 1px solid #e5e7eb; 
      border-left: 5px solid #3b82f6; 
      padding: 1.75rem; 
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); 
      text-align: left; 
      font-family: 'Inter', system-ui, -apple-system, sans-serif;
    }
    .report-section { margin-bottom: 1.4rem; }
    .report-section:last-child { margin-bottom: 0; }
    .section-header { display: flex; align-items: center; gap: 0.7rem; margin-bottom: 0.5rem; }
    .section-icon { font-size: 1.2rem; }
    .section-label { 
      font-size: 0.85rem; 
      font-weight: 800; 
      color: #1e40af; 
      letter-spacing: 0.02em; 
      text-transform: uppercase;
    }
    .section-content { 
      font-size: 0.98rem; 
      color: #334155; 
      line-height: 1.8; 
      padding-left: 1.9rem; 
      font-style: normal;
      letter-spacing: -0.01em;
      white-space: pre-line;
    }

    .rc-cause { margin-bottom: 1.25rem; padding: 0 0.5rem; }
    .rc-cause label { font-size: 0.65rem; font-weight: 800; color: #94a3b8; text-transform: uppercase; display: block; margin-bottom: 0.4rem; letter-spacing: 0.05em; }
    .rc-cause p { font-size: 0.9rem; font-weight: 700; color: #1e293b; margin: 0; }
    .rc-notes { font-size: 0.85rem; color: #64748b; line-height: 1.5; margin-bottom: 1.25rem; font-style: italic; padding: 0 0.5rem; }
    
    .rc-medicines-table { margin-top: 1rem; border-top: 1px solid var(--border); padding-top: 1rem; overflow-x: auto; }
    .rc-medicines-table table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
    .rc-medicines-table th { text-align: left; font-size: 0.7rem; text-transform: uppercase; color: var(--text-muted); padding: 8px; border-bottom: 2px solid var(--border); }
    .rc-medicines-table td { padding: 8px; color: var(--text-main); border-bottom: 1px solid var(--border); }
    .rc-medicines-table tr:last-child td { border-bottom: none; }
    .rc-medicines-table td strong { color: var(--primary-blue); font-weight: 700; }

    .appointments-stack { display: flex; flex-direction: column; gap: 0.75rem; }
    .appt-item-p { display: flex; align-items: center; gap: 1rem; padding: 1rem; border-radius: 1.25rem; border: 1px solid rgba(255,255,255,0.2); }
    .appt-p-icon { width: 40px; height: 40px; background: rgba(59, 130, 246, 0.1); border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 1.2rem; }
    .appt-p-info { flex: 1; display: flex; flex-direction: column; }
    .appt-p-info strong { font-size: 0.95rem; color: var(--text-main); }
    .appt-p-info span { font-size: 0.75rem; color: var(--text-muted); font-weight: 600; }
    
    .status-badge { font-size: 0.65rem; font-weight: 800; text-transform: uppercase; padding: 4px 10px; border-radius: 6px; }
    .status-badge.pending { background: rgba(245, 158, 11, 0.1); color: #b45309; }
    .status-badge.completed { background: rgba(16, 185, 129, 0.1); color: #065f46; }

    .doctors-compact-grid { display: flex; flex-direction: column; gap: 0.75rem; }
    .doc-card-mini { display: flex; justify-content: space-between; align-items: center; padding: 1rem 1.25rem; border-radius: 1.25rem; border: 1px solid rgba(255,255,255,0.2); }
    .doc-m-info strong { font-size: 0.95rem; color: var(--text-main); display: block; }
    .spec { font-size: 0.7rem; color: var(--text-muted); font-weight: 600; }
    .btn-book-premium { background: var(--primary-blue); color: white; border: none; padding: 8px 16px; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 0.8rem; transition: all 0.2s; }
    .btn-book-premium:hover { background: #1d4ed8; transform: translateY(-2px); box-shadow: 0 4px 12px rgba(37, 99, 235, 0.3); }

    .mt-15 { margin-top: 1.5rem; }
    .empty-compact-p { text-align: center; padding: 2rem; color: var(--text-muted); font-size: 0.8rem; font-style: italic; border: 1px dashed var(--border); border-radius: 1.25rem; }

    @keyframes slideDown { from { transform: translateY(-10px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
    @keyframes slideUp { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
  `]
})
export class PatientDashboardComponent implements OnInit {
  private firestoreService = inject(FirestoreService);
  private authService = inject(AuthService);
  private dataState = inject(DataStateService);
  private reminderService = inject(ReminderService);
  private reminderEngine = inject(ReminderEngineService);
  private ngZone = inject(NgZone);

  medicalHistory$ = this.dataState.history$;
  appointments$ = this.dataState.appointments$;
  todaysReminders$!: Observable<Reminder[]>;
  doctors$!: Observable<any[]>;
  userProfile: any = null;

  testNotification() {
    this.reminderEngine.simulateNotification();
  }

  adherenceStats = signal<{medicine: string, adherence: number}[]>([]);
  overallAdherence = computed(() => {
    const stats = this.adherenceStats();
    if (stats.length === 0) return 0;
    const total = stats.reduce((sum, s) => sum + s.adherence, 0);
    return Math.round(total / stats.length);
  });

  async ngOnInit() {
    console.time("Dashboard Load");
    const user$ = this.authService.user$.pipe(filter(u => !!u));

    this.doctors$ = user$.pipe(
      switchMap(() => this.dataState.getDoctors()),
      catchError(err => {
        console.error('Error in doctors stream', err);
        return of([]);
      })
    );

    // Fetch profile reactively
    user$.pipe(
      switchMap(user => from(this.firestoreService.getUserProfile(user!.uid))),
      tap(profile => {
        this.ngZone.run(() => {
          this.userProfile = profile;
        });
      }),
      catchError(err => {
        console.error('Error fetching profile', err);
        return of(null);
      })
    ).subscribe();

    // Reminders Logic
    this.todaysReminders$ = user$.pipe(
      switchMap(user => {
        const today = new Date().toISOString().split('T')[0];
        return this.firestoreService.getPatientReminders(user!.uid, today);
      }),
      map(reminders => reminders.filter((r: Reminder) => !r.taken)),
      tap(reminders => {
        this.reminderEngine.setReminders(reminders);
      }),
      catchError(err => {
        console.error('Error in reminders stream', err);
        return of([]);
      })
    );

    // Initial Reminder Generation - Optimized to run once
    user$.pipe(
      take(1),
      switchMap(user => 
        this.dataState.history$.pipe(
          filter(history => history.length > 0),
          take(1),
          tap(async history => {
            console.log("Generating fresh reminders from history...");
            const reminders = this.reminderService.generateRemindersFromHistory(history);
            if (reminders.length > 0) {
              await this.reminderService.syncReminders(user!.uid, reminders);
            }
          })
        )
      )
    ).subscribe();

    // Adherence Stats Calculation
    user$.pipe(
      switchMap(user => combineLatest([
        this.firestoreService.getMedicineLogs(user!.uid),
        this.dataState.history$.pipe(take(1))
      ])),
      tap(([logs, history]) => {
        const medicines = new Set<string>();
        history.forEach((r: MedicalRecord) => r.prescription.forEach((m: any) => medicines.add(m.name)));
        
        const stats = Array.from(medicines).map(med => ({
          medicine: med,
          adherence: this.reminderService.calculateAdherence(logs, med)
        }));
        
        this.ngZone.run(() => {
          this.adherenceStats.set(stats);
        });
      })
    ).subscribe();

    // End performance measuring after a short delay to allow signals to settle
    setTimeout(() => console.timeEnd("Dashboard Load"), 500);
  }

  async markAsTaken(reminder: Reminder) {
    if (!reminder.id) return;
    
    try {
      const now = new Date();
      await this.firestoreService.updateReminderStatus(reminder.id, true, now);
      const log: MedicineLog = {
        patientId: reminder.patientId,
        medicine: reminder.medicine,
        date: now,
        status: 'taken'
      };
      await this.firestoreService.addMedicineLog(log);
    } catch (error) {
      console.error('Error marking medication as taken', error);
    }
  }

  formatTime(time: string): string {
    const [h, m] = time.split(':');
    const hour = parseInt(h);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${m} ${ampm}`;
  }

  async bookAppointment(doctor: any) {
    const user = this.authService.currentUser;
    if (!user) return;

    const appointment: Appointment = {
      patientId: user.uid,
      patientName: this.userProfile?.fullName || user.email?.split('@')[0] || 'Patient',
      doctorId: doctor.uid,
      doctorName: doctor.fullName || doctor.email?.split('@')[0] || 'Doctor',
      date: new Date(Date.now() + 86400000), // Tomorrow
      status: 'pending'
    };

    try {
      await this.firestoreService.addAppointment(appointment);
      alert('Appointment booked successfully!');
    } catch (error) {
      console.error('Error booking appointment', error);
      alert('Failed to book appointment.');
    }
  }
}
