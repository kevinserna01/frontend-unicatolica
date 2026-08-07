import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/**
 * Protege las rutas /dashboard/admin/*: el backend ya rechaza estas acciones
 * para no-admins (403), pero sin guard un portero podía navegar ahí escribiendo
 * la URL y solo se enteraba del rechazo al intentar hacer algo.
 */
export const adminGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const rol = authService.getRol();

  if (rol === 'admin') return true;
  if (rol) return router.parseUrl('/dashboard/portero/registro');
  return router.parseUrl('/login');
};
