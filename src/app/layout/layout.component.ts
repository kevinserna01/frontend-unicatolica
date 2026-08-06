import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../shared/services/auth.service';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './layout.component.html',
  styleUrls: []
})
export class LayoutComponent implements OnInit {
  private router = inject(Router);
  readonly authService = inject(AuthService);  // public para acceso en template

  nombreUsuario = 'Usuario';
  sedeNombre = '';
  esAdmin = false;
  menuAbierto = false;

  // Observables del timer de inactividad (consumidos con async pipe en template)
  readonly showWarning$ = this.authService.showWarning$;
  readonly countdown$ = this.authService.warningCountdown$;

  ngOnInit() {
    const sessionInfo = this.authService.getSessionInfo();
    if (sessionInfo) {
      this.nombreUsuario = sessionInfo.nombre || 'Administrador';
      this.sedeNombre = sessionInfo.sede || '';
      this.esAdmin = sessionInfo.rol === 'admin';

      if (typeof window !== 'undefined') {
        this.menuAbierto = window.innerWidth >= 1024;
      }
    } else {
      this.router.navigate(['/login']);
    }
  }

  toggleMenu() {
    this.menuAbierto = !this.menuAbierto;
  }

  logout() {
    this.authService.logout();
  }
}
