import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, CommonModule, RouterLink],
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss'
})
export class RegisterComponent {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);

  registerForm = this.fb.group({
    fullName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{6,12}$/)]],
    confirmPassword: ['', Validators.required],
    age: [null as number | null, [Validators.required, Validators.min(0)]],
    gender: ['', Validators.required],
    bloodGroup: ['', Validators.required],
    height: [''],
    weight: [''],
    phone: ['', [Validators.required, Validators.pattern('^[0-9+ ]*$')]]
  }, { validators: this.passwordMatchValidator });

  passwordMatchValidator(control: AbstractControl): ValidationErrors | null {
    const password = control.get('password')?.value;
    const confirmPassword = control.get('confirmPassword')?.value;
    return password === confirmPassword ? null : { mismatch: true };
  }

  errorMessage = '';
  loading = false;

  async onSubmit() {
    if (this.registerForm.invalid) return;

    console.log("Registration process started...");
    this.loading = true;
    this.errorMessage = '';

    try {
      const { email, password, confirmPassword, ...profileData } = this.registerForm.getRawValue();
      console.log("Calling authService.register with email:", email);
      await this.authService.register(email!, password!, profileData);
      console.log("Registration successful! Navigating to dashboard...");
      this.router.navigate(['/dashboard']);
    } catch (error: any) {
      console.error("Registration FAILED:", error);
      this.errorMessage = error.message || 'Registration failed. Please try again.';
    } finally {
      this.loading = false;
    }
  }
}
