import { Component, OnInit, OnDestroy, inject, Output, EventEmitter, NgZone, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FirestoreService, Appointment, MedicalRecord, DoctorAvailability } from '../../services/firestore.service';
import { AuthService } from '../../services/auth.service';
import { Observable, Subscription, of } from 'rxjs';
import { filter, switchMap, catchError } from 'rxjs/operators';

import { RecordingService } from '../../services/recording.service';
import { ConsultationService } from '../../services/consultation.service';
import { FilterAppointmentsPipe } from '../../shared/pipes/filter-appointments-pipe';
import { FilterPatientsPipe } from '../../shared/pipes/filter-patients-pipe';
import { ParseSummaryPipe } from '../../shared/pipes/parse-summary.pipe';

@Component({
  selector: 'app-doctor-dashboard-v2',
  standalone: true,
  imports: [CommonModule, FormsModule, FilterAppointmentsPipe, FilterPatientsPipe, ParseSummaryPipe],
  template: `
    <div class="doctor-dashboard-full">

      <!-- ══ MODALS (portal-level, outside any overflow:hidden) ══ -->
      @if (pendingReviewData()) {
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Review and Finalize Consultation">
          <div class="review-modal-card">
            <div class="review-header">
              <div class="header-main-p">
                <span class="badge-ai">AI DIAGNOSTIC IMPRESSION</span>
                <h3>Review &amp; Finalize Consultation</h3>
              </div>
              <div class="review-actions">
                <button class="btn-finalize-p" (click)="finalizeConsultation()">
                  <span class="icon">✓</span> Finalize &amp; Save to History
                </button>
                <button class="btn-discard-p" (click)="pendingReviewData.set(null)">Discard</button>
              </div>
            </div>
            <div class="modal-scroll-body">
              <div class="edit-grid-p">
                <div class="edit-field-p">
                  <label for="prd-diagnosis">Primary Diagnosis Suggestion</label>
                  <input id="prd-diagnosis" type="text" [(ngModel)]="pendingReviewData().diagnosis" placeholder="Enter diagnosis">
                  @if (pendingReviewData().suggestions?.length) {
                    <div class="suggestion-pills">
                      <span class="sugg-label">Alternatives:</span>
                      @for (s of pendingReviewData().suggestions; track s) {
                        <button class="sugg-pill" [class.active]="pendingReviewData().diagnosis === s" (click)="pendingReviewData().diagnosis = s">{{ s }}</button>
                      }
                    </div>
                  }
                </div>
                <div class="edit-field-p">
                  <label for="prd-cause">Etiology / Suspected Cause</label>
                  <input id="prd-cause" type="text" [(ngModel)]="pendingReviewData().cause" placeholder="Suspected cause">
                </div>
              </div>
              <div class="edit-field-p full">
                <label for="prd-symptoms">Extracted Symptoms</label>
                <input id="prd-symptoms" type="text" [ngModel]="pendingReviewData().symptoms?.join(', ')" (ngModelChange)="updateReviewSymptoms($event)" placeholder="Symptoms">
              </div>
              <div class="edit-field-p full">
                <label>Prescribed Medications &amp; Dosages</label>
                <div class="review-med-list">
                  <div class="med-header-grid" aria-hidden="true">
                    <span>Medicine Name</span><span>Dosage</span><span>Freq</span><span>Dur</span><span></span>
                  </div>
                  @for (med of pendingReviewData().prescription; track $index) {
                    <div class="edit-med-row grid-med">
                      <input type="text" [(ngModel)]="med.name" [attr.aria-label]="'Medicine name ' + ($index + 1)" placeholder="Name">
                      <input type="text" [(ngModel)]="med.dosage" [attr.aria-label]="'Dosage ' + ($index + 1)" placeholder="Dosage">
                      <input type="text" [(ngModel)]="med.frequency" [attr.aria-label]="'Frequency ' + ($index + 1)" placeholder="Freq">
                      <input type="text" [(ngModel)]="med.duration" [attr.aria-label]="'Duration ' + ($index + 1)" placeholder="Dur">
                      <button class="btn-remove-med" (click)="removeReviewMedicine($index)" [attr.aria-label]="'Remove ' + ($index + 1)">&times;</button>
                    </div>
                  }
                  <button class="btn-add-med-p" (click)="addReviewMedicine()">+ Add Medication Entry</button>
                </div>
              </div>
              <div class="edit-field-p full">
                <label for="prd-transcription">Clinical Notes / Transcription</label>
                <textarea id="prd-transcription" [(ngModel)]="pendingReviewData().transcription" rows="4"></textarea>
              </div>
              <div class="edit-field-p full">
                <label for="prd-care">Care Suggestions (AI Predicted)</label>
                <textarea id="prd-care" [(ngModel)]="pendingReviewData().care_suggestions" rows="6" placeholder="AI predicted care suggestions..."></textarea>
              </div>
            </div>
          </div>
        </div>
      }

      @if (historyEditData()) {
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Edit Clinical History Record">
          <div class="review-modal-card">
            <div class="review-header">
              <div class="header-main-p">
                <span class="badge-ai badge-edit">EDIT RECORD</span>
                <h3>Edit Clinical History Entry</h3>
                <p class="modal-sub">{{ historyEditData().date | date:'MMMM d, y' }} &bull; Dr. {{ historyEditData().doctorName }}</p>
              </div>
              <div class="review-actions">
                <button class="btn-finalize-p" (click)="saveHistoryEdit()" [disabled]="isProcessing()">
                  @if (isProcessing()) {
                    <span class="spinner-small-inline"></span> Saving…
                  } @else {
                    <span class="icon">✓</span> Save Changes
                  }
                </button>
                <button class="btn-discard-p" (click)="cancelHistoryEdit()">Cancel</button>
              </div>
            </div>
            <div class="modal-scroll-body">
              <div class="edit-grid-p">
                <div class="edit-field-p">
                  <label for="hed-diagnosis">Diagnosis</label>
                  <input id="hed-diagnosis" type="text" [(ngModel)]="historyEditData().diagnosis" placeholder="Enter diagnosis">
                </div>
                <div class="edit-field-p">
                  <label for="hed-cause">Root Cause / Etiology</label>
                  <input id="hed-cause" type="text" [(ngModel)]="historyEditData().cause" placeholder="Suspected cause">
                </div>
              </div>
              <div class="edit-field-p full">
                <label for="hed-symptoms">Symptoms (comma-separated)</label>
                <input id="hed-symptoms" type="text" [ngModel]="historyEditData().symptoms?.join(', ')" (ngModelChange)="updateHistorySymptoms($event)" placeholder="Headache, Fever, etc.">
              </div>
              <div class="edit-field-p full">
                <label>Prescribed Medications &amp; Dosages</label>
                <div class="review-med-list">
                  <div class="med-header-grid" aria-hidden="true">
                    <span>Medicine Name</span><span>Dosage</span><span>Freq</span><span>Dur</span><span></span>
                  </div>
                  @for (med of historyEditData().prescription; track $index) {
                    <div class="edit-med-row grid-med">
                      <input type="text" [(ngModel)]="med.name" [attr.aria-label]="'Medicine name ' + ($index + 1)" placeholder="Name">
                      <input type="text" [(ngModel)]="med.dosage" [attr.aria-label]="'Dosage ' + ($index + 1)" placeholder="Dosage">
                      <input type="text" [(ngModel)]="med.frequency" [attr.aria-label]="'Frequency ' + ($index + 1)" placeholder="Freq">
                      <input type="text" [(ngModel)]="med.duration" [attr.aria-label]="'Duration ' + ($index + 1)" placeholder="Dur">
                      <button class="btn-remove-med" (click)="removeHistoryMedicine($index)" [attr.aria-label]="'Remove ' + ($index + 1)">&times;</button>
                    </div>
                  }
                  <button class="btn-add-med-p" (click)="addHistoryMedicine()">+ Add Medication Entry</button>
                </div>
              </div>
              <div class="edit-field-p full">
                <label for="hed-transcription">Clinical Notes / Transcription</label>
                <textarea id="hed-transcription" [(ngModel)]="historyEditData().transcription" rows="4"></textarea>
              </div>
              <div class="edit-field-p full">
                <label for="hed-care">Care Suggestions</label>
                <textarea id="hed-care" [(ngModel)]="historyEditData().additionalNotes" rows="6" placeholder="Care suggestions..."></textarea>
              </div>
            </div>
          </div>
        </div>
      }
      @if (showEditProfileModal) {
        <div class="modal-backdrop glass-heavy">
          <div class="review-modal-card glass-vibrant" style="max-width: 400px; padding: 2rem;">
            <div class="review-header" style="flex-direction: column; align-items: flex-start; gap: 1rem;">
              <h3>Edit Profile</h3>
              <div class="edit-field-p" style="width: 100%;">
                <label>Display Name</label>
                <input type="text" [(ngModel)]="editProfileName" class="glass" />
              </div>
              <div class="edit-field-p" style="width: 100%;">
                <label>Designation</label>
                <input type="text" [(ngModel)]="editProfileDesignation" class="glass" />
              </div>
              <div class="review-actions" style="margin-top: 1rem; width: 100%; justify-content: flex-end;">
                <button class="btn-discard-p" (click)="closeEditProfile()">Cancel</button>
                <button class="btn-finalize-p" (click)="saveProfile()" [disabled]="isSavingProfile">
                  {{ isSavingProfile ? 'Saving...' : 'Save Changes' }}
                </button>
              </div>
            </div>
          </div>
        </div>
      }
      @if (showAvailabilityModal) {
        <div class="modal-backdrop glass-heavy">
          <div class="review-modal-card glass-vibrant" style="max-width: 500px; padding: 2rem;">
            <div class="review-header" style="flex-direction: column; align-items: flex-start; gap: 1rem;">
              <h3>Availability Settings</h3>
              <p class="modal-sub">Define when patients can book appointments with you.</p>
            </div>
            <div class="modal-scroll-body">
              <div class="edit-field-p full">
                <label>Available Days</label>
                <div class="days-selector">
                  @for (day of daysOfWeek; track day) {
                    <button class="day-chip" 
                      [class.active]="doctorAvailability.availableDays.includes(day)"
                      (click)="toggleDay(day)">
                      {{ day }}
                    </button>
                  }
                </div>
              </div>
              <div class="edit-grid-p">
                <div class="edit-field-p">
                  <label>Start Time</label>
                  <input type="time" [(ngModel)]="doctorAvailability.startTime">
                </div>
                <div class="edit-field-p">
                  <label>End Time</label>
                  <input type="time" [(ngModel)]="doctorAvailability.endTime">
                </div>
              </div>
              <div class="edit-field-p full">
                <label>Maximum Tokens Per Day</label>
                <input type="number" [(ngModel)]="doctorAvailability.maxTokens" min="1" max="100">
              </div>
              <div class="review-actions" style="margin-top: 1rem; width: 100%; justify-content: flex-end;">
                <button class="btn-discard-p" (click)="showAvailabilityModal = false">Cancel</button>
                <button class="btn-finalize-p" (click)="saveAvailability()">Save Settings</button>
              </div>
            </div>
          </div>
        </div>
      }
      <!-- ══ END MODALS ══ -->

      @if (!selectedPatient) {
        <!-- DASHBOARD OVERVIEW -->
        <div class="dashboard-grid-view">
          
          <!-- Doctor Header Profile -->
          <div class="doctor-profiler-header glass">
            <div class="doc-info-group">
              <div class="doc-avatar">{{ authService.currentUser?.displayName?.[0] || 'D' }}</div>
              <div class="doc-text">
                <h2>Dr. {{ authService.currentUser?.displayName || doctorName || 'Loading...' }}</h2>
                <span class="doc-designation">{{ doctorDesignation }}</span>
              </div>
            </div>
            <div class="doc-actions" style="display: flex; gap: 0.75rem;">
              <button class="btn-edit-profile" (click)="showAvailabilityModal = true">📅 Availability</button>
              <button class="btn-edit-profile" (click)="openEditProfile()">✏️ Edit Profile</button>
            </div>
          </div>

          <!-- Top Overview Stats -->
          <div class="stats-grid">
            <div class="stat-item glass">
              <div class="stat-icon green">👨‍⚕️</div>
              <div class="stat-content">
                <span class="stat-val">{{ consultedCount }}</span>
                <label>Consulted Today</label>
              </div>
            </div>
            <div class="stat-item glass">
              <div class="stat-icon blue">⏳</div>
              <div class="stat-content">
                <span class="stat-val">{{ totalRequestedCount }}</span>
                <label>Pending Requests</label>
              </div>
            </div>
          </div>

          <div class="layout-main">
            <!-- Center column: Appointments -->
            <div class="col-appointments">
              <div class="tabs-header">
                <button [class.active]="activeTab === 'upcoming'" (click)="activeTab = 'upcoming'">Upcoming</button>
                <button [class.active]="activeTab === 'completed'" (click)="activeTab = 'completed'">Completed</button>
              </div>
              
              <div class="filter-controls-row">
                <div class="search-compact-wrapper" style="flex: 1;">
                  <input type="search" class="search-input-p glass" placeholder="Search appointments..." [(ngModel)]="searchTermAppointments" />
                </div>
                <div class="date-filter-wrapper">
                  <input type="date" class="date-input-p glass" [(ngModel)]="selectedDateFilter" />
                </div>
              </div>

              <div class="appointments-scroll">
                @if (activeTab === 'upcoming') {
                  @for (appt of upcomingAppointments | filterAppointments:searchTermAppointments; track appt.id) {
                    <div class="appt-card glass">
                      <div class="appt-avatar">{{ appt.patientName[0] || 'P' }}</div>
                      <div class="appt-main">
                        <div class="appt-name-row">
                          <div class="appt-name-group">
                            <span class="token-badge">#{{ appt.tokenNumber || '?' }}</span>
                            <span class="appt-patient-name">{{ appt.patientName }}</span>
                          </div>
                        </div>
                        <span class="appt-type">General Consultation</span>
                      </div>
                      <div class="appt-actions">
                        <button class="btn-appt-complete" 
                          (click)="$event.stopPropagation(); markAppointmentComplete(appt)" 
                          [disabled]="isProcessing()" 
                          title="Mark as Complete"
                          [style.opacity]="isProcessing() ? '0.5' : '1'">
                          &#10003; Complete
                        </button>
                        <button class="btn-appt-view" (click)="viewPatientFromAppt(appt)" title="View Patient">View</button>
                      </div>
                    </div>
                  } @empty {
                    <div class="empty-compact">No upcoming appointments</div>
                  }
                } @else {
                  @for (appt of completedAppointments | filterAppointments:searchTermAppointments; track appt.id) {
                    <div class="appt-card glass done" (click)="viewPatientFromAppt(appt)">
                      <div class="appt-avatar done-av">{{ appt.patientName[0] || 'P' }}</div>
                      <div class="appt-main">
                        <div class="appt-name-row">
                          <div class="appt-name-group">
                            <span class="token-badge">#{{ appt.tokenNumber || '?' }}</span>
                            <span class="appt-patient-name">{{ appt.patientName }}</span>
                          </div>
                        </div>
                        <span class="badge-completed">Consulted</span>
                      </div>
                    </div>
                  } @empty {
                    <div class="empty-compact">No completed sessions today</div>
                  }
                }
              </div>
            </div>

            <!-- Side column: Patients -->
            <div class="col-patients">
              <div class="card-header">
                <h2>Patients Directory</h2>
              </div>
              <div class="search-compact-wrapper mb-2">
                <input type="search" class="search-input-p glass" placeholder="Search patients..." [(ngModel)]="searchTermPatients" />
              </div>
              <div class="patients-list-compact">
                 @for (patient of (patients$ | async | filterPatients:searchTermPatients); track patient.uid) {
                   <div class="patient-item-compact glass" (click)="viewPatientDetails(patient)">
                     <div class="p-avatar">{{ patient.fullName?.[0] || 'P' }}</div>
                     <div class="p-info-compact">
                       <h4>{{ patient.fullName || 'Patient' }}</h4>
                       <p>{{ patient.gender }}, {{ patient.age }}y • {{ patient.bloodGroup }}</p>
                     </div>
                     <div class="p-arrow">›</div>
                   </div>
                 }
              </div>
            </div>
          </div>
        </div>
      } @else {
        <!-- FULL SCREEN PATIENT PROFILE VIEW -->
        <div class="patient-profile-full glass">
          <div class="profile-header">
            <div class="header-left-p">
              <button class="btn-back" (click)="closePatientProfile()">← Back to Dashboard</button>
              <div class="p-badge-large">
                <div class="p-avatar-xl">{{ selectedPatient.fullName?.[0] || selectedPatient.patientName?.[0] }}</div>
                <div class="p-title-xl">
                  <h1>{{ selectedPatient.fullName || selectedPatient.patientName }}</h1>
                  <p>{{ selectedPatient.age }} years • {{ selectedPatient.gender }} • {{ selectedPatient.bloodGroup }} Group</p>
                </div>
              </div>
            </div>
            
            <div class="live-consult-p-mini" [class.recording]="isRecording()">
              @if (isRecording()) {
                <div class="rec-status">
                  <span class="pulse-red"></span>
                  <span class="rec-timer">{{ recordingDuration() }}s</span>
                </div>
                <button class="btn-stop-p" (click)="stopProfileRecording()">🛑 Stop & Save</button>
              } @else if (isProcessing()) {
                <div class="processing-p">
                  <div class="spinner-small"></div>
                  <span>Processing Session...</span>
                </div>
              } @else {
                <button class="btn-start-p" (click)="startProfileRecording()">🎤 Start Consultation</button>
              }
            </div>
          </div>

          <div class="profile-content-grid">
            <!-- Left Sidebar: Patient Summary & Stats -->
            <div class="profile-summary-col">
              <div class="p-summary-card glass">
                <label>Chronic Medical Conditions</label>
                <div class="condition-tags">
                   @for (cond of (aggregatedConditions.split(',') || []); track cond) {
                     <span class="cond-tag">{{ cond.trim() }}</span>
                   } @empty {
                     <p class="empty-text-mini">No chronic conditions recorded</p>
                   }
                </div>
              </div>

              <div class="p-summary-card glass">
                <label>Previous Specialists</label>
                <p class="summary-val">{{ aggregatedDoctors || 'No records with other doctors' }}</p>
              </div>

              <div class="p-vitals-column glass">
                 <div class="v-row">
                   <label>Height</label>
                   <span>{{ selectedPatient.height || '--' }} <small>cm</small></span>
                 </div>
                 <div class="v-row">
                   <label>Weight</label>
                   <span>{{ selectedPatient.weight || '--' }} <small>kg</small></span>
                 </div>
                 <div class="v-row">
                   <label>Allergies</label>
                   <span class="red-text">{{ selectedPatient.allergies || 'None reported' }}</span>
                 </div>
              </div>
            </div>

            <!-- Main Scrollable Timeline -->
            <div class="profile-timeline-col">
              <div class="timeline-header-p">
                <h2>Clinical History &amp; Consultations</h2>
              </div>
              <div class="clinical-timeline">
                @for (record of (patientHistory$ | async); track record.id) {
                  <!-- DISPLAY MODE CARD -->
                  <div class="timeline-session-card glass">
                    <div class="ts-header">
                       <div class="ts-meta">
                         <span class="ts-date">{{ record.date | date:'MMMM d, y' }}</span>
                         <span class="ts-doctor">Dr. {{ record.doctorName }}</span>
                       </div>
                       <div class="ts-actions">
                         <button class="btn-edit-inline" (click)="startHistoryEdit(record)" aria-label="Edit this consultation record">✏️ Edit</button>
                         <div class="ts-diagnosis-badge">{{ record.diagnosis }}</div>
                       </div>
                    </div>

                    <div class="ts-body">
                      @if (record.summary) {
                        <div class="ts-detail-row">
                          <label>Professional Clinical Report</label>
                          <div class="clinical-report-card">
                            @for (section of (record.summary | parseSummary); track section.label) {
                              <div class="report-section">
                                <div class="section-header">
                                  <span class="section-icon">{{ section.icon }}</span>
                                  <span class="section-label">{{ section.label }}</span>
                                </div>
                                <div class="section-content">
                                  {{ section.content }}
                                </div>
                              </div>
                            }
                          </div>
                        </div>
                      }

                      @if (record.cause) {
                        <div class="ts-detail-row">
                          <label>Root Cause</label>
                          <p>{{ record.cause }}</p>
                        </div>
                      }
                      
                      @if (record.symptoms?.length) {
                        <div class="ts-detail-row">
                          <label>Symptoms</label>
                          <div class="chip-row">
                            @for (symptom of record.symptoms; track symptom) {
                              <span class="symptom-chip">{{ symptom }}</span>
                            }
                          </div>
                        </div>
                      }

                      <div class="ts-detail-row">
                        <label>Medicines & Dosage</label>
                        <div class="ts-medicines-table">
                          @if (record.prescription && record.prescription.length > 0) {
                            <table>
                              <thead>
                                <tr>
                                  <th>Medicine</th>
                                  <th>Dosage</th>
                                  <th>Frequency</th>
                                  <th>Duration</th>
                                </tr>
                              </thead>
                              <tbody>
                                @for (med of record.prescription; track med.name) {
                                  <tr>
                                    <td><strong>{{ med.name }}</strong></td>
                                    <td>{{ med.dosage }}</td>
                                    <td>{{ med.frequency }}</td>
                                    <td>{{ med.duration }}</td>
                                  </tr>
                                }
                              </tbody>
                            </table>
                          } @else {
                            <p class="empty-text-mini">No medicines prescribed in this session</p>
                          }
                        </div>
                      </div>

                      @if (record.additionalNotes) {
                        <div class="ts-detail-row">
                          <label>Care Suggestions</label>
                          <p class="summary-text-p suggestion-border output-card-premium text-polish">{{ record.additionalNotes }}</p>
                        </div>
                      }

                      @if (record.transcription) {
                        <div class="ts-detail-row">
                          <label>Clinical Notes (AI Transcribed)</label>
                          <p class="transcription-text">{{ record.transcription | slice:0:200 }}...</p>
                        </div>
                      }
                    </div>
                  </div>
                } @empty {
                  <div class="empty-state-p">
                    <p>No historical consultations found for this patient.</p>
                  </div>
                }
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    /* ── Base ── */
    * { box-sizing: border-box; }
    .doctor-dashboard-full { height: 100vh; display: flex; flex-direction: column; background: #f8fafc; overflow: hidden; padding: 1.5rem; gap: 1.5rem; position: relative; }

    .dashboard-grid-view { display: flex; flex-direction: column; gap: 1.5rem; flex: 1; overflow: hidden; }

    /* ── Doctor Header ── */
    .doctor-profiler-header { display: flex; justify-content: space-between; align-items: center; padding: 1.5rem 2rem; border-radius: 1.5rem; border: 1px solid rgba(255,255,255,0.8); box-shadow: 0 8px 32px -4px rgba(0,0,0,0.05); background: rgba(255,255,255,0.6); backdrop-filter: blur(12px); }
    .doc-info-group { display: flex; align-items: center; gap: 1rem; }
    .doc-avatar { width: 56px; height: 56px; border-radius: 16px; background: linear-gradient(135deg, #3b82f6, #6366f1); color: white; display: flex; align-items: center; justify-content: center; font-size: 1.5rem; font-weight: 800; flex-shrink: 0; box-shadow: 0 4px 12px rgba(59,130,246,0.3); }
    .doc-text h2 { margin: 0; font-size: 1.3rem; font-weight: 800; color: #1e293b; }
    .doc-designation { font-size: 0.85rem; color: #64748b; font-weight: 600; }
    .btn-edit-profile { padding: 0.6rem 1.25rem; border-radius: 10px; border: 1px solid #cbd5e1; background: white; color: #475569; font-weight: 700; font-size: 0.85rem; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; gap: 0.4rem; }
    .btn-edit-profile:hover { background: #f8fafc; border-color: #3b82f6; color: #3b82f6; transform: translateY(-1px); box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }

    /* ── Search ── */
    .search-compact-wrapper { margin-bottom: 0.75rem; }
    .search-compact-wrapper.mb-2 { margin-bottom: 1rem; }
    .search-input-p { width: 100%; padding: 0.85rem 1.25rem; border-radius: 1rem; border: 1px solid rgba(255,255,255,0.6); font-size: 0.9rem; font-weight: 600; color: #1e293b; transition: all 0.2s; box-shadow: 0 2px 4px rgba(0,0,0,0.02); }
    .search-input-p::placeholder { color: #94a3b8; }
    .search-input-p:focus { outline: none; border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59,130,246,0.1); background: white; }
    
    .filter-controls-row { display: flex; gap: 1rem; margin-bottom: 0.75rem; align-items: center; }
    .date-input-p { padding: 0.85rem 1rem; border-radius: 1rem; border: 1px solid rgba(255,255,255,0.6); font-size: 0.9rem; font-weight: 600; color: #1e293b; background: rgba(255,255,255,0.65); }
    .token-badge { background: #3b82f6; color: white; padding: 2px 8px; border-radius: 8px; font-size: 0.75rem; font-weight: 800; margin-right: 0.5rem; }
    .appt-name-group { display: flex; align-items: center; }

    .days-selector { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.5rem; }
    .day-chip { padding: 6px 12px; border-radius: 20px; border: 1px solid #e2e8f0; background: white; color: #64748b; font-weight: 700; font-size: 0.8rem; cursor: pointer; transition: all 0.2s; }
    .day-chip:hover { border-color: #3b82f6; color: #3b82f6; }
    .day-chip.active { background: #3b82f6; color: white; border-color: #3b82f6; }

    /* ── Stats ── */
    .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem; }
    .stat-item { display: flex; align-items: center; gap: 1rem; padding: 1.25rem; border-radius: 1.5rem; transition: transform 0.2s; }
    .stat-item:hover { transform: translateY(-2px); }
    .stat-icon { width: 44px; height: 44px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 1.2rem; flex-shrink: 0; }
    .stat-icon.purple { background: linear-gradient(135deg, #f3f0ff, #e7e0ff); color: #7c3aed; }
    .stat-icon.green  { background: linear-gradient(135deg, #ecfdf5, #d1fae5); color: #10b981; }
    .stat-icon.blue   { background: linear-gradient(135deg, #eff6ff, #dbeafe); color: #3b82f6; }
    .stat-val { font-size: 2rem; font-weight: 800; color: #0f172a; display: block; line-height: 1.2; }
    .stat-content label { font-size: 0.72rem; color: #64748b; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; }

    /* ── Layout ── */
    .layout-main { display: grid; grid-template-columns: 1.5fr 1fr; gap: 1.5rem; flex: 1; overflow: hidden; }
    .col-appointments, .col-patients { display: flex; flex-direction: column; overflow: hidden; }
    .card-header h2 { font-size: 1.1rem; font-weight: 800; color: #1e293b; margin: 0 0 1rem; }

    /* ── Tabs ── */
    .tabs-header { display: flex; gap: 1.5rem; border-bottom: 2px solid #e2e8f0; margin-bottom: 1rem; }
    .tabs-header button { padding: 0.75rem 0.5rem; border: none; background: none; font-weight: 700; color: #94a3b8; cursor: pointer; position: relative; font-size: 0.95rem; }
    .tabs-header button.active { color: #3b82f6; }
    .tabs-header button.active::after { content: ''; position: absolute; bottom: -2px; left: 0; right: 0; height: 2px; background: #3b82f6; }

    /* ── Appointment Cards ── */
    .appointments-scroll, .patients-list-compact { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 0.75rem; padding-right: 0.5rem; }
    .appt-card { border-radius: 1.25rem; padding: 1rem 1.25rem; display: flex; align-items: center; gap: 1rem; transition: all 0.2s; border: 1px solid rgba(255,255,255,0.4); }
    .appt-card:hover { background: white; box-shadow: 0 4px 14px rgba(0,0,0,0.07); transform: translateY(-1px); }
    .appt-card.done { opacity: 0.65; cursor: pointer; }
    .appt-avatar { width: 42px; height: 42px; border-radius: 12px; background: linear-gradient(135deg,#6366f1,#3b82f6); color: white; display: flex; align-items: center; justify-content: center; font-size: 1.1rem; font-weight: 800; flex-shrink: 0; }
    .appt-avatar.done-av { background: linear-gradient(135deg,#94a3b8,#64748b); }
    .appt-main { flex: 1; min-width: 0; }
    .appt-name-row { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; margin-bottom: 2px; }
    .appt-patient-name { font-weight: 800; color: #1e293b; font-size: 0.95rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .appt-time-chip { font-size: 0.75rem; font-weight: 700; background: #eff6ff; color: #3b82f6; padding: 2px 8px; border-radius: 20px; flex-shrink: 0; }
    .appt-time-chip.done-chip { background: #f1f5f9; color: #94a3b8; }
    .appt-type { font-size: 0.8rem; color: #94a3b8; font-weight: 600; }
    .appt-actions { display: flex; gap: 0.5rem; flex-shrink: 0; }
    .btn-appt-complete { padding: 5px 10px; border-radius: 8px; border: none; background: #ecfdf5; color: #10b981; font-weight: 700; font-size: 0.78rem; cursor: pointer; transition: all 0.2s; }
    .btn-appt-complete:hover { background: #10b981; color: white; }
    .btn-appt-view { padding: 5px 10px; border-radius: 8px; border: 1px solid #e2e8f0; background: white; color: #64748b; font-weight: 700; font-size: 0.78rem; cursor: pointer; transition: all 0.2s; }
    .btn-appt-view:hover { border-color: #3b82f6; color: #3b82f6; }
    .badge-completed { display: inline-block; font-size: 0.75rem; font-weight: 700; background: #ecfdf5; color: #10b981; padding: 2px 8px; border-radius: 20px; }
    .empty-compact { padding: 2rem; text-align: center; color: #94a3b8; font-size: 0.9rem; font-weight: 600; }

    /* ── Patients ── */
    .patient-item-compact { border-radius: 1.25rem; padding: 1rem 1.25rem; cursor: pointer; display: flex; align-items: center; gap: 1rem; transition: all 0.2s; border: 1px solid rgba(255,255,255,0.4); }
    .patient-item-compact:hover { background: white; transform: translateX(4px); box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1); }
    .p-avatar { width: 38px; height: 38px; border-radius: 10px; background: #e0e7ff; color: #4338ca; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 1rem; flex-shrink: 0; }
    .p-info-compact h4 { margin: 0; font-size: 0.9rem; font-weight: 800; color: #1e293b; }
    .p-info-compact p { margin: 2px 0 0; font-size: 0.78rem; color: #94a3b8; font-weight: 600; }
    .p-arrow { margin-left: auto; color: #cbd5e1; font-size: 1.3rem; font-weight: 700; }

    /* ── Patient Profile ── */
    .patient-profile-full { flex: 1; display: flex; flex-direction: column; padding: 2rem; border-radius: 2rem; background: white; overflow: hidden; animation: fadeInScale 0.4s ease-out; }
    .profile-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 2rem; flex-wrap: wrap; gap: 1rem; }
    .btn-back { border: none; background: none; color: #3b82f6; font-weight: 700; cursor: pointer; margin-bottom: 1rem; font-size: 1rem; display: block; }
    .p-badge-large { display: flex; align-items: center; gap: 1rem; }
    .p-avatar-xl { width: 64px; height: 64px; border-radius: 18px; background: #3b82f6; color: white; display: flex; align-items: center; justify-content: center; font-size: 1.75rem; font-weight: 800; flex-shrink: 0; }
    .p-title-xl h1 { font-size: 1.6rem; margin: 0; font-weight: 800; color: #1e293b; }
    .p-title-xl p  { font-size: 0.9rem; color: #64748b; margin: 0; font-weight: 600; }

    .profile-content-grid { display: grid; grid-template-columns: 280px 1fr; gap: 2rem; flex: 1; overflow: hidden; }
    .profile-summary-col { display: flex; flex-direction: column; gap: 1.25rem; overflow-y: auto; }
    .profile-timeline-col { display: flex; flex-direction: column; gap: 1rem; overflow: hidden; }
    .p-summary-card { padding: 1.25rem; border-radius: 1.25rem; border: 1px solid #f1f5f9; }
    .p-summary-card label { font-size: 0.7rem; text-transform: uppercase; font-weight: 800; color: #94a3b8; display: block; margin-bottom: 0.75rem; }
    .summary-val { font-size: 1rem; font-weight: 700; color: #1e293b; margin: 0; }
    .condition-tags { display: flex; flex-wrap: wrap; gap: 6px; }
    .cond-tag { display: inline-block; padding: 4px 10px; border-radius: 20px; background: #fef3c7; color: #92400e; font-size: 0.78rem; font-weight: 700; }
    .p-vitals-column { padding: 1.25rem; border-radius: 1.25rem; background: #f8fafc; display: flex; flex-direction: column; gap: 1rem; }
    .v-row { display: flex; justify-content: space-between; align-items: center; }
    .v-row label { font-size: 0.82rem; color: #64748b; font-weight: 600; }
    .v-row span { font-weight: 800; color: #1e293b; font-size: 0.95rem; }
    .red-text { color: #ef4444 !important; }

    /* ── Timeline ── */
    .timeline-header-p h2 { font-size: 1.15rem; font-weight: 800; color: #1e293b; margin: 0; display: flex; align-items: center; gap: 0.5rem; }
    .clinical-timeline { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 1rem; padding: 0.5rem 1rem 0.5rem 0.25rem; }
    .timeline-session-card { padding: 1.25rem; border-radius: 1.5rem; border: 1px solid #f1f5f9; background: white; transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275); box-shadow: 0 4px 12px rgba(0,0,0,0.02); }
    .timeline-session-card:hover { transform: translateY(-3px) scale(1.005); box-shadow: 0 12px 24px -10px rgba(0,0,0,0.08); border-color: rgba(59, 130, 246, 0.2); }
    
    .ts-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1rem; flex-wrap: wrap; gap: 0.75rem; }
    .ts-meta { display: flex; flex-direction: column; gap: 2px; }
    .ts-date { font-size: 0.9rem; font-weight: 800; color: #1e293b; letter-spacing: -0.01em; }
    .ts-doctor { font-size: 0.7rem; color: #94a3b8; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; }
    .ts-actions { display: flex; align-items: center; gap: 0.5rem; }
    .ts-diagnosis-badge { padding: 4px 12px; border-radius: 10px; background: #eff6ff; color: #3b82f6; font-weight: 800; font-size: 0.78rem; border: 1px solid #dbeafe; }
    
    .ts-detail-row { margin-bottom: 0.85rem; }
    .ts-detail-row:last-child { margin-bottom: 0; }
    .ts-detail-row label { font-size: 0.65rem; text-transform: uppercase; font-weight: 800; color: #94a3b8; display: block; margin-bottom: 0.3rem; letter-spacing: 0.05em; }
    
    .ts-medicines-table { margin-top: 0.75rem; border-top: 1px dotted #e2e8f0; padding-top: 0.75rem; overflow-x: auto; }
    .ts-medicines-table table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
    .ts-medicines-table th { text-align: left; font-size: 0.65rem; text-transform: uppercase; color: #94a3b8; padding: 8px 6px; border-bottom: 2px solid #f8fafc; }
    .ts-medicines-table td { padding: 8px 6px; color: #1e293b; border-bottom: 1px solid #f8faff; }
    .ts-medicines-table tr:hover { background: #f8faff; }
    .ts-medicines-table td strong { color: #3b82f6; font-weight: 700; }
    
    .summary-text-p { font-family: var(--font-body); font-size: 0.95rem; line-height: 1.7; color: #475569; white-space: pre-wrap; background: #fdfdfd; padding: 1.25rem; border-radius: 1.25rem; border-left: 4px solid #3b82f6; margin: 0; letter-spacing: 0.01em; }
    
    /* ── Clinical Report Card ── */
    .clinical-report-card { 
      background: #f9fafb; 
      border-radius: 1.2rem; 
      border: 1px solid #e5e7eb; 
      border-left: 5px solid #3b82f6; 
      padding: 1.75rem; 
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); 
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
      letter-spacing: -0.01em;
      white-space: pre-line;
    }
    .section-content::first-line { font-weight: 500; }
    
    .suggestion-border { border-left-color: #10b981; background: #f0fdf4; }
    .transcription-text { font-size: 0.85rem; color: #64748b; line-height: 1.6; font-style: italic; background: rgba(241, 245, 249, 0.5); padding: 0.75rem; border-radius: 0.75rem; }
    .chip-row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
    .symptom-chip { padding: 3px 10px; background: #f1f5f9; border-radius: 20px; font-size: 0.75rem; font-weight: 700; color: #475569; border: 1px solid #e2e8f0; }
    .empty-state-p { padding: 3rem 1rem; text-align: center; color: #94a3b8; font-size: 0.9rem; font-weight: 600; border: 2px dashed #f1f5f9; border-radius: 1.5rem; }
    .empty-text-mini { color: #94a3b8; font-size: 0.8rem; font-weight: 600; margin: 0; }

    /* ── Edit button ── */
    .btn-edit-inline { padding: 5px 12px; border-radius: 8px; border: 1px solid #cbd5e1; background: white; color: #64748b; font-weight: 700; font-size: 0.78rem; cursor: pointer; transition: all 0.2s; display: inline-flex; align-items: center; gap: 4px; }
    .btn-edit-inline:hover { background: #eff6ff; color: #3b82f6; border-color: #3b82f6; transform: translateY(-1px); }

    /* ── Live Consult ── */
    .live-consult-p-mini { padding: 0.9rem 1.25rem; border-radius: 1.25rem; border: 2px solid #e2e8f0; display: flex; align-items: center; gap: 1rem; background: white; flex-wrap: wrap; }
    .live-consult-p-mini.recording { border-color: #ef4444; background: #fffafb; box-shadow: 0 0 20px rgba(239,68,68,0.1); }
    .rec-status { display: flex; align-items: center; gap: 0.5rem; }
    .rec-timer { font-size: 1.1rem; font-weight: 800; color: #ef4444; min-width: 36px; }
    .processing-p { display: flex; align-items: center; gap: 0.75rem; color: #64748b; font-weight: 600; font-size: 0.9rem; }
    .btn-start-p { border: none; background: #3b82f6; color: white; padding: 0.65rem 1.25rem; border-radius: 10px; font-weight: 700; cursor: pointer; transition: all 0.2s; font-size: 0.9rem; }
    .btn-stop-p  { border: none; background: #ef4444; color: white; padding: 0.65rem 1.25rem; border-radius: 10px; font-weight: 700; cursor: pointer; animation: pulse 1s infinite; font-size: 0.9rem; }
    .pulse-red { width: 10px; height: 10px; background: #ef4444; border-radius: 50%; animation: pulse-red-anim 1.5s infinite; }
    .spinner-small { width: 16px; height: 16px; border: 2px solid #e2e8f0; border-top: 2px solid #3b82f6; border-radius: 50%; animation: spin 0.8s linear infinite; }

    /* ── Modal ── */
    .modal-backdrop { position: fixed; inset: 0; z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 1rem; background: rgba(15,23,42,0.5); backdrop-filter: blur(10px); animation: fadeIn 0.25s ease-out; }
    .review-modal-card { width: 860px; max-width: 100%; background: white; border-radius: 1.75rem; box-shadow: 0 25px 60px -12px rgba(0,0,0,0.3); display: flex; flex-direction: column; max-height: 92vh; overflow: hidden; border: 1px solid rgba(255,255,255,0.5); }
    .review-header { padding: 1.75rem 2rem; display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #f1f5f9; background: #fafafa; flex-wrap: wrap; gap: 1rem; }
    .review-actions { display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap; }
    .header-main-p { flex: 1; min-width: 200px; }
    .badge-ai { font-size: 0.68rem; font-weight: 800; background: #e0e7ff; color: #4338ca; padding: 3px 8px; border-radius: 6px; display: inline-block; margin-bottom: 0.4rem; }
    .badge-edit { background: #fef3c7; color: #92400e; }
    .review-header h3 { margin: 0; font-size: 1.3rem; font-weight: 800; color: #1e293b; }
    .modal-sub { font-size: 0.82rem; color: #64748b; margin: 0.2rem 0 0; font-weight: 600; }
    .modal-scroll-body { padding: 2rem; overflow-y: auto; flex: 1; }
    .edit-grid-p { display: grid; grid-template-columns: 1fr 1fr; gap: 1.25rem; margin-bottom: 1.25rem; }
    .edit-field-p { display: flex; flex-direction: column; gap: 0.4rem; margin-bottom: 1.25rem; }
    .edit-field-p.full { grid-column: span 2; }
    .edit-field-p label { font-size: 0.72rem; text-transform: uppercase; font-weight: 800; color: #94a3b8; }
    .edit-field-p input, .edit-field-p textarea { padding: 0.9rem 1rem; border-radius: 12px; border: 2px solid #f1f5f9; font-size: 0.95rem; font-weight: 600; transition: border-color 0.2s; width: 100%; }
    .edit-field-p input:focus, .edit-field-p textarea:focus { border-color: #3b82f6; background: #f8faff; outline: none; }
    .suggestion-pills { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.4rem; align-items: center; }
    .sugg-label { font-size: 0.62rem; font-weight: 800; color: #94a3b8; text-transform: uppercase; }
    .sugg-pill { background: #f1f5f9; border: 1px solid #e2e8f0; padding: 3px 9px; border-radius: 20px; font-size: 0.73rem; font-weight: 700; color: #64748b; cursor: pointer; transition: all 0.2s; }
    .sugg-pill:hover { background: #e2e8f0; color: #1e293b; }
    .sugg-pill.active { background: #3b82f6; color: white; border-color: #2563eb; }
    .review-med-list { background: #f8fafc; padding: 1.25rem; border-radius: 1.25rem; border: 1px solid #e2e8f0; overflow-x: auto; }
    .med-header-grid { display: grid; grid-template-columns: 1.8fr 1fr 0.8fr 0.8fr 36px; gap: 0.6rem; margin-bottom: 0.6rem; padding: 0 0.25rem; min-width: 560px; }
    .grid-med { display: grid; grid-template-columns: 1.8fr 1fr 0.8fr 0.8fr 36px; gap: 0.6rem; align-items: center; margin-bottom: 0.4rem; min-width: 560px; }
    .med-header-grid span { font-size: 0.68rem; font-weight: 800; color: #94a3b8; text-transform: uppercase; }
    .btn-remove-med { background: #fee2e2; color: #ef4444; border: none; width: 30px; height: 30px; border-radius: 7px; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 1.1rem; font-weight: 700; transition: all 0.2s; }
    .btn-remove-med:hover { background: #fecaca; transform: scale(1.1); }
    .btn-add-med-p { width: 100%; min-width: 560px; margin-top: 0.75rem; padding: 0.65rem; border-radius: 10px; border: 2px dashed #3b82f6; background: none; color: #3b82f6; font-weight: 700; cursor: pointer; transition: all 0.2s; font-size: 0.9rem; }
    .btn-add-med-p:hover { background: #eff6ff; }
    .btn-finalize-p { border: none; background: #10b981; color: white; padding: 0.7rem 1.5rem; border-radius: 10px; font-weight: 800; cursor: pointer; box-shadow: 0 4px 14px rgba(16,185,129,0.3); transition: all 0.2s; font-size: 0.9rem; white-space: nowrap; }
    .btn-finalize-p:hover:not(:disabled) { transform: translateY(-2px); box-shadow: 0 6px 20px rgba(16,185,129,0.4); }
    .btn-finalize-p:disabled { opacity: 0.7; cursor: not-allowed; }
    .btn-discard-p { border: none; background: #f1f5f9; color: #64748b; padding: 0.7rem 1.25rem; border-radius: 10px; font-weight: 700; cursor: pointer; transition: background 0.2s; font-size: 0.9rem; }
    .btn-discard-p:hover { background: #e2e8f0; }
    .spinner-small-inline { display: inline-block; width: 13px; height: 13px; border: 2px solid rgba(255,255,255,0.4); border-top-color: white; border-radius: 50%; animation: spin 0.7s linear infinite; vertical-align: middle; margin-right: 4px; }

    /* ── Glass ── */
    .glass { background: rgba(255,255,255,0.65); backdrop-filter: blur(12px); border: 1px solid rgba(255,255,255,0.7); box-shadow: 0 4px 12px -2px rgba(0,0,0,0.03); }

    /* ── Animations ── */
    @keyframes fadeIn       { from { opacity: 0; }                        to { opacity: 1; } }
    @keyframes fadeInScale  { from { opacity: 0; transform: scale(0.98); } to { opacity: 1; transform: scale(1); } }
    @keyframes spin         { 0%  { transform: rotate(0deg); }           100% { transform: rotate(360deg); } }
    @keyframes pulse        { 0%  { transform: scale(1);    }             50%  { transform: scale(1.02); } 100% { transform: scale(1); } }
    @keyframes pulse-red-anim { 0% { transform:scale(0.95); box-shadow:0 0 0 0 rgba(239,68,68,.7); } 70% { transform:scale(1); box-shadow:0 0 0 8px rgba(239,68,68,0); } 100% { transform:scale(0.95); box-shadow:0 0 0 0 rgba(239,68,68,0); } }

    /* ── Responsive: Tablet ≤ 900px ── */
    @media (max-width: 900px) {
      .layout-main { grid-template-columns: 1fr; overflow-y: auto; }
      .col-patients { max-height: 280px; }
      .profile-content-grid { grid-template-columns: 1fr; overflow-y: auto; }
      .profile-summary-col { flex-direction: row; flex-wrap: wrap; }
      .profile-summary-col > * { flex: 1 1 220px; }
      .stats-grid { grid-template-columns: repeat(3,1fr); }
      .patient-profile-full { padding: 1.5rem; }
      .review-modal-card { border-radius: 1.25rem; }
    }

    /* ── Responsive: Mobile ≤ 600px ── */
    @media (max-width: 600px) {
      .doctor-dashboard-full { padding: 0.75rem; gap: 0.75rem; }
      .stats-grid { grid-template-columns: 1fr 1fr; }
      .stat-item { padding: 0.9rem; gap: 0.75rem; }
      .stat-val { font-size: 1.4rem; }
      .layout-main { gap: 0.75rem; }
      .appt-card { padding: 0.9rem; gap: 0.75rem; }
      .appt-actions { flex-direction: column; gap: 0.3rem; }
      .btn-appt-complete, .btn-appt-view { font-size: 0.72rem; padding: 4px 8px; }
      .patient-profile-full { padding: 1rem; border-radius: 1rem; }
      .profile-header { margin-bottom: 1rem; }
      .p-avatar-xl { width: 50px; height: 50px; font-size: 1.4rem; }
      .p-title-xl h1 { font-size: 1.2rem; }
      .edit-grid-p { grid-template-columns: 1fr; }
      .edit-field-p.full { grid-column: span 1; }
      .review-header { padding: 1.25rem; }
      .modal-scroll-body { padding: 1.25rem; }
      .review-modal-card { border-radius: 1rem; max-height: 96vh; }
      .timeline-session-card { padding: 1.1rem; }
      .ts-header { flex-direction: column; align-items: flex-start; gap: 0.5rem; }
      .ts-actions { width: 100%; justify-content: space-between; }
    }

    /* ── Responsive: Small mobile ≤ 400px ── */
    @media (max-width: 400px) {
      .stats-grid { grid-template-columns: 1fr; }
      .review-actions { flex-direction: column; width: 100%; }
      .btn-finalize-p, .btn-discard-p { width: 100%; text-align: center; }
    }
  `]
})
export class DoctorDashboardV2Component implements OnInit, OnDestroy {
  private firestoreService = inject(FirestoreService);
  public authService = inject(AuthService);
  private ngZone = inject(NgZone);
  private subs = new Subscription();

  private recordingService = inject(RecordingService);
  private consultationService = inject(ConsultationService);

  @Output() consultationResult = new EventEmitter<any>();

  appointments: Appointment[] = [];
  allMedicalRecords: MedicalRecord[] = [];
  patients$!: Observable<any[]>;
  selectedPatient: any = null;
  patientHistory$: Observable<any[]> | null = null;

  activeTab: 'upcoming' | 'completed' = 'upcoming';
  searchTermAppointments = '';
  searchTermPatients = '';

  // Stats
  pendingCount = 0;
  consultedCount = 0;
  totalRequestedCount = 0;

  // Availability Settings
  doctorAvailability: DoctorAvailability = {
    doctorId: '',
    availableDays: [],
    startTime: '09:00',
    endTime: '17:00',
    maxTokens: 20
  };
  showAvailabilityModal = false;
  daysOfWeek = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  selectedDateFilter = new Date().toISOString().split('T')[0]; // YYYY-MM-DD

  // Tabs

  // Aggregation & Editing
  aggregatedConditions = '';
  aggregatedDoctors = '';
  editingRecordId: string | null = null;
  editingData: any = null;

  // Inline Recording Logic (Signals)
  isRecording = signal(false);
  isProcessing = signal(false);
  recordingDuration = signal(0);
  pendingReviewData = signal<any>(null);
  historyEditData = signal<any>(null);
  private timerInt: any;

  // Profile Edit State
  doctorName = '';
  doctorDesignation = 'Medical Practitioner';
  showEditProfileModal = false;
  editProfileName = '';
  editProfileDesignation = '';
  isSavingProfile = false;

  async ngOnInit() {
    this.subs.add(
      this.authService.user$.pipe(
        filter(u => !!u),
        switchMap(user => this.firestoreService.getDoctorAppointments(user!.uid))
      ).subscribe(appts => {
        this.ngZone.run(() => {
          this.appointments = appts;
          this.calculateStats();
        });
      })
    );

    this.subs.add(
      this.authService.user$.pipe(
        filter(u => !!u),
        switchMap(user => this.firestoreService.getDoctorConsultationHistory(user!.uid))
      ).subscribe(records => {
        this.ngZone.run(() => {
          this.allMedicalRecords = records;
          this.calculateStats();
        });
      })
    );

    this.patients$ = this.authService.user$.pipe(
      filter(u => !!u),
      switchMap(() => this.firestoreService.getUsersByRole('patient')),
      catchError(err => of([]))
    );

    this.subs.add(
      this.recordingService.state$.subscribe(state => {
        this.ngZone.run(() => {
          this.isRecording.set(state.isRecording);
          this.recordingDuration.set(state.duration);
          // Only update isProcessing from service if it's true, 
          // to avoid flickering when we start our local processing
          if (state.isProcessing) this.isProcessing.set(true);
        });
      })
    );

    this.subs.add(
      this.recordingService.audioResult$.subscribe(blob => {
        this.processAudioDirectly(blob);
      })
    );

    this.loadDoctorAvailability();
  }

  async loadDoctorAvailability() {
    const user = this.authService.currentUser;
    if (user) {
      const avail = await this.firestoreService.getDoctorAvailability(user.uid);
      if (avail) {
        // Clean up data: ensure only short forms from daysOfWeek are kept
        avail.availableDays = avail.availableDays
          .map(d => d.substring(0, 3))
          .filter(d => this.daysOfWeek.includes(d));
        // Remove duplicates
        avail.availableDays = Array.from(new Set(avail.availableDays));
        this.doctorAvailability = avail;
      } else {
        this.doctorAvailability.doctorId = user.uid;
      }
    }
  }

  async saveAvailability() {
    try {
      await this.firestoreService.updateDoctorAvailability(this.doctorAvailability);
      this.showAvailabilityModal = false;
      alert('Availability updated successfully!');
    } catch (err) {
      console.error('Failed to save availability', err);
      alert('Failed to save availability.');
    }
  }

  toggleDay(day: string) {
    const index = this.doctorAvailability.availableDays.indexOf(day);
    if (index > -1) {
      this.doctorAvailability.availableDays.splice(index, 1);
    } else {
      this.doctorAvailability.availableDays.push(day);
    }
  }

  ngOnDestroy() {
    this.subs.unsubscribe();
    this.recordingService.resetState();
  }

  get upcomingAppointments() {
    return this.appointments.filter(a => {
      if (a.status === 'completed' || a.status === 'cancelled') return false;
      const d = a.date instanceof Date ? a.date : new Date(a.date);
      return d.toDateString() === new Date(this.selectedDateFilter).toDateString();
    }).sort((a, b) => (a.tokenNumber || 0) - (b.tokenNumber || 0));
  }

  get completedAppointments() {
    return this.appointments.filter(a => {
      if (a.status !== 'completed') return false;
      const d = a.date instanceof Date ? a.date : new Date(a.date);
      return d.toDateString() === new Date(this.selectedDateFilter).toDateString();
    });
  }

  calculateStats() {
    const todayStr = new Date().toDateString();
    const currentDoctorId = this.authService.currentUser?.uid;
    
    // 1. Consulted Today: Appointments with date == today and status == "completed"
    const consultedToday = this.appointments.filter(a => {
      const d = a.date instanceof Date ? a.date : new Date(a.date);
      return a.status === 'completed' && 
             a.doctorId === currentDoctorId && 
             d.toDateString() === todayStr;
    });

    // 2. Pending Requests: Appointments with date == today and status == "waiting"
    const pendingToday = this.appointments.filter(a => {
      const d = a.date instanceof Date ? a.date : new Date(a.date);
      return a.status === 'waiting' && 
             a.doctorId === currentDoctorId && 
             d.toDateString() === todayStr;
    });

    this.pendingCount = pendingToday.length;
    this.consultedCount = consultedToday.length;
    this.totalRequestedCount = pendingToday.length;
  }

  // Profile Edit
  async loadDoctorProfile() {
    const user = this.authService.currentUser;
    if (user) {
      const profile = await this.firestoreService.getUserProfile(user.uid);
      if (profile) {
        this.doctorName = profile.fullName || user.displayName || '';
        this.doctorDesignation = profile.designation || 'Senior Medical Practitioner';
      }
    }
  }

  openEditProfile() {
    this.editProfileName = this.authService.currentUser?.displayName || this.doctorName;
    this.editProfileDesignation = this.doctorDesignation;
    this.showEditProfileModal = true;
  }

  closeEditProfile() {
    this.showEditProfileModal = false;
  }

  async saveProfile() {
    const user = this.authService.currentUser;
    if (!user) return;
    try {
      this.isSavingProfile = true;
      // Update Auth Profile if needed (just locally simulated via user info or updateProfile API)
      await this.authService.updateProfile({ displayName: this.editProfileName });

      // Save to Firestore
      await this.firestoreService.updateUserProfile(user.uid, {
        fullName: this.editProfileName,
        designation: this.editProfileDesignation
      });

      this.doctorName = this.editProfileName;
      this.doctorDesignation = this.editProfileDesignation;
      this.isSavingProfile = false;
      this.showEditProfileModal = false;
    } catch (err) {
      console.error('Failed to save profile', err);
      this.isSavingProfile = false;
    }
  }

  async markAppointmentComplete(appt: Appointment) {
    if (!appt.id || this.isProcessing()) return;
    try {
      this.isProcessing.set(true);
      // Create a default medical record for the history tab
      const doctorProfile = await this.firestoreService.getUserProfile(this.authService.currentUser!.uid);
      const doctorName = doctorProfile?.fullName || this.authService.currentUser?.displayName || 'Doctor';

      const record: MedicalRecord = {
        patientId: appt.patientId,
        patientName: appt.patientName,
        doctorId: this.authService.currentUser!.uid,
        doctorName: doctorName,
        date: new Date(),
        diagnosis: 'General Checkup',
        symptoms: [],
        cause: '',
        prescription: [],
        transcription: 'Appointment marked as completed manually.',
        summary: 'No AI consultation summary generated.',
        additionalNotes: ''
      };

      await this.firestoreService.addMedicalRecord(record);
      await this.firestoreService.updateAppointmentStatus(appt.id, 'completed');

      this.ngZone.run(() => {
        this.appointments = this.appointments.map(a =>
          a.id === appt.id ? { ...a, status: 'completed' } : a
        );
        this.calculateStats();
        this.isProcessing.set(false);
      });
    } catch (err) {
      console.error('Failed to mark appointment complete', err);
      this.isProcessing.set(false);
    }
  }

  async viewPatientFromAppt(appt: Appointment) {
    const profile = await this.firestoreService.getUserProfile(appt.patientId);
    if (profile) {
      this.viewPatientDetails({ ...profile, id: appt.id });
    } else {
      this.viewPatientDetails({ uid: appt.patientId, fullName: appt.patientName, id: appt.id });
    }
  }

  viewPatientDetails(patient: any) {
    this.selectedPatient = patient;
    this.editingRecordId = null;
    this.editingData = null;
    this.pendingReviewData.set(null);
    this.fetchPatientHistory(patient.uid);
    this.updateAggregatedData(patient.uid);
  }

  fetchPatientHistory(patientId: string) {
    // Unsubscribe from previous history subscription if any
    this.subs.add(
      this.patientHistory$?.subscribe().unsubscribe()
    );
    this.patientHistory$ = this.firestoreService.getPatientMedicalHistory(patientId);
  }

  updateAggregatedData(patientId: string) {
    this.subs.add(
      this.patientHistory$!.subscribe(history => {
        this.ngZone.run(() => {
          const conditions = new Set(history.map(h => h.diagnosis).filter(d => d && d !== 'Consultation Summary'));
          this.aggregatedConditions = Array.from(conditions).slice(0, 3).join(', ') || 'No chronic conditions';

          const doctors = new Set(history.map(h => h.doctorName));
          this.aggregatedDoctors = Array.from(doctors).filter(d => !!d).slice(0, 2).join(', ') || 'None yet';
        });
      })
    );
  }

  closePatientProfile() {
    this.selectedPatient = null;
    this.patientHistory$ = null;
    this.recordingService.resetState();
    this.clearTimer();
    this.editingRecordId = null;
    this.editingData = null;
    this.pendingReviewData.set(null);
  }

  // --- History Modal Editing Logic ---
  startHistoryEdit(record: any) {
    // Deep copy so we don't mutate the stream data
    const copy = JSON.parse(JSON.stringify(record));
    if (!copy.prescription) copy.prescription = [];
    // Keep symptoms as array for ngModel join/split pattern
    if (!Array.isArray(copy.symptoms)) {
      copy.symptoms = copy.symptoms ? String(copy.symptoms).split(',').map((s: string) => s.trim()) : [];
    }
    this.historyEditData.set(copy);
  }

  cancelHistoryEdit() {
    this.historyEditData.set(null);
  }

  addHistoryMedicine() {
    const d = this.historyEditData();
    if (d) {
      const updated = { ...d, prescription: [...(d.prescription || []), { name: '', dosage: '', frequency: '', duration: '', timing: '' }] };
      this.historyEditData.set(updated);
    }
  }

  removeHistoryMedicine(index: number) {
    const d = this.historyEditData();
    if (d && d.prescription) {
      const updated = { ...d, prescription: d.prescription.filter((_: any, i: number) => i !== index) };
      this.historyEditData.set(updated);
    }
  }

  updateHistorySymptoms(val: string) {
    const d = this.historyEditData();
    if (d) {
      this.historyEditData.set({ ...d, symptoms: val.split(',').map((s: string) => s.trim()).filter((s: string) => s.length > 0) });
    }
  }

  async saveHistoryEdit() {
    const d = this.historyEditData();
    if (!d || !d.id) return;

    const dataToSave = { ...d };
    if (typeof dataToSave.symptoms === 'string') {
      dataToSave.symptoms = dataToSave.symptoms.split(',').map((s: string) => s.trim()).filter((s: string) => s.length > 0);
    }

    try {
      this.isProcessing.set(true);
      await this.firestoreService.updateMedicalRecord(d.id, dataToSave);
      this.ngZone.run(() => {
        this.isProcessing.set(false);
        this.historyEditData.set(null);
        if (this.selectedPatient) {
          this.fetchPatientHistory(this.selectedPatient.uid);
          this.updateAggregatedData(this.selectedPatient.uid);
        }
      });
    } catch (error) {
      console.error('Error saving history edit:', error);
      alert('Failed to save changes. Please try again.');
      this.isProcessing.set(false);
    }
  }

  // --- Legacy / kept for backward compat (no longer called from template) ---
  startEditing(record: any) { this.startHistoryEdit(record); }
  cancelEditing() { this.cancelHistoryEdit(); }
  addMedicine() { this.addHistoryMedicine(); }
  removeMedicine(index: number) { this.removeHistoryMedicine(index); }
  updateSymptoms(val: string) { this.updateHistorySymptoms(val); }
  async saveClinicalEdit() { await this.saveHistoryEdit(); }

  // --- Profile Recording Integration ---
  async startProfileRecording() {
    try {
      this.isProcessing.set(false); // Reset processing if starting new
      await this.recordingService.startRecording();
    } catch (err) {
      console.error("Recording failed", err);
    }
  }

  stopProfileRecording() {
    this.recordingService.stopRecording();
    this.isProcessing.set(true);
  }

  private async processAudioDirectly(blob: Blob) {
    this.consultationService.processAudio(blob).subscribe({
      next: async (res) => {
        if (res.success && res.data) {
          this.ngZone.run(() => {
            this.isProcessing.set(false);
            console.log(res.data);
            // Map to the structure we need for review
            this.pendingReviewData.set({
              diagnosis: res.data.extracted_data?.best_diagnosis || res.data.extracted_data?.diseases?.[0] || 'General Consultation',
              suggestions: res.data.extracted_data?.suggested_diseases || [],
              cause: res.data.extracted_data?.cause || '',
              symptoms: res.data.extracted_data?.symptoms || [],
              prescription: res.data.extracted_data?.prescription || [],
              transcription: res.data.transcription || '',
              care_suggestions: res.data.care_suggestions || '',
              rawAiData: res.data // Keep for reference
            });
          });
        } else {
          this.ngZone.run(() => { this.isProcessing.set(false); });
        }
      },
      error: (err) => {
        this.ngZone.run(() => {
          this.isProcessing.set(false);
          alert("Error processing consultation: " + err.message);
        });
      }
    });
  }

  addReviewMedicine() {
    const data = this.pendingReviewData();
    if (data) {
      if (!data.prescription) data.prescription = [];
      data.prescription.push({ name: '', dosage: '', frequency: '', duration: '', timing: '' });
      this.pendingReviewData.set({ ...data });
    }
  }

  removeReviewMedicine(index: number) {
    const data = this.pendingReviewData();
    if (data && data.prescription) {
      data.prescription.splice(index, 1);
      this.pendingReviewData.set({ ...data });
    }
  }

  updateReviewSymptoms(val: string) {
    const data = this.pendingReviewData();
    if (data) {
      data.symptoms = val.split(',').map(s => s.trim()).filter(s => !!s);
      this.pendingReviewData.set({ ...data });
    }
  }

  async finalizeConsultation() {
    const reviewData = this.pendingReviewData();
    if (!reviewData || !this.selectedPatient) return;

    try {
      this.isProcessing.set(true);

      // We pass the edited review data to the service
      const payload = {
        transcription: reviewData.transcription,
        summary: reviewData.rawAiData?.summary || '',
        extracted_data: {
          diseases: [reviewData.diagnosis],
          symptoms: reviewData.symptoms,
          cause: reviewData.cause,
          prescription: reviewData.prescription
        },
        care_suggestions: reviewData.care_suggestions
      };

      await this.consultationService.saveClinicalResult(payload, {
        ...this.selectedPatient,
        patientId: this.selectedPatient.uid
      });

      this.ngZone.run(() => {
        this.isProcessing.set(false);
        this.pendingReviewData.set(null);
        this.fetchPatientHistory(this.selectedPatient.uid);
      });
    } catch (err) {
      console.error("Finalization failed", err);
      this.isProcessing.set(false);
      alert("Failed to finalize consultation.");
    }
  }

  clearInlineResults() {
    this.pendingReviewData.set(null);
  }

  clearTimer() {
    if (this.timerInt) {
      clearInterval(this.timerInt);
    }
  }
}
