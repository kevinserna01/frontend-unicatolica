import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ReusableModalComponent } from '../../shared/reusable-modal/reusable-modal.component';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../shared/services/auth.service';

export interface Programa {
  id: number;
  nombre: string;
}

@Component({
  selector: 'app-admin-programas',
  standalone: true,
  imports: [CommonModule, FormsModule, ReusableModalComponent],
  templateUrl: './admin-programas.component.html',
  styleUrls: []
})
export class AdminProgramasComponent implements OnInit {
  private http = inject(HttpClient);
  private authService = inject(AuthService);

  programas: Programa[] = [];
  nuevoProgramaNombre = '';
  mostrarFormulario = false;
  mostrarConfirmacionEliminar = false;
  editando = false;
  programaEditandoId: number | null = null;
  programaParaEliminar: Programa | null = null;

  loading = false;
  errorMsg = '';
  successMsg = '';

  ngOnInit() {
    this.cargarProgramas();
  }

  private getHeaders() {
    const token = this.authService.getToken();
    return {
      headers: new HttpHeaders({
        'Authorization': `Bearer ${token}`
      })
    };
  }

  cargarProgramas() {
    this.loading = true;
    this.http.get<Programa[]>(`${environment.apiUrl}/api/v1/programas/`, this.getHeaders()).subscribe({
      next: (res) => {
        this.programas = res;
        this.loading = false;
      },
      error: (err) => {
        console.error('Error cargando programas:', err);
        this.errorMsg = 'Error al cargar los programas académicos.';
        this.loading = false;
      }
    });
  }

  abrirCrear() {
    this.editando = false;
    this.programaEditandoId = null;
    this.nuevoProgramaNombre = '';
    this.errorMsg = '';
    this.successMsg = '';
    this.mostrarFormulario = true;
  }

  abrirEditar(prog: Programa) {
    this.editando = true;
    this.programaEditandoId = prog.id;
    this.nuevoProgramaNombre = prog.nombre;
    this.errorMsg = '';
    this.successMsg = '';
    this.mostrarFormulario = true;
  }

  guardarPrograma() {
    const nombre = this.nuevoProgramaNombre.trim();
    if (!nombre) return;

    this.loading = true;
    this.errorMsg = '';
    this.successMsg = '';

    const body = { nombre };

    if (this.editando && this.programaEditandoId !== null) {
      this.http.put<Programa>(`${environment.apiUrl}/api/v1/programas/${this.programaEditandoId}/`, body, this.getHeaders()).subscribe({
        next: (res) => {
          this.successMsg = `Programa "${res.nombre}" actualizado con éxito.`;
          this.cargarProgramas();
          this.mostrarFormulario = false;
          this.loading = false;
        },
        error: (err) => {
          console.error('Error al actualizar programa:', err);
          this.errorMsg = err.error?.nombre?.[0] || 'Ocurrió un error al actualizar el programa.';
          this.loading = false;
        }
      });
    } else {
      this.http.post<Programa>(`${environment.apiUrl}/api/v1/programas/`, body, this.getHeaders()).subscribe({
        next: (res) => {
          this.successMsg = `Programa "${res.nombre}" creado con éxito.`;
          this.cargarProgramas();
          this.mostrarFormulario = false;
          this.loading = false;
        },
        error: (err) => {
          console.error('Error al crear programa:', err);
          this.errorMsg = err.error?.nombre?.[0] || 'Ocurrió un error al registrar el programa.';
          this.loading = false;
        }
      });
    }
  }

  confirmarEliminar(prog: Programa) {
    this.programaParaEliminar = prog;
    this.mostrarConfirmacionEliminar = true;
  }

  ejecutarEliminar() {
    if (!this.programaParaEliminar) return;

    this.loading = true;
    this.errorMsg = '';
    this.successMsg = '';

    this.http.delete(`${environment.apiUrl}/api/v1/programas/${this.programaParaEliminar.id}/`, this.getHeaders()).subscribe({
      next: () => {
        this.successMsg = `Programa "${this.programaParaEliminar?.nombre}" eliminado con éxito.`;
        this.programas = this.programas.filter(p => p.id !== this.programaParaEliminar?.id);
        this.mostrarConfirmacionEliminar = false;
        this.programaParaEliminar = null;
        this.loading = false;
      },
      error: (err) => {
        console.error('Error al eliminar programa:', err);
        this.errorMsg = 'No se pudo eliminar el programa de la base de datos (puede tener estudiantes/profesores vinculados).';
        this.mostrarConfirmacionEliminar = false;
        this.programaParaEliminar = null;
        this.loading = false;
      }
    });
  }
}
