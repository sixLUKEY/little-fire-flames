import { HttpClient } from '@angular/common/http';
import { defer, map, switchMap, type Observable } from 'rxjs';
import type { AuthUser, LoginRequest, LoginResponse } from '@api/types';
import type { AppConfig } from '../core/app-config';

interface AuthResult {
  AuthenticationResult?: { IdToken?: string; ExpiresIn?: number };
}

/** Only the API's verified session can assign access. Never decode browser claims into roles. */
export function signInWithCognito(
  http: HttpClient,
  { apiUrl, cognito }: AppConfig,
  credentials: LoginRequest,
): Observable<LoginResponse> {
  return defer(() => {
    if (
      !cognito?.clientId ||
      !/^[a-z]{2}-[a-z0-9-]+-\d+$/.test(cognito.region) ||
      !cognito.userPoolId?.startsWith(cognito.region + '_') ||
      new URL(apiUrl).protocol !== 'https:'
    ) {
      throw new Error('Incomplete school sign-in configuration.');
    }
    return http.post<AuthResult>(
      'https://cognito-idp.' + cognito.region + '.amazonaws.com/',
      {
        AuthFlow: 'USER_PASSWORD_AUTH',
        ClientId: cognito.clientId,
        AuthParameters: {
          USERNAME: credentials.email?.trim(),
          PASSWORD: credentials.password,
        },
      },
      {
        headers: {
          'Content-Type': 'application/x-amz-json-1.1',
          'X-Amz-Target': 'AWSCognitoIdentityProviderService.InitiateAuth',
        },
        redirect: 'error',
      },
    );
  }).pipe(
    switchMap(({ AuthenticationResult: result }) => {
      const token = result?.IdToken;
      const seconds = result?.ExpiresIn;
      if (!token || !seconds || !Number.isSafeInteger(seconds) || seconds < 1) {
        throw new Error('School account sign-in did not finish.');
      }
      return http
        .get<AuthUser>(apiUrl.replace(/\/+$/, '') + '/v1/session', {
          headers: { Authorization: token },
          redirect: 'error',
        })
        .pipe(
          map(({ userId, email, role }) => {
            if (!userId || !['parent', 'teacher', 'principal'].includes(role)) {
              throw new Error('Missing school access.');
            }
            return { userId, email, role, token, expiresIn: seconds };
          }),
        );
    }),
  );
}
