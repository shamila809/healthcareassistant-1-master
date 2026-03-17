import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, NavigationEnd } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { ThemeService } from '../../../services/theme.service';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule],
  template: `
    <aside class="sidebar" [class.dark]="themeService.isDarkMode()">
      <div class="sidebar-header">
        <div class="logo" (click)="goToDashboard()">
          <div class="logo-icon">H</div>
          <h2 class="gradient-text">HealthCare</h2>
        </div>
      </div>

      <nav class="sidebar-nav">
        <div class="nav-group">
          <label>Main</label>
          <a (click)="goToDashboard()" class="nav-item" [class.active]="currentPath === '/dashboard'">
            <span class="icon">🏠</span>
            <span>Dashboard</span>
          </a>

          @if (userRole() === 'doctor') {
            <a (click)="goToHistory()" class="nav-item" [class.active]="currentPath === '/history'">
              <span class="icon">🕒</span>
              <span>Consulting History</span>
            </a>
          } @else if (userRole() === 'patient') {
            <a (click)="goToHistory()" class="nav-item" [class.active]="currentPath === '/history'">
              <span class="icon">🕒</span>
              <span>Health History</span>
            </a>
            <a (click)="openPrescriptions()" class="nav-item">
              <span class="icon">💊</span>
              <span>My Prescriptions</span>
            </a>
          }
        </div>

        <div class="nav-group">
          <label>Support</label>
          <a (click)="themeService.toggleTheme()" class="nav-item theme-toggle">
            <span class="icon">{{ themeService.isDarkMode() ? '☀️' : '🌙' }}</span>
            <span>{{ themeService.isDarkMode() ? 'Light Mode' : 'Dark Mode' }}</span>
          </a>
        </div>
      </nav>

      <div class="sidebar-footer">
        <div class="user-pill glass">
          <div class="user-avatar">{{ userRole() ? userRole()[0].toUpperCase() : 'U' }}</div>
          <div class="user-info">
            <span class="u-name">{{ userRole() === 'doctor' ? 'Doctor View' : 'Patient View' }}</span>
            <span class="u-email">{{ authService.currentUser?.email }}</span>
          </div>
        </div>
        <button (click)="logout()" class="logout-btn">
          <span>Logout</span>
          <span class="icon">🚪</span>
        </button>
      </div>
    </aside>
  `,
  styles: [`
    .sidebar {
      background: var(--surface);
      backdrop-filter: blur(16px);
      border-right: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      padding: 2rem 1.25rem;
      height: 100vh;
      position: sticky;
      top: 0;
      z-index: 50;
      transition: background 0.3s ease, border-color 0.3s ease;
    }

    .sidebar-header .logo {
      display: flex;
      align-items: center;
      gap: 0.85rem;
      margin-bottom: 2.5rem;
      padding-left: 0.5rem;
      cursor: pointer;
    }

    .logo-icon {
      width: 36px;
      height: 36px;
      background: linear-gradient(135deg, var(--primary-blue) 0%, var(--accent-purple) 100%);
      color: white;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 1.3rem;
      box-shadow: 0 8px 16px -4px rgba(59, 130, 246, 0.3);
    }

    .sidebar-nav {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 1.75rem;
    }

    .nav-group {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
    }

    .nav-group label {
      font-size: 0.65rem;
      font-weight: 800;
      text-transform: uppercase;
      color: var(--text-muted);
      letter-spacing: 0.1em;
      padding-left: 1rem;
      margin-bottom: 0.4rem;
    }

    .nav-item {
      display: flex;
      align-items: center;
      gap: 0.85rem;
      padding: 0.7rem 1rem;
      border-radius: 0.85rem;
      color: var(--text-muted);
      font-weight: 600;
      font-size: 0.9rem;
      text-decoration: none;
      cursor: pointer;
      transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
    }

    .nav-item:hover {
      background: rgba(59, 130, 246, 0.08);
      color: var(--primary-blue);
      transform: translateX(4px);
    }

    .nav-item.active {
      background: var(--primary-blue);
      color: white;
      box-shadow: 0 10px 20px -5px rgba(59, 130, 246, 0.35);
    }

    .theme-toggle {
      color: var(--primary-blue);
      background: rgba(59, 130, 246, 0.05);
      border: 1px solid rgba(59, 130, 246, 0.1);
      margin: 0.5rem 0;
    }

    .sidebar-footer {
      margin-top: auto;
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    .user-pill {
      display: flex;
      align-items: center;
      gap: 0.85rem;
      padding: 0.85rem;
      border-radius: 1.25rem;
      background: var(--surface);
      border: 1px solid var(--border);
      transition: all 0.3s ease;
    }

    .user-avatar {
      width: 38px;
      height: 38px;
      border-radius: 50%;
      background: var(--bg-gray);
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      color: var(--primary-blue);
      font-size: 1.1rem;
      transition: background 0.3s ease;
    }

    .user-info {
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }
    .u-name { font-weight: 700; color: var(--text-main); font-size: 0.9rem; }
    .u-email { font-size: 0.75rem; color: var(--text-muted); white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }

    .logout-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.6rem;
      padding: 0.85rem;
      border-radius: 1rem;
      border: none;
      background: rgba(225, 29, 72, 0.1);
      color: #e11d48;
      font-weight: 700;
      font-size: 0.9rem;
      cursor: pointer;
      transition: all 0.2s;
    }

    .logout-btn:hover {
      background: rgba(225, 29, 72, 0.2);
      transform: translateY(-2px);
    }

    .gradient-text {
      background: linear-gradient(135deg, var(--primary-blue), var(--accent-purple));
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      font-weight: 800;
    }

    @media (max-width: 1024px) {
      .sidebar {
        width: 80px;
        padding: 2rem 0.5rem;
      }

      .logo h2,
      .nav-item span,
      .u-name,
      .u-email,
      .logout-btn span,
      .nav-group label {
        display: none;
      }

      .nav-item {
        justify-content: center;
        padding: 1rem 0;
      }
    }
  `]
})
export class SidebarComponent implements OnInit {
  public authService = inject(AuthService);
  public themeService = inject(ThemeService);
  private router = inject(Router);

  userRole = signal<'doctor' | 'patient'>('patient');
  currentPath = '';

  ngOnInit() {
    this.currentPath = this.router.url;
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: any) => {
      this.currentPath = event.urlAfterRedirects;
    });

    this.authService.user$.pipe(
      filter(u => !!u)
    ).subscribe(async user => {
      const role = await this.authService.getUserRole(user!.uid);
      this.userRole.set(role);
    });
  }

  goToDashboard() {
    this.router.navigate(['/dashboard']);
  }

  goToHistory() {
    this.router.navigate(['/history']);
  }

  openPrescriptions() {
    // This usually triggers a modal in dashboard. 
    // For simplicity, we could navigate to a dedicated route or use a service to open modal.
    // Given the current architecture, navigating to dashboard?tab=prescriptions is an option.
    this.router.navigate(['/dashboard'], { queryParams: { openPrescriptions: true } });
  }

  logout() {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
