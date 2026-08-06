import {
  HttpInterceptorFn,
  HttpRequest,
  HttpHandlerFn,
  HttpEvent,
  HttpResponse,
  HttpErrorResponse
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, throwError, BehaviorSubject, switchMap, filter, take } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { CryptoService } from '../services/crypto.service';
import { AuthService } from '../services/auth.service';

/** Evita lanzar multiples refresh en paralelo */
let isRefreshing = false;
const refreshDone$ = new BehaviorSubject<string | null>(null);

/** Clonar la peticion anadiendo el header Authorization */
function addAuthHeader(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return req.clone({ setHeaders: { Authorization: 'Bearer ' + token } });
}

export const payloadEncryptionInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn
): Observable<HttpEvent<unknown>> => {
  const cryptoService = inject(CryptoService);
  const authService = inject(AuthService);

  // CRITICO: Forzar withCredentials en todas las peticiones para que el navegador acepte y envie cookies HttpOnly
  let modifiedReq = req.clone({ withCredentials: true });

  // Evitar anadir header de autorizacion a las rutas de auth (login, refresh, logout)
  const isAuthRoute = req.url.includes('/auth/login/') || 
                      req.url.includes('/auth/token/refresh/') ||
                      req.url.includes('/auth/logout/');

  // 1. Anadir Authorization header si tenemos token en memoria y no es ruta de auth
  const token = authService.getToken();
  if (token && !isAuthRoute) {
    modifiedReq = addAuthHeader(modifiedReq, token);
  }

  // 2. Encriptar body (POST/PUT/PATCH con JSON, no FormData)
  const esPostPutPatch = ['POST', 'PUT', 'PATCH'].includes(modifiedReq.method);
  const esJson = !modifiedReq.headers.has('Content-Type') || modifiedReq.headers.get('Content-Type')?.includes('application/json');
  const esFormData = modifiedReq.body instanceof FormData;

  if (esPostPutPatch && esJson && !esFormData && modifiedReq.body) {
    try {
      const plainText = JSON.stringify(modifiedReq.body);
      const encrypted = cryptoService.encrypt(plainText);
      modifiedReq = modifiedReq.clone({
        body: encrypted,
        headers: modifiedReq.headers.set('Content-Type', 'application/json')
      });
    } catch (e) {
      console.error('Error encriptando peticion:', e);
    }
  }

  return next(modifiedReq).pipe(
    // 3. Desencriptar respuesta
    map((event: HttpEvent<unknown>) => {
      if (event instanceof HttpResponse && event.body) {
        const body = event.body as any;
        if (body && body.iv && body.data) {
          try {
            const decryptedText = cryptoService.decrypt(body.iv, body.data);
            const decryptedJson = JSON.parse(decryptedText);
            return event.clone({ body: decryptedJson });
          } catch (e) {
            console.error('Error desencriptando respuesta:', e);
          }
        }
      }
      return event;
    }),
    // 4. Manejo de 401: auto-refresh del access token
    catchError((error: HttpErrorResponse) => {
      const isLoginEndpoint = req.url.includes('/auth/login/');
      const isRefreshEndpoint = req.url.includes('/auth/token/refresh/');

      if (error.status === 401 && !isLoginEndpoint && !isRefreshEndpoint) {
        if (!isRefreshing) {
          isRefreshing = true;
          refreshDone$.next(null);

          return authService.refreshToken().pipe(
            switchMap(res => {
              isRefreshing = false;
              refreshDone$.next(res.access);
              // Reintentar la peticion original con el nuevo token
              return next(addAuthHeader(req, res.access));
            }),
            catchError(refreshErr => {
              isRefreshing = false;
              return throwError(() => refreshErr);
            })
          );
        } else {
          // Esperar a que termine el refresh en curso
          return refreshDone$.pipe(
            filter(t => t !== null),
            take(1),
            switchMap(newToken => next(addAuthHeader(req, newToken!)))
          );
        }
      }

      return throwError(() => error);
    })
  );
};