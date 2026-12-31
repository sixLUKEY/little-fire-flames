import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { AuthService } from './auth/auth.service';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should offer a sign-in link to a signed-out visitor', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('nav a[href="/login"]')?.textContent?.trim()).toBe('Sign in');
  });

  it('keeps staff items out of the menu until someone signs in', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const menu = () =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('#links a'), (a) =>
        a.textContent?.trim(),
      );
    expect(menu()).toEqual(['Home', 'Our classes', 'Contact', 'Parents’ Corner', 'Sign in']);

    TestBed.inject(AuthService).currentUser.set({ userId: '1', role: 'principal' });
    await fixture.whenStable();
    expect(menu().at(-1)).toBe('Open Teachers’ Corner');
    expect(menu()).not.toContain('Results');
  });
});
