import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected form: FormGroup = this.fb.group({
    email: this.fb.control('', [Validators.required, Validators.email]),
    password: this.fb.control('', Validators.required),
  });

  protected loading = signal(false);
  protected visible = signal(false);
  protected errorMessage = signal('');
  protected readonly parent = this.route.snapshot.queryParams['returnUrl'] === '/parents-corner';
  protected readonly ended = this.route.snapshot.queryParamMap.has('ended');

  protected onSubmit(): void {
    if (this.loading() || this.form.invalid) return;
    this.errorMessage.set('');
    this.loading.set(true);
    const returnUrl: string = this.route.snapshot.queryParams['returnUrl'] ?? '';
    this.auth.login(this.form.getRawValue()).subscribe({
      next: ({ role }) => {
        this.loading.set(false);
        const staffPage = returnUrl.startsWith('/learner-centre/') ? returnUrl : '/learner-centre';
        this.router.navigateByUrl(role === 'parent' ? '/parents-corner' : staffPage);
      },
      error: (err: { error?: { message?: string }; message?: string; status?: number }) => {
        this.loading.set(false);
        this.errorMessage.set(
          err.status === 0
            ? 'Could not connect to the school. Check your connection and try again.'
            : err.error?.message || 'Sign in failed. Check your email and password and try again.',
        );
      },
    });
  }
}
