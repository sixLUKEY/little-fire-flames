import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { ApiService } from '../api/api.service';
import type { AuthUser, LoginRequest, LoginResponse, UserRole } from '@api/types';

import { HttpClient } from '@angular/common/http';
import { AppConfigService } from '../core/app-config.service';
import { environment } from '../../environments/environment';
import { signInWithCognito } from './cognito';

const TOKEN_KEY = 'lff_token';
const USER_KEY = 'lff_user';
const ENDS_KEY = 'lff_ends';
/** Seconds, when the server names no other time. */
const DEFAULT_LIFETIME = 3600;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);
  readonly usesCognito =
    environment.production ||
    Boolean(this.config.cognito?.userPoolId || this.config.cognito?.clientId);

  private token: string | null = null;
  private user: AuthUser | null = null;
  private ends = 0;
  private timer?: ReturnType<typeof setTimeout>;

  /** Reactive state for templates. */
  readonly currentUser = signal<AuthUser | null>(null);
  readonly isAuthenticated = signal<boolean>(false);
  /** The sign-in is over, but Teachers’ Corner is open and first checks for unsaved work. */
  readonly expired = signal(false);

  constructor() {
    if (this.usesCognito) this.clear();
    else this.loadFromStorage();
    // Timers stand still while a computer sleeps, so look again when it wakes.
    const check = () => this.checkTime();
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
      clearTimeout(this.timer);
    });
  }

  private loadFromStorage(): void {
    try {
      const t = localStorage.getItem(TOKEN_KEY);
      const u = localStorage.getItem(USER_KEY);
      this.ends = Number(localStorage.getItem(ENDS_KEY));
      if (t && u && this.ends > Date.now()) {
        this.token = t;
        this.user = JSON.parse(u) as AuthUser;
        this.currentUser.set(this.user);
        this.isAuthenticated.set(true);
        this.checkTime();
      } else this.clear();
    } catch {
      this.clear();
    }
  }

  getToken(): string | null {
    return this.ends > Date.now() ? this.token : null;
  }

  getCurrentUser(): AuthUser | null {
    return this.user;
  }

  hasRole(role: UserRole): boolean {
    return this.user?.role === role;
  }

  hasAnyRole(roles: UserRole[]): boolean {
    return this.user != null && roles.includes(this.user.role);
  }

  login(credentials: LoginRequest): Observable<LoginResponse> {
    const login = this.usesCognito
      ? signInWithCognito(this.http, this.config.getConfig(), credentials)
      : this.api.login(credentials);
    return login.pipe(
      tap((res) => {
        this.token = res.token;
        this.user = {
          userId: res.userId,
          email: res.email,
          role: res.role,
        };

        this.ends = Date.now() + (res.expiresIn ?? DEFAULT_LIFETIME) * 1000;
        // Real credentials and roles live in memory for this tab only.
        if (!this.usesCognito) {
          localStorage.setItem(TOKEN_KEY, res.token);
          localStorage.setItem(USER_KEY, JSON.stringify(this.user));
          localStorage.setItem(ENDS_KEY, String(this.ends));
        }
        this.currentUser.set(this.user);
        this.isAuthenticated.set(true);
        this.expired.set(false);
        this.checkTime();
      }),
    );
  }

  logout(): void {
    // A page with unsaved work may keep the person there. Then they stay signed in.
    this.router.navigate(['/']).then((left) => {
      if (left !== false) this.clear();
    });
  }

  /** Asks for a new sign-in, and comes back to the same page after it. */
  signInAgain(): void {
    const returnUrl = this.router.url;
    this.clear();
    this.router.navigate(['/login'], { queryParams: { returnUrl, ended: 1 } });
  }

  private checkTime(): void {
    clearTimeout(this.timer);
    if (!this.user) return;
    const left = this.ends - Date.now();
    if (left > 0) this.timer = setTimeout(() => this.checkTime(), left);
    else if (this.router.url.startsWith('/learner-centre')) this.expired.set(true);
    else if (this.router.url.startsWith('/parents-corner')) this.signInAgain();
    else this.clear();
  }

  clear(): void {
    clearTimeout(this.timer);
    this.expired.set(false);
    this.token = null;
    this.user = null;
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(ENDS_KEY);
    this.currentUser.set(null);
    this.isAuthenticated.set(false);
  }
}
