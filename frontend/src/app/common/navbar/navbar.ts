import { Component, DestroyRef, ElementRef, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../auth/auth.service';

@Component({
  selector: 'lff-navbar',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './navbar.html',
  styleUrl: './navbar.css',
  host: {
    '(document:keydown.escape)': 'closeMenu()',
    '(document:click)': 'onOutsideClick($event)',
  },
})
export class Navbar {
  /** The part of the home page on screen. The menu names no others, so they count as the one before. */
  protected readonly section = signal<'home' | 'classes' | 'contact'>('home');

  constructor() {
    const follow = () => this.section.set(this.sectionOnScreen());
    window.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', follow);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('scroll', follow);
      window.removeEventListener('resize', follow);
    });
  }

  protected at(section: string): boolean {
    return this.router.url.split(/[?#]/)[0] === '/' && this.section() === section;
  }

  /** A section counts once it reaches the middle of the screen. */
  private sectionOnScreen() {
    const reached = (id: string) => {
      const top = document.getElementById(id)?.getBoundingClientRect().top;
      return top !== undefined && top <= window.innerHeight / 2;
    };
    // On a tall screen the page can end before Contact gets that far.
    const page = document.documentElement;
    const atEnd =
      window.scrollY > 0 && window.scrollY + window.innerHeight >= page.scrollHeight - 2;
    if (reached('contact') || (atEnd && document.getElementById('contact'))) return 'contact';
    return reached('classes') ? 'classes' : 'home';
  }

  protected readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  private readonly element: ElementRef<HTMLElement> = inject(ElementRef);
  protected readonly open = signal(false);

  protected closeMenu(): void {
    if (this.open()) {
      this.open.set(false);
      this.element.nativeElement.querySelector<HTMLButtonElement>('.menu')?.focus();
    }
  }

  protected onOutsideClick(event: MouseEvent): void {
    if (!this.element.nativeElement.contains(event.target as Node)) this.open.set(false);
  }
}
