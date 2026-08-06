import { Injectable, NgZone } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, tap, catchError, throwError, fromEvent, merge, Subscription } from 'rxjs';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';

export interface SessionInfo {
  nombre: string;
  rol: 'admin' | 'portero' | 'docente' | 'estudiante' | string;
  sede_id: number | null;
  sede: string | null;
}

/** Configuracion de inactividad */
const INACTIVITY_TIMEOUT_MS  = 15 * 60 * 1000; // 15 minutos
const INACTIVITY_WARNING_MS  = 13 * 60 * 1000; // advertencia a los 13 min
const WARNING_COUNTDOWN_S    = 2 * 60;          // 2 min = 120 seg de countdown

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly SESSION_KEY = 'session_info';
  private readonly API = `${environment.apiUrl}/api/v1`;

  /** El access token SOLO vive en memoria - nunca en localStorage/sessionStorage */
  private _accessToken: string | null = null;

  /** Estado de autenticacion observable */
  private _isAuthenticated$ = new BehaviorSubject<boolean>(false);
  public isAuthenticated$ = this._isAuthenticated$.asObservable();

  /** Estado de la advertencia de inactividad */
  private _showWarning$ = new BehaviorSubject<boolean>(false);
  public showWarning$ = this._showWarning$.asObservable();

  private _warningCountdown$ = new BehaviorSubject<number>(WARNING_COUNTDOWN_S);
  public warningCountdown$ = this._warningCountdown$.asObservable();

  // Timers internos
  private _inactivityTimer: ReturnType<typeof setTimeout> | null = null;
  private _warningTimer: ReturnType<typeof setTimeout> | null = null;
  private _countdownInterval: ReturnType<typeof setInterval> | null = null;
  private _activitySub: Subscription | null = null;

  constructor(
    private http: HttpClient,
    private router: Router,
    private ngZone: NgZone
  ) {
    this.tryRestoreSession();
  }

  // --- Setters / Getters ---------------------------------------------------

  setSession(accessToken: string, sessionInfo: SessionInfo): void {
    this._accessToken = accessToken;
    sessionStorage.setItem(this.SESSION_KEY, JSON.stringify(sessionInfo));
    this._isAuthenticated$.next(true);
    this.startInactivityWatch();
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

  // --- Inactividad ---------------------------------------------------------

  /**
   * Inicia la vigilancia de inactividad. Se escuchan eventos del usuario para
   * resetear el timer. Corre fuera de NgZone para no disparar change detection
   * en cada movimiento del mouse.
   */
  private startInactivityWatch(): void {
    this.stopInactivityWatch();

    this.ngZone.runOutsideAngular(() => {
      // Eventos que cuentan como actividad del usuario
      this._activitySub = merge(
        fromEvent(document, 'mousemove'),
        fromEvent(document, 'keydown'),
        fromEvent(document, 'click'),
        fromEvent(document, 'touchstart'),
        fromEvent(document, 'scroll')
      ).subscribe(() => this.resetInactivityTimer());

      this.scheduleInactivityTimers();
    });
  }

  private stopInactivityWatch(): void {
    this._activitySub?.unsubscribe();
    this._activitySub = null;
    this.clearAllTimers();
  }

  private resetInactivityTimer(): void {
    // Si la advertencia ya estaba mostrando, ocultarla al detectar actividad
    if (this._showWarning$.value) {
      this.ngZone.run(() => {
        this._showWarning$.next(false);
        this._warningCountdown$.next(WARNING_COUNTDOWN_S);
      });
    }
    this.clearAllTimers();
    this.scheduleInactivityTimers();
  }

  private scheduleInactivityTimers(): void {
    // Timer de advertencia (a los 13 min)
    this._warningTimer = setTimeout(() => {
      this.ngZone.run(() => {
        this._showWarning$.next(true);
        this._warningCountdown$.next(WARNING_COUNTDOWN_S);
        this.startCountdown();
      });
    }, INACTIVITY_WARNING_MS);

    // Timer de logout (a los 15 min)
    this._inactivityTimer = setTimeout(() => {
      this.ngZone.run(() => this.logoutByInactivity());
    }, INACTIVITY_TIMEOUT_MS);
  }

  private startCountdown(): void {
    let remaining = WARNING_COUNTDOWN_S;
    this._countdownInterval = setInterval(() => {
      remaining--;
      this._warningCountdown$.next(remaining);
      if (remaining <= 0) this.clearCountdown();
    }, 1000);
  }

  private clearAllTimers(): void {
    if (this._inactivityTimer) { clearTimeout(this._inactivityTimer); this._inactivityTimer = null; }
    if (this._warningTimer)    { clearTimeout(this._warningTimer);    this._warningTimer = null;    }
    this.clearCountdown();
  }

  private clearCountdown(): void {
    if (this._countdownInterval) { clearInterval(this._countdownInterval); this._countdownInterval = null; }
  }

  /** Llamado por el usuario desde el modal de advertencia para extender la sesion */
  extendSession(): void {
    this._showWarning$.next(false);
    this._warningCountdown$.next(WARNING_COUNTDOWN_S);
    this.resetInactivityTimer();
  }

  private logoutByInactivity(): void {
    this._showWarning$.next(false);
    this.clearAllTimers();
    this.logout(true);
  }

  // --- Refresh -------------------------------------------------------------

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
    this.refreshToken().subscribe({
      next: () => this.startInactivityWatch(),
      error: () => sessionStorage.removeItem(this.SESSION_KEY)
    });
  }

  // --- Logout --------------------------------------------------------------

  logout(byInactivity = false): void {
    this.stopInactivityWatch();
    this.http
      .post(this.API + '/auth/logout/', {}, { withCredentials: true })
      .subscribe({ error: () => {} });
    this.clearSession();
    this.router.navigate(['/login'], {
      queryParams: byInactivity ? { reason: 'inactivity' } : {}
    });
  }

  private clearSession(): void {
    this._accessToken = null;
    sessionStorage.removeItem(this.SESSION_KEY);
    this._isAuthenticated$.next(false);
  }
}