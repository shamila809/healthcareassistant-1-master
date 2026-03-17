import { Component, inject, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet, ActivatedRoute } from '@angular/router';
import { SidebarComponent } from '../sidebar/sidebar';
import { PrescriptionListComponent } from '../../../shared/components/prescription-list/prescription-list';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, SidebarComponent, PrescriptionListComponent],
  template: `
    <div class="main-layout">
      <!-- Persistent Sidebar -->
      <app-sidebar></app-sidebar>

      <!-- Dynamic Content Area -->
      <main class="content-area">
        <router-outlet></router-outlet>
      </main>

      <!-- Global Modals -->
      <app-prescription-list [isOpen]="prescriptionModalOpen" (close)="prescriptionModalOpen = false">
      </app-prescription-list>
    </div>
  `,
  styles: [`
    .main-layout {
      display: grid;
      grid-template-columns: var(--sidebar-width) 1fr;
      min-height: 100vh;
      background: var(--bg-gray);
      color: var(--text-main);
    }

    .content-area {
      overflow-y: auto;
      height: 100vh;
      animation: fadeIn 0.4s ease-out;
    }

    @keyframes fadeIn {
      from { opacity: 0; transform: translateY(5px); }
      to { opacity: 1; transform: translateY(0); }
    }

    @media (max-width: 1024px) {
      .main-layout {
        grid-template-columns: 80px 1fr;
      }
    }
  `]
})
export class LayoutComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private subs = new Subscription();

  prescriptionModalOpen = false;

  ngOnInit() {
    this.subs.add(
      this.route.queryParams.subscribe(params => {
        if (params['openPrescriptions'] === 'true') {
          this.prescriptionModalOpen = true;
        }
      })
    );
  }

  ngOnDestroy() {
    this.subs.unsubscribe();
  }
}
