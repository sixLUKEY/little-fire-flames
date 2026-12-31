import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AppConfigService } from '../core/app-config.service';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

describe('School sign-in', () => {
  const apiUrl = 'https://school.example.test/prod';
  const cognito = { region: 'af-south-1', userPoolId: 'af-south-1_example', clientId: 'example' };
  const idp = 'https://cognito-idp.af-south-1.amazonaws.com/';
  const credentials = { email: 'family@example.test', password: 'fictional' };
  let http: HttpTestingController;
  let auth: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        {
          provide: AppConfigService,
          useValue: { apiUrl, cognito, getConfig: () => ({ apiUrl, cognito }) },
        },
      ],
    });
    localStorage.setItem('lff_token', 'old demo sign-in');
    localStorage.setItem('lff_user', JSON.stringify({ userId: 'dev', role: 'principal' }));
    localStorage.setItem('lff_ends', String(Date.now() + 60000));
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => {
    auth.clear();
    http.verify();
  });

  function confirmIdentity() {
    const request = http.expectOne(idp);
    expect(request.request.headers.has('Authorization')).toBe(false);
    expect(request.request.body.AuthFlow).toBe('USER_PASSWORD_AUTH');
    request.flush({ AuthenticationResult: { IdToken: 'id', ExpiresIn: 3600 } });
    expect(auth.isAuthenticated()).toBe(false);
    const session = http.expectOne(apiUrl + '/v1/session');
    expect(session.request.headers.get('Authorization')).toBe('id');
    return session;
  }

  it('keeps the sign-in in memory and restricts the token to the school API', () => {
    auth.login(credentials).subscribe();
    confirmIdentity().flush({ role: 'teacher', userId: 'teacher' });
    expect(auth.hasRole('teacher')).toBe(true);
    expect(localStorage.getItem('lff_token')).toBeNull();
    const client = TestBed.inject(HttpClient);
    for (const url of [
      '/config.json',
      'https://other.example.test/prod/v1/learners',
      apiUrl + '2/v1/learners',
    ]) {
      client.get(url).subscribe();
      const request = http.expectOne(url);
      expect(request.request.headers.has('Authorization')).toBe(false);
      request.flush({});
    }
    client.get(apiUrl + '/v1/learners/001').subscribe();
    const request = http.expectOne(apiUrl + '/v1/learners/001');
    expect(request.request.headers.get('Authorization')).toBe('id');
    request.flush({ data: [] });
  });

  it('rejects an unassigned session', () => {
    const error = vi.fn();
    auth.login(credentials).subscribe({ error });
    confirmIdentity().flush({ role: 'parent', userId: 'nobody' });
    expect(error).toHaveBeenCalled();
    expect(auth.getToken()).toBeNull();
  });

  it('never falls back to demo login after a Cognito challenge', () => {
    const error = vi.fn();
    auth.login(credentials).subscribe({ error });
    http.expectOne(idp).flush({ ChallengeName: 'NEW_PASSWORD_REQUIRED' });
    expect(error).toHaveBeenCalled();
    expect(auth.isAuthenticated()).toBe(false);
  });
});
