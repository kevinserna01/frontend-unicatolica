import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ReusableModalComponent } from '../../shared/reusable-modal/reusable-modal.component';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../shared/services/auth.service';

export interface Sede {
  id: number;
  nombre: string;
}

@Component({
  selector: 'app-admin-sedes',
  standalone: true,
  imports: [CommonModule, FormsModule, ReusableModalComponent],
  templateUrl: './admin-sedes.component.html',
  styleUrls: []
})
export class AdminSedesComponent implements OnInit {
  private http = inject(HttpClient);
  private authService = inject(AuthService);

  sedes: Sede[] = [];
  nuevaSedeNombre = '';
  mostrarFormulario = false;
  mostrarConfirmacionEliminar = false;
  editando = false;
  sedeEditandoId: number | null = null;
  sedeParaEliminar: Sede | null = null;

  loading = false;
  errorMsg = '';
  successMsg = '';

  ngOnInit() {
    this.cargarSedes();
  }

  private getHeaders() {
    const token = this.authService.getToken();
    return {
      headers: new HttpHeaders({
        'Authorization': `Bearer ${token}`
      })
    };
  }

  cargarSedes() {
    this.loading = true;
    this.http.get<Sede[]>(`${environment.apiUrl}/api/v1/sedes/`, this.getHeaders()).subscribe({
      next: (res) => {
        this.sedes = res;
        this.loading = false;
      },
      error: (err) => {
        console.error('Error cargando sedes:', err);
        this.errorMsg = 'Error al cargar sedes de la base de datos.';
        this.loading = false;
      }
    });
  }

  abrirCrear() {
    this.editando = false;
    this.sedeEditandoId = null;
    this.nuevaSedeNombre = '';
    this.errorMsg = '';
    this.successMsg = '';
    this.mostrarFormulario = true;
  }

  abrirEditar(sede: Sede) {
    this.editando = true;
    this.sedeEditandoId = sede.id;
    this.nuevaSedeNombre = sede.nombre;
    this.errorMsg = '';
    this.successMsg = '';
    this.mostrarFormulario = true;
  }

  guardarSede() {
    const nombre = this.nuevaSedeNombre.trim().toUpperCase();
    if (!nombre) return;

    this.loading = true;
    this.errorMsg = '';
    this.successMsg = '';

    const body = { nombre };

    if (this.editando && this.sedeEditandoId !== null) {
      this.http.put<Sede>(`${environment.apiUrl}/api/v1/sedes/${this.sedeEditandoId}/`, body, this.getHeaders()).subscribe({
        next: (res) => {
          this.successMsg = `Sede "${res.nombre}" actualizada con éxito.`;
          this.cargarSedes();
          this.mostrarFormulario = false;
          this.loading = false;
        },
        error: (err) => {
          console.error('Error al actualizar sede:', err);
          this.errorMsg = err.error?.nombre?.[0] || 'Ocurrió un error al actualizar la sede.';
          this.loading = false;
        }
      });
    } else {
      this.http.post<Sede>(`${environment.apiUrl}/api/v1/sedes/`, body, this.getHeaders()).subscribe({
        next: (res) => {
          this.successMsg = `Sede "${res.nombre}" creada con éxito.`;
          this.cargarSedes();
          this.mostrarFormulario = false;
          this.loading = false;
        },
        error: (err) => {
          console.error('Error al crear sede:', err);
          this.errorMsg = err.error?.nombre?.[0] || 'Ocurrió un error al registrar la sede.';
          this.loading = false;
        }
      });
    }
  }

  confirmarEliminar(sede: Sede) {
    this.sedeParaEliminar = sede;
    this.mostrarConfirmacionEliminar = true;
  }

  ejecutarEliminar() {
    if (!this.sedeParaEliminar) return;

    this.loading = true;
    this.errorMsg = '';
    this.successMsg = '';

    this.http.delete(`${environment.apiUrl}/api/v1/sedes/${this.sedeParaEliminar.id}/`, this.getHeaders()).subscribe({
      next: () => {
        this.successMsg = `Sede "${this.sedeParaEliminar?.nombre}" eliminada con éxito.`;
        this.sedes = this.sedes.filter(s => s.id !== this.sedeParaEliminar?.id);
        this.mostrarConfirmacionEliminar = false;
        this.sedeParaEliminar = null;
        this.loading = false;
      },
      error: (err) => {
        console.error('Error al eliminar sede:', err);
        this.errorMsg = 'No se pudo eliminar la sede de la base de datos (puede tener registros vinculados).';
        this.mostrarConfirmacionEliminar = false;
        this.sedeParaEliminar = null;
        this.loading = false;
      }
    });
  }
}
