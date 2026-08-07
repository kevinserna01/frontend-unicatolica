import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ReusableModalComponent } from '../../shared/reusable-modal/reusable-modal.component';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../shared/services/auth.service';
import {
  descargarCredencialesCsv as descargarCsvUtil,
  descargarCredencialesExcel as descargarExcelUtil
} from '../../shared/utils/credenciales-export';

export interface Usuario {
  id: number;
  cedula: string;
  nombre_completo: string;
  rol: string;
  id_institucional?: string | null;
  programa?: number | null;
  programa_nombre?: string | null;
  facultad?: number | null;
  facultad_nombre?: string | null;
  sede?: number | null;
  sede_nombre?: string | null;
}

@Component({
  selector: 'app-admin-usuarios',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, ReusableModalComponent],
  templateUrl: './admin-usuarios.component.html',
  styleUrls: []
})
export class AdminUsuariosComponent implements OnInit {
  private fb = inject(FormBuilder);
  private http = inject(HttpClient);
  private authService = inject(AuthService);

  usuarios: Usuario[] = [];
  sedes: { id: number; nombre: string }[] = [];
  programas: { id: number; nombre: string }[] = [];
  facultades: { id: number; nombre: string }[] = [];

  mostrarFormulario = false;
  mostrarConfirmacionEliminar = false;
  editando = false;
  usuarioEditandoId: number | null = null;
  usuarioParaEliminar: Usuario | null = null;

  loading = false;
  errorMsg = '';
  successMsg = '';

  // Password generada al crear un usuario sin especificar una (el backend ya
  // no asigna un valor fijo conocido, ahora genera una aleatoria por usuario
  // y solo la expone una vez en la respuesta de creación).
  passwordTemporalCreado: { cedula: string; password: string } | null = null;
  copiadoPasswordTemporal = false;

  // Tab activa: 'porteros' | 'profesores' | 'estudiantes' | 'visitantes' | 'administrativos'
  tabActiva: 'porteros' | 'profesores' | 'estudiantes' | 'visitantes' | 'administrativos' = 'porteros';

  // Carga Masiva (CSV)
  mostrarModalCargarMasivo = false;
  archivoSeleccionado: File | null = null;
  resultadoCarga: any = null;
  errorMasivo = '';

  get usuariosFiltrados(): Usuario[] {
    if (this.tabActiva === 'porteros') {
      return this.usuarios.filter(u => u.rol === 'portero');
    } else if (this.tabActiva === 'profesores') {
      return this.usuarios.filter(u => u.rol === 'profesor');
    } else if (this.tabActiva === 'estudiantes') {
      return this.usuarios.filter(u => u.rol === 'estudiante');
    } else if (this.tabActiva === 'administrativos') {
      return this.usuarios.filter(u => u.rol === 'trabajador_tc' || u.rol === 'trabajador_mt' || u.rol === 'externo');
    } else {
      return this.usuarios.filter(u => u.rol === 'visitante');
    }
  }

  get countPorteros(): number { return this.usuarios.filter(u => u.rol === 'portero').length; }
  get countProfesores(): number { return this.usuarios.filter(u => u.rol === 'profesor').length; }
  get countEstudiantes(): number { return this.usuarios.filter(u => u.rol === 'estudiante').length; }
  get countVisitantes(): number { return this.usuarios.filter(u => u.rol === 'visitante').length; }
  get countAdministrativos(): number { return this.usuarios.filter(u => u.rol === 'trabajador_tc' || u.rol === 'trabajador_mt' || u.rol === 'externo').length; }

  getRolLabel(rol: string): string {
    switch (rol) {
      case 'admin': return 'Administrador';
      case 'portero': return 'Portero';
      case 'estudiante': return 'Estudiante';
      case 'profesor': return 'Profesor';
      case 'visitante': return 'Visitante';
      case 'trabajador_tc': return 'Trabajador Tiempo Completo';
      case 'trabajador_mt': return 'Trabajador Medio Tiempo';
      case 'externo': return 'Externo';
      default: return rol;
    }
  }

  getRolBadgeClass(rol: string): string {
    const base = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xxs font-black uppercase tracking-wide';
    switch (rol) {
      case 'trabajador_tc':
        return `${base} bg-primary/10 text-primary`;
      case 'trabajador_mt':
        return `${base} bg-secondary/10 text-secondary`;
      case 'externo':
        return `${base} bg-accent/15 text-amber-800`;
      case 'visitante':
        return `${base} bg-gray-100 text-gray-600`;
      default:
        return `${base} bg-gray-100 text-gray-600`;
    }
  }

  usuarioForm: FormGroup;

  constructor() {
    this.usuarioForm = this.fb.group({
      cedula: ['', [Validators.required]],
      nombre_completo: ['', [Validators.required]],
      rol: ['visitante', [Validators.required]],
      id_institucional: [''],
      programa: [''],
      facultad: [''],
      sede: [''],
      password: ['']  // Opcional, solo se envía al editar y si tiene valor
    });
  }

  ngOnInit() {
    this.cargarSedes();
    this.cargarProgramas();
    this.cargarFacultades();
    this.cargarUsuarios();

    // Cambiar validaciones dinámicamente según el rol seleccionado
    this.usuarioForm.get('rol')?.valueChanges.subscribe(rol => {
      const idInst = this.usuarioForm.get('id_institucional');
      const prog = this.usuarioForm.get('programa');
      const fac = this.usuarioForm.get('facultad');
      const sede = this.usuarioForm.get('sede');

      if (rol === 'estudiante') {
        idInst?.setValidators([Validators.required]);
        prog?.setValidators([Validators.required]);
        fac?.clearValidators();
        sede?.clearValidators();
      } else if (rol === 'profesor') {
        idInst?.setValidators([Validators.required]);
        fac?.setValidators([Validators.required]);
        prog?.clearValidators();
        sede?.clearValidators();
      } else if (rol === 'portero') {
        idInst?.clearValidators();
        prog?.clearValidators();
        fac?.clearValidators();
        sede?.setValidators([Validators.required]);
      } else {
        idInst?.clearValidators();
        prog?.clearValidators();
        fac?.clearValidators();
        sede?.clearValidators();
      }
      idInst?.updateValueAndValidity();
      prog?.updateValueAndValidity();
      fac?.updateValueAndValidity();
      sede?.updateValueAndValidity();
    });
  }

  abrirCargarMasivo() {
    this.mostrarModalCargarMasivo = true;
    this.archivoSeleccionado = null;
    this.resultadoCarga = null;
    this.errorMasivo = '';
    this.mostrarCredenciales = false;
  }

  cerrarCargarMasivo() {
    this.mostrarModalCargarMasivo = false;
    this.archivoSeleccionado = null;
    this.resultadoCarga = null;
    this.errorMasivo = '';
    this.mostrarCredenciales = false;
  }

  cerrarPasswordTemporal() {
    this.passwordTemporalCreado = null;
    this.copiadoPasswordTemporal = false;
  }

  copiarPasswordTemporal() {
    if (!this.passwordTemporalCreado) return;
    navigator.clipboard.writeText(this.passwordTemporalCreado.password).then(() => {
      this.copiadoPasswordTemporal = true;
      setTimeout(() => this.copiadoPasswordTemporal = false, 2000);
    });
  }

  descargarCredencialesCsv() {
    descargarCsvUtil(this.resultadoCarga?.credenciales_generadas);
  }

  descargarCredencialesExcel() {
    descargarExcelUtil(this.resultadoCarga?.credenciales_generadas);
  }

  mostrarCredenciales = false;

  onFileSelected(event: any) {
    const file = event.target.files?.[0];
    if (file) {
      this.archivoSeleccionado = file;
      this.resultadoCarga = null;
      this.errorMasivo = '';
    }
  }

  procesarCargarMasivo() {
    if (!this.archivoSeleccionado) return;
    this.loading = true;
    this.errorMasivo = '';

    const formData = new FormData();
    formData.append('file', this.archivoSeleccionado);

    const token = this.authService.getToken();
    const headers = new HttpHeaders({ 'Authorization': `Bearer ${token}` });

    this.http.post<any>(`${environment.apiUrl}/api/v1/usuarios/cargar-masivo/`, formData, { headers }).subscribe({
      next: (res) => {
        this.loading = false;
        this.resultadoCarga = res;
        this.cargarUsuarios();
      },
      error: (err) => {
        this.loading = false;
        console.error('Error al cargar masivo:', err);
        this.errorMasivo = err.error?.error || 'Error al procesar el archivo CSV.';
      }
    });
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
    this.http.get<any[]>(`${environment.apiUrl}/api/v1/sedes/`, this.getHeaders()).subscribe({
      next: (res) => this.sedes = res,
      error: (err) => console.error('Error cargando sedes:', err)
    });
  }

  cargarFacultades() {
    this.http.get<any[]>(`${environment.apiUrl}/api/v1/facultades/`, this.getHeaders()).subscribe({
      next: (res) => this.facultades = res,
      error: (err) => console.error('Error cargando facultades:', err)
    });
  }

  cargarProgramas() {
    this.http.get<any[]>(`${environment.apiUrl}/api/v1/programas/`, this.getHeaders()).subscribe({
      next: (res) => this.programas = res,
      error: (err) => console.error('Error cargando programas:', err)
    });
  }

  cargarUsuarios() {
    this.loading = true;
    this.http.get<Usuario[]>(`${environment.apiUrl}/api/v1/usuarios/`, this.getHeaders()).subscribe({
      next: (res) => {
        this.usuarios = res;
        this.loading = false;
      },
      error: (err) => {
        console.error('Error cargando usuarios:', err);
        this.errorMsg = 'Error al cargar usuarios de la base de datos.';
        this.loading = false;
      }
    });
  }

  abrirCrear() {
    this.editando = false;
    this.usuarioEditandoId = null;
    this.usuarioForm.reset({ rol: 'visitante', password: '' });
    this.errorMsg = '';
    this.successMsg = '';
    this.passwordTemporalCreado = null;
    this.mostrarFormulario = true;
  }

  abrirEditar(user: Usuario) {
    this.editando = true;
    this.usuarioEditandoId = user.id;
    this.errorMsg = '';
    this.successMsg = '';
    this.passwordTemporalCreado = null;

    this.usuarioForm.patchValue({
      cedula: user.cedula,
      nombre_completo: user.nombre_completo,
      rol: user.rol,
      id_institucional: user.id_institucional || '',
      programa: user.programa || '',
      facultad: user.facultad || '',
      sede: user.sede || '',
      password: ''
    });
    this.mostrarFormulario = true;
  }

  guardarUsuario() {
    if (this.usuarioForm.invalid) return;

    this.loading = true;
    this.errorMsg = '';
    this.successMsg = '';

    const formVal = this.usuarioForm.value;
    const body: any = {
      cedula: formVal.cedula,
      nombre_completo: formVal.nombre_completo,
      rol: formVal.rol,
      id_institucional: formVal.id_institucional || null,
      programa: formVal.programa ? Number(formVal.programa) : null,
      facultad: formVal.facultad ? Number(formVal.facultad) : null,
      sede: formVal.sede ? Number(formVal.sede) : null
    };

    // Solo incluir la contraseña en el PUT si el admin escribió algo
    if (this.editando && formVal.password && formVal.password.trim() !== '') {
      body['password'] = formVal.password.trim();
    }

    if (this.editando && this.usuarioEditandoId !== null) {
      this.http.put<Usuario>(`${environment.apiUrl}/api/v1/usuarios/${this.usuarioEditandoId}/`, body, this.getHeaders()).subscribe({
        next: (res) => {
          this.successMsg = `Usuario "${res.nombre_completo}" actualizado con éxito.`;
          this.cargarUsuarios();
          this.mostrarFormulario = false;
          this.loading = false;
        },
        error: (err) => {
          console.error('Error al actualizar usuario:', err);
          this.errorMsg = err.error?.detail || err.error?.cedula?.[0] || 'Ocurrió un error al actualizar el usuario.';
          this.loading = false;
        }
      });
    } else {
      this.http.post<Usuario & { password_temporal?: string }>(`${environment.apiUrl}/api/v1/usuarios/`, body, this.getHeaders()).subscribe({
        next: (res) => {
          this.successMsg = `Usuario "${res.nombre_completo}" creado con éxito.`;
          this.copiadoPasswordTemporal = false;
          this.passwordTemporalCreado = res.password_temporal
            ? { cedula: res.cedula, password: res.password_temporal }
            : null;
          this.cargarUsuarios();
          this.mostrarFormulario = false;
          this.loading = false;
        },
        error: (err) => {
          console.error('Error al crear usuario:', err);
          this.errorMsg = err.error?.detail || err.error?.cedula?.[0] || 'Ocurrió un error al registrar el usuario.';
          this.loading = false;
        }
      });
    }
  }

  confirmarEliminar(user: Usuario) {
    this.usuarioParaEliminar = user;
    this.mostrarConfirmacionEliminar = true;
  }

  ejecutarEliminar() {
    if (!this.usuarioParaEliminar) return;

    this.loading = true;
    this.errorMsg = '';
    this.successMsg = '';

    this.http.delete(`${environment.apiUrl}/api/v1/usuarios/${this.usuarioParaEliminar.id}/`, this.getHeaders()).subscribe({
      next: () => {
        this.successMsg = `Usuario "${this.usuarioParaEliminar?.nombre_completo}" eliminado con éxito.`;
        this.usuarios = this.usuarios.filter(u => u.id !== this.usuarioParaEliminar?.id);
        this.mostrarConfirmacionEliminar = false;
        this.usuarioParaEliminar = null;
        this.loading = false;
      },
      error: (err) => {
        console.error('Error al eliminar usuario:', err);
        this.errorMsg = 'No se pudo eliminar el usuario de la base de datos.';
        this.mostrarConfirmacionEliminar = false;
        this.usuarioParaEliminar = null;
        this.loading = false;
      }
    });
  }
}
