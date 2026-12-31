import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { AuthService } from './auth.service';

describe('AuthService', () => {
  const hour = 3600_000;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  function signIn(): AuthService {
    const auth = TestBed.inject(AuthService);
    auth.login({ email: 'a@lff.test', password: 'x' }).subscribe();
    TestBed.inject(HttpTestingController)
      .expectOne((req) => req.method === 'POST')
      .flush({ token: 't', userId: '1', role: 'teacher', expiresIn: 3600 });
    return auth;
  }

  it('ends the sign-in after the time that the server names', () => {
    const auth = signIn();
    vi.advanceTimersByTime(hour - 1000);
    expect(auth.isAuthenticated()).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(auth.currentUser()).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('waits in Teachers’ Corner, where scores can be unsaved', () => {
    const auth = signIn();
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/learner-centre/results');
    vi.advanceTimersByTime(hour);
    expect(auth.expired()).toBe(true);
    expect(auth.isAuthenticated()).toBe(true);
  });

  it('forgets a stored sign-in that is over, or that never had an end', () => {
    for (const ends of ['1', null]) {
      localStorage.setItem('lff_token', 't');
      localStorage.setItem('lff_user', '{"userId":"1","role":"teacher"}');
      if (ends) localStorage.setItem('lff_ends', ends);
      TestBed.resetTestingModule();
      expect(TestBed.inject(AuthService).isAuthenticated()).toBe(false);
      expect(localStorage.getItem('lff_user')).toBeNull();
    }
  });
});
