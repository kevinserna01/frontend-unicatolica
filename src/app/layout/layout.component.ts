import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './layout.component.html',
  styleUrls: []
})
export class LayoutComponent implements OnInit {
  private router = inject(Router);
  
  nombreUsuario = 'Usuario';
  sedeNombre = '';
  esAdmin = false;
  menuAbierto = false;

  ngOnInit() {
    const user = localStorage.getItem('currentUser');
    if (user) {
      const data = JSON.parse(user);
      this.nombreUsuario = data.nombre_completo || data.nombre || 'Administrador';
      this.sedeNombre = data.sede_nombre || data.sede || '';
      this.esAdmin = data.rol === 'admin';
      
      // Inicializar abierto en desktop (>= 1024px) y cerrado en móvil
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
    localStorage.removeItem('currentUser');
    this.router.navigate(['/login']);
  }
}
