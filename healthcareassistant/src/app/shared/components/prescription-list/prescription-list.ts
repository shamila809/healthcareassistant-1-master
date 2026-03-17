import { Component, Input, Output, EventEmitter, OnInit, inject, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../../services/auth.service';
import { FirestoreService, MedicalRecord } from '../../../services/firestore.service';
import { DataStateService } from '../../../services/data-state.service';

@Component({
  selector: 'app-prescription-list',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (isOpen) {
      <div class="modal-overlay">
        <div class="modal-card glass custom-scrollbar">
          <div class="modal-header">
            <h2 class="gradient-text">Medical Prescriptions</h2>
            <button (click)="onClose()" class="close-btn">✕</button>
          </div>

          @if (prescriptions().length === 0 && !dataState.loadingHistory()) {
            <div class="empty-state">
              <span class="icon">💊</span>
              <h3>No Prescriptions Yet</h3>
              <p>Generated prescriptions will appear here.</p>
            </div>
          } @else {
            <div class="prescription-list">
              @for (p of prescriptions(); track p.id) {
                <div class="prescription-card">
                  <div class="disease-header">
                    <label>Condition / Disease</label>
                    <p>{{ p.diagnosis }}</p>
                  </div>
                  <div class="medicine-table-container">
                    <table class="prescription-table">
                      <thead>
                        <tr>
                          <th>Medicine Name</th>
                          <th>Dosage</th>
                          <th>Timing</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (m of p.prescription; track m.name + m.dosage) {
                          <tr>
                            <td><strong>{{ m.name }}</strong></td>
                            <td>{{ m.dosage }}</td>
                            <td>{{ m.frequency }}</td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: [`
    .modal-overlay {
      position: fixed;
      inset: 0;
      z-index: 100;
      background: rgba(0, 0, 0, 0.4);
      backdrop-filter: blur(8px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
      animation: fadeIn 0.3s ease;
    }

    @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }

    .modal-card {
      width: 100%;
      max-width: 48rem;
      max-height: 85vh;
      overflow-y: auto;
      border-radius: 2rem;
      padding: 2.5rem;
      position: relative;
      animation: zoomIn 0.4s cubic-bezier(0.16, 1, 0.3, 1);
    }

    @keyframes zoomIn { from { opacity: 0; transform: scale(0.95); } to { opacity: 1; transform: scale(1); } }

    .modal-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 2rem;
      h2 { margin: 0; font-size: 1.75rem; }
    }

    .close-btn {
      width: 2.5rem;
      height: 2.5rem;
      border-radius: 1rem;
      border: 1px solid var(--border);
      background: white;
      cursor: pointer;
      transition: all 0.2s;
      &:hover { background: #fee2e2; color: #ef4444; border-color: #fecaca; }
    }

    .prescription-list {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .prescription-card {
      background: white;
      border-radius: 1.5rem;
      padding: 0;
      border: 1px solid var(--border);
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.02);
      overflow: hidden;
      margin-bottom: 1rem;
    }

    .disease-header {
      padding: 1.5rem;
      background: #fcfcfc;
      border-bottom: 1px solid #f1f5f9;
      label { font-size: 0.7rem; text-transform: uppercase; font-weight: 800; color: #94a3b8; display: block; margin-bottom: 0.5rem; letter-spacing: 0.05em; }
      p { font-family: var(--font-heading); font-size: 1.25rem; font-weight: 800; color: #1e293b; margin: 0; letter-spacing: -0.01em; }
    }

    .medicine-table-container {
      width: 100%;
      overflow-x: auto;
    }

    .prescription-table {
      width: 100%;
      border-collapse: collapse;
      text-align: center;
      font-family: var(--font-body);
    }

    .prescription-table th {
      background: #f8fafc;
      padding: 1.25rem 1rem;
      font-size: 0.75rem;
      font-family: var(--font-heading);
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #64748b;
      border-bottom: 2px solid #f1f5f9;
    }

    .prescription-table td {
      padding: 1.5rem 1rem;
      font-size: 1rem;
      color: #1e293b;
      border-bottom: 1px solid #f1f5f9;
      letter-spacing: 0.01em;
    }

    .prescription-table tr:nth-child(even) {
      background: #f8faff;
    }

    .prescription-table tr:last-child td {
      border-bottom: none;
    }

    .prescription-table td strong {
      color: #3b82f6;
      font-weight: 700;
    }

    .loading-state { text-align: center; padding: 4rem 0; }
    .spinner {
      width: 3rem; height: 3rem;
      border: 3px solid rgba(59, 130, 246, 0.1);
      border-top-color: #3b82f6;
      border-radius: 50%;
      animation: spin 1s linear infinite;
      margin: 0 auto 1rem;
    }
    @keyframes spin { to { transform: rotate(360deg); } }

    .empty-state {
      text-align: center;
      padding: 4rem 0;
      .icon { font-size: 3rem; display: block; margin-bottom: 1rem; }
      h3 { margin: 0; color: #1e293b; }
      p { color: #64748b; }
    }

    /* Mobile Responsive */
    @media (max-width: 600px) {
      .modal-card { padding: 1.5rem; }
      .prescription-table th, .prescription-table td {
        padding: 0.75rem 0.5rem;
        font-size: 0.85rem;
      }
    }
  `]
})
export class PrescriptionListComponent {
  @Input() isOpen = false;
  @Output() close = new EventEmitter<void>();

  public dataState = inject(DataStateService);
  prescriptions = this.dataState.prescriptions;

  constructor() {
    effect(() => {
      if (this.isOpen) {
        console.time("Prescription Load");
        // No need to fetch, data is reactive in prescriptions signal
        console.timeEnd("Prescription Load");
      }
    });
  }

  onClose() {
    this.close.emit();
  }
}
