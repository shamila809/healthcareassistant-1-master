import { Component, Input, Output, EventEmitter, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { AuthService } from '../../../services/auth.service';

@Component({
  selector: 'app-update-password-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './update-password-modal.component.html',
  styleUrl: './update-password-modal.component.scss'
})
export class UpdatePasswordModalComponent {
  @Input() isOpen = false;
  @Output() close = new EventEmitter<void>();
  @Output() passwordUpdated = new EventEmitter<void>();

  private fb = inject(FormBuilder);
  private authService = inject(AuthService);

  loading = false;
  errorMessage = '';
  successMessage = '';

  passwordForm = this.fb.group({
    password: ['', [Validators.required, Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{6,12}$/)]],
    confirmPassword: ['', Validators.required]
  }, { validators: this.passwordMatchValidator });

  passwordMatchValidator(control: AbstractControl): ValidationErrors | null {
    const password = control.get('password')?.value;
    const confirmPassword = control.get('confirmPassword')?.value;
    return password === confirmPassword ? null : { mismatch: true };
  }

  onClose() {
    this.close.emit();
    this.resetForm();
  }

  resetForm() {
    this.passwordForm.reset();
    this.errorMessage = '';
    this.successMessage = '';
  }

  async onSubmit() {
    if (this.passwordForm.invalid) return;

    this.loading = true;
    this.errorMessage = '';
    this.successMessage = '';

    try {
      const { password } = this.passwordForm.value;
      await this.authService.updateUserPassword(password!);
      this.successMessage = 'Password updated successfully!';
      setTimeout(() => {
        this.passwordUpdated.emit();
        this.onClose();
      }, 1500);
    } catch (error: any) {
      if (error.code === 'auth/requires-recent-login') {
        this.errorMessage = 'Please log out and log back in to update your password.';
      } else {
        this.errorMessage = error.message || 'Failed to update password. Please try again.';
      }
    } finally {
      this.loading = false;
    }
  }
}
