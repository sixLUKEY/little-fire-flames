import { afterNextRender, Component, DestroyRef, ElementRef, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../auth/auth.service';
import { followScroll } from './scenes';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home.html',
  styleUrls: ['./hero.css', './home.css', './classes.css', './team.css', './contact.css'],
})
export class Home {
  protected readonly auth = inject(AuthService);

  constructor() {
    const host: HTMLElement = inject(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => destroyRef.onDestroy(followScroll(host)));
  }

  readonly currentYear = new Date().getFullYear();

  readonly values = [
    {
      title: 'Caring Environment',
      text: 'Safe, loving spaces where every child feels valued and supported as they grow.',
      art: 'garden',
      room: 'garden-corner',
      stroke: 'green',
      position: '--w:44%;--x:27%;--y:9%;--from:-34px',
    },
    {
      title: 'Play-Based Learning',
      text: 'Hands-on activities that spark curiosity and foster a natural love of learning.',
      art: 'music',
      room: 'music-corner',
      stroke: 'blue',
      position: '--w:56%;--x:21%;--y:11%;--from:34px',
    },
    {
      title: 'Expert Educators',
      text: 'Qualified teachers with a passion for early childhood development and education.',
      art: 'educators',
      room: 'classroom-door',
      stroke: 'yellow',
      position: '--w:50%;--x:23%;--y:9%;--from:-34px',
    },
  ];

  readonly classPrograms = [
    {
      age: '6 months – 1 year',
      name: 'Tiny Sparks',
      color: 'yellow',
      flame: '76px',
      years: [1],
      description:
        'Our caring environment nurtures the youngest learners with sensory play, music, and gentle introduction to social interaction.',
    },
    {
      age: '1 – 2 years',
      name: 'Little Embers',
      color: 'red',
      flame: '96px',
      years: [1, 2],
      description:
        'Encouraging independence and exploration through age-appropriate activities, language development, and creative play.',
    },
    {
      age: '2 – 3 years',
      name: 'Bright Flames',
      color: 'green',
      flame: '116px',
      years: [1, 2, 3],
      description:
        'Building confidence and social skills with structured learning, imaginative play, and early numeracy and literacy.',
    },
    {
      age: '3 – 4 years',
      name: 'Rising Blazes',
      color: 'blue',
      flame: '138px',
      years: [1, 2, 3, 4],
      description:
        'Preparing for formal schooling with advanced learning activities, problem-solving, and collaborative projects.',
    },
  ];

  readonly team = [
    {
      name: 'Wilhelmina Rosen',
      role: 'Principal',
      url: 'wilhelmina.jpg',
      hang: '--tilt:-2deg;--swing:-5deg;--drop:4px;--peg:#c0392f',
    },
    {
      name: 'Rebecca Nawej',
      role: 'Teacher',
      url: 'rebecca.jpg',
      hang: '--tilt:1.5deg;--swing:4deg;--drop:20px;--peg:#e5a91a',
    },
    {
      name: 'Nazeema Moses',
      role: 'Teacher',
      url: 'nazeema.jpg',
      hang: '--tilt:-1.5deg;--swing:-4deg;--drop:20px;--peg:#4f7d2c',
    },
    {
      name: 'Yolanda Lewis',
      role: 'Teacher',
      url: 'yolanda.jpg',
      hang: '--tilt:2deg;--swing:5deg;--drop:4px;--peg:#4a9cbd',
    },
  ];

  readonly directions =
    'https://www.google.com/maps/search/?api=1&query=7+Wielewaal+Crescent+Robinvale+Atlantis+7349';

  readonly groundTufts = [
    { src: 'art/grass-tuft-3.webp', style: '--l:0.2%;--tw:116px;--b:132px' },
    { src: 'art/grass-tuft-3.webp', style: '--l:11.6%;--tw:74px;--b:140px' },
    { src: 'art/grass-tuft-3.webp', style: '--l:24.2%;--tw:88px;--b:86px' },
    { src: 'art/grass-tuft-3.webp', style: '--l:33.1%;--tw:93px;--b:138px' },
    { src: 'art/grass-tuft-3.webp', style: '--l:46.3%;--tw:86px;--b:86px' },
    { src: 'art/grass-tuft-1.webp', style: '--l:57.3%;--tw:86px;--b:136px' },
    { src: 'art/grass-tuft-3.webp', style: '--l:64.7%;--tw:88px;--b:96px' },
    { src: 'art/grass-tuft-5.webp', style: '--l:78.8%;--tw:93px;--b:138px' },
    { src: 'art/grass-tuft-2.webp', style: '--l:87.3%;--tw:94px;--b:106px' },
    { src: 'art/grass-tuft-3.webp', style: '--l:93.7%;--tw:100px;--b:138px' },
    { src: 'art/grass-tuft-1.webp', style: '--l:7.8%;--tw:105px;--b:51px' },
    { src: 'art/grass-tuft-1.webp', style: '--l:19.6%;--tw:106px;--b:23px' },
    { src: 'art/grass-tuft-2.webp', style: '--l:36.8%;--tw:97px;--b:39px' },
    { src: 'art/grass-tuft-1.webp', style: '--l:51.7%;--tw:80px;--b:15px' },
    { src: 'art/grass-tuft-1.webp', style: '--l:71.0%;--tw:72px;--b:26px' },
    { src: 'art/grass-tuft-1.webp', style: '--l:83.9%;--tw:87px;--b:26px' },
    { src: 'art/grass-tuft-2.webp', style: '--l:97.6%;--tw:114px;--b:50px' },
  ];
  readonly waverTufts = [
    { src: 'art/grass-tuft-3.webp', style: '--tw:37%;left:13%;--up:-25px' },
    { src: 'art/grass-tuft-2.webp', style: '--tw:36%;left:51%;--up:-29px' },
  ];
  readonly noticeTufts = [
    { src: 'art/grass-tuft-5.webp', style: '--tw:120px;left:calc(9% - 44px);--down:46px' },
    { src: 'art/grass-tuft-1.webp', style: '--tw:86px;left:calc(9% + 20px);--down:66px' },
    { src: 'art/grass-tuft-4.webp', style: '--tw:120px;right:calc(9% - 40px);--down:46px' },
    { src: 'art/grass-tuft-3.webp', style: '--tw:84px;right:calc(9% + 22px);--down:66px' },
  ];
}
