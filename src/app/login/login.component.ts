import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { ReusableModalComponent } from '../shared/reusable-modal/reusable-modal.component';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, ReusableModalComponent],
  templateUrl: './login.component.html',
  styleUrls: []
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private http = inject(HttpClient);

  loginForm: FormGroup = this.fb.group({
    username: ['', [Validators.required]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  loading = false;
  errorMessage = '';

  // Estados del modal de bienvenida antes de ingresar
  mostrarBienvenidaModal = false;
  cargandoPanel = false;
  nombreUsuario = '';
  rolUsuario = '';
  sedeUsuario = '';
  destinoRedireccion = '';

  onSubmit() {
    if (this.loginForm.invalid) return;

    this.loading = true;
    this.errorMessage = '';
    const { username, password } = this.loginForm.value;

    this.http.post<any>(`${environment.apiUrl}/api/v1/auth/login/`, { username, password })
      .subscribe({
        next: (response) => {
          const sessionData = {
            token: response.access,
            nombre: response.nombre_completo || 'Usuario',
            rol: response.rol,
            sede: response.sede_nombre || '',
            sede_id: response.sede_id || null
          };

          // Guardamos sesión localmente
          localStorage.setItem('currentUser', JSON.stringify(sessionData));

          // Cargamos los datos para mostrar el modal de bienvenida
          this.nombreUsuario = response.nombre_completo || 'Usuario';
          this.rolUsuario = response.rol;
          this.sedeUsuario = response.sede_nombre || '';
          this.destinoRedireccion = response.rol === 'admin' ? '/dashboard/admin/metricas' : '/dashboard/portero/registro';

          // Mostramos el modal de bienvenida antes de ingresar
          this.mostrarBienvenidaModal = true;
          this.loading = false;
        },
        error: (err) => {
          console.error('Error de login:', err);
          if (err.status === 401 || err.status === 400) {
            this.errorMessage = 'Usuario o contraseña incorrectos.';
          } else {
            this.errorMessage = 'No se pudo conectar con el servidor backend.';
          }
          this.loading = false;
        }
      });
  }

  comenzarNavegacion() {
    this.mostrarBienvenidaModal = false;
    this.cargandoPanel = true;

    // Transición de 1.2 segundos para cargar el panel de forma fluida
    setTimeout(() => {
      this.router.navigate([this.destinoRedireccion]);
    }, 1200);
  }
}
