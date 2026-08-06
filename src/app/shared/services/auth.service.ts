import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, tap, catchError, throwError } from 'rxjs';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';

export interface SessionInfo {
  nombre: string;
  rol: 'admin' | 'portero' | 'docente' | 'estudiante' | string;
  sede_id: number | null;
  sede: string | null;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly SESSION_KEY = 'session_info';
  private readonly API = environment.apiUrl;

  /** El access token SOLO vive en memoria - nunca en localStorage/sessionStorage */
  private _accessToken: string | null = null;

  /** Estado de autenticacion observable para guards y componentes */
  private _isAuthenticated$ = new BehaviorSubject<boolean>(false);
  public isAuthenticated$ = this._isAuthenticated$.asObservable();

  constructor(private http: HttpClient, private router: Router) {
    this.tryRestoreSession();
  }

  setSession(accessToken: string, sessionInfo: SessionInfo): void {
    this._accessToken = accessToken;
    sessionStorage.setItem(this.SESSION_KEY, JSON.stringify(sessionInfo));
    this._isAuthenticated$.next(true);
  }

  getToken(): string | null {
    return this._accessToken;
  }

  getSessionInfo(): SessionInfo | null {
    const raw = sessionStorage.getItem(this.SESSION_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as SessionInfo;
    } catch {
      return null;
    }
  }

  isAuthenticated(): boolean {
    return this._accessToken !== null;
  }

  getRol(): string | null {
    return this.getSessionInfo()?.rol ?? null;
  }

  refreshToken(): Observable<{ access: string }> {
    return this.http
      .post<{ access: string }>(
        this.API + '/auth/token/refresh/',
        {},
        { withCredentials: true }
      )
      .pipe(
        tap(res => {
          this._accessToken = res.access;
          this._isAuthenticated$.next(true);
        }),
        catchError(err => {
          this.clearSession();
          return throwError(() => err);
        })
      );
  }

  private tryRestoreSession(): void {
    const sessionInfo = this.getSessionInfo();
    if (!sessionInfo) return;
    this.refreshToken().subscribe({ error: () => sessionStorage.removeItem(this.SESSION_KEY) });
  }

  logout(): void {
    this.http
      .post(this.API + '/auth/logout/', {}, { withCredentials: true })
      .subscribe({ error: () => {} });
    this.clearSession();
    this.router.navigate(['/login']);
  }

  private clearSession(): void {
    this._accessToken = null;
    sessionStorage.removeItem(this.SESSION_KEY);
    this._isAuthenticated$.next(false);
  }
}