import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ReusableModalComponent } from '../../shared/reusable-modal/reusable-modal.component';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../shared/services/auth.service';

export interface Facultad {
  id: number;
  nombre: string;
}

@Component({
  selector: 'app-admin-facultades',
  standalone: true,
  imports: [CommonModule, FormsModule, ReusableModalComponent],
  templateUrl: './admin-facultades.component.html',
  styleUrls: []
})
export class AdminFacultadesComponent implements OnInit {
  private http = inject(HttpClient);
  private authService = inject(AuthService);

  facultades: Facultad[] = [];
  nuevaFacultadNombre = '';
  mostrarFormulario = false;
  mostrarConfirmacionEliminar = false;
  editando = false;
  facultadEditandoId: number | null = null;
  facultadParaEliminar: Facultad | null = null;

  loading = false;
  errorMsg = '';
  successMsg = '';

  ngOnInit() {
    this.cargarFacultades();
  }

  private getHeaders() {
    const token = this.authService.getToken();
    return {
      headers: new HttpHeaders({ 'Authorization': `Bearer ${token}` })
    };
  }

  cargarFacultades() {
    this.loading = true;
    this.http.get<Facultad[]>(`${environment.apiUrl}/api/v1/facultades/`, this.getHeaders()).subscribe({
      next: (res) => { this.facultades = res; this.loading = false; },
      error: (err) => {
        console.error('Error cargando facultades:', err);
        this.errorMsg = 'Error al cargar las facultades.';
        this.loading = false;
      }
    });
  }

  abrirCrear() {
    this.editando = false;
    this.facultadEditandoId = null;
    this.nuevaFacultadNombre = '';
    this.errorMsg = '';
    this.successMsg = '';
    this.mostrarFormulario = true;
  }

  abrirEditar(fac: Facultad) {
    this.editando = true;
    this.facultadEditandoId = fac.id;
    this.nuevaFacultadNombre = fac.nombre;
    this.errorMsg = '';
    this.successMsg = '';
    this.mostrarFormulario = true;
  }

  guardarFacultad() {
    const nombre = this.nuevaFacultadNombre.trim();
    if (!nombre) return;

    this.loading = true;
    this.errorMsg = '';
    this.successMsg = '';
    const body = { nombre };

    if (this.editando && this.facultadEditandoId !== null) {
      this.http.put<Facultad>(`${environment.apiUrl}/api/v1/facultades/${this.facultadEditandoId}/`, body, this.getHeaders()).subscribe({
        next: (res) => {
          this.successMsg = `Facultad "${res.nombre}" actualizada con éxito.`;
          this.cargarFacultades();
          this.mostrarFormulario = false;
          this.loading = false;
        },
        error: (err) => {
          this.errorMsg = err.error?.nombre?.[0] || 'Ocurrió un error al actualizar la facultad.';
          this.loading = false;
        }
      });
    } else {
      this.http.post<Facultad>(`${environment.apiUrl}/api/v1/facultades/`, body, this.getHeaders()).subscribe({
        next: (res) => {
          this.successMsg = `Facultad "${res.nombre}" creada con éxito.`;
          this.cargarFacultades();
          this.mostrarFormulario = false;
          this.loading = false;
        },
        error: (err) => {
          this.errorMsg = err.error?.nombre?.[0] || 'Ocurrió un error al registrar la facultad.';
          this.loading = false;
        }
      });
    }
  }

  confirmarEliminar(fac: Facultad) {
    this.facultadParaEliminar = fac;
    this.mostrarConfirmacionEliminar = true;
  }

  ejecutarEliminar() {
    if (!this.facultadParaEliminar) return;
    this.loading = true;
    this.errorMsg = '';
    this.successMsg = '';

    this.http.delete(`${environment.apiUrl}/api/v1/facultades/${this.facultadParaEliminar.id}/`, this.getHeaders()).subscribe({
      next: () => {
        this.successMsg = `Facultad "${this.facultadParaEliminar?.nombre}" eliminada con éxito.`;
        this.facultades = this.facultades.filter(f => f.id !== this.facultadParaEliminar?.id);
        this.mostrarConfirmacionEliminar = false;
        this.facultadParaEliminar = null;
        this.loading = false;
      },
      error: (err) => {
        this.errorMsg = 'No se pudo eliminar la facultad (puede tener profesores vinculados).';
        this.mostrarConfirmacionEliminar = false;
        this.facultadParaEliminar = null;
        this.loading = false;
      }
    });
  }
}
