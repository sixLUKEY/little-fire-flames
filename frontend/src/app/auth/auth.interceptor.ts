import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AppConfigService } from '../core/app-config.service';
import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  // Config loads before AuthService. Never attach tokens to bootstrap or Cognito requests.
  if (req.url === 'config.json' || req.url === '/config.json' || req.headers.has('Authorization')) return next(req);
  const config = inject(AppConfigService);
  const api = new URL(config.apiUrl, document.baseURI);
  const target = new URL(req.url, document.baseURI);
  const path = api.pathname.replace(/\/+$/, '') + '/v1/';
  if (target.origin !== api.origin || !target.pathname.startsWith(path)) return next(req);

  const auth = inject(AuthService);
  const token = auth.getToken();
  if (!token) return next(req);
  return next(
    req.clone({
      setHeaders: { Authorization: auth.usesCognito ? token : 'Bearer ' + token },
      redirect: 'error',
    }),
  );
};
