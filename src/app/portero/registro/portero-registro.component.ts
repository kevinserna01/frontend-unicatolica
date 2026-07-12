import { Component, ElementRef, HostListener, OnInit, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ReusableModalComponent } from '../../shared/reusable-modal/reusable-modal.component';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-portero-registro',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, ReusableModalComponent],
  templateUrl: './portero-registro.component.html',
  styleUrls: []
})
export class PorteroRegistroComponent implements OnInit {
  private fb = inject(FormBuilder);
  private http = inject(HttpClient);

  @ViewChild('scannerInput', { static: true }) scannerInput!: ElementRef<HTMLInputElement>;

  // Entrada de escaneo
  cedulaIngresada = '';

  // Banners de notificación temporal
  notificacion: { mensaje: string; tipo: 'success' | 'error' } | null = null;
  private timeoutId: any = null;

  // Modales y cargas
  mostrarModalRegistro = false;
  loading = false;

  // Métricas de la sede
  entradasHoy = 0;
  salidasHoy = 0;
  totalEnCampus = 0;

  // Dirección de escaneo actual
  tipoSeleccionado: 'ENTRADA' | 'SALIDA' = 'ENTRADA';

  // Sede del portero
  sedeId: number | null = null;
  sedeNombre = '';

  // Catálogos para el modal
  programas: { id: number; nombre: string }[] = [];
  facultades: { id: number; nombre: string }[] = [];
  
  // Historial de accesos registrados (Bitácora)
  accesosRecientes: any[] = [];

  get accesosFiltrados(): any[] {
    return this.accesosRecientes.filter(a => a.tipo === this.tipoSeleccionado);
  }
  
  registroForm: FormGroup;

  constructor() {
    this.registroForm = this.fb.group({
      cedula: ['', [Validators.required]],
      nombre_completo: ['', [Validators.required]],
      rol: ['visitante', [Validators.required]],
      id_institucional: [''],
      programa: [''],
      facultad: ['']
    });
  }

  ngOnInit() {
    this.cargarDatosSesion();
    this.cargarMetricas();
    this.cargarProgramas();
    this.cargarFacultades();
    this.cargarAccesosRecientes();
    this.focusInput();

    // Validaciones condicionales del formulario de registro rápido
    this.registroForm.get('rol')?.valueChanges.subscribe(rol => {
      const idInst = this.registroForm.get('id_institucional');
      const prog = this.registroForm.get('programa');
      const fac = this.registroForm.get('facultad');

      if (rol === 'estudiante') {
        idInst?.setValidators([Validators.required]);
        prog?.setValidators([Validators.required]);
        fac?.clearValidators();
      } else if (rol === 'profesor') {
        idInst?.setValidators([Validators.required]);
        fac?.setValidators([Validators.required]);
        prog?.clearValidators();
      } else {
        idInst?.clearValidators();
        prog?.clearValidators();
        fac?.clearValidators();
      }
      idInst?.updateValueAndValidity();
      prog?.updateValueAndValidity();
      fac?.updateValueAndValidity();
    });
  }

  @HostListener('document:click', ['$event'])
  keepFocus(event: MouseEvent) {
    if (!this.mostrarModalRegistro) {
      this.focusInput();
    }
  }

  focusInput() {
    setTimeout(() => {
      if (this.scannerInput && this.scannerInput.nativeElement) {
        this.scannerInput.nativeElement.focus();
      }
    }, 50);
  }

  private getHeaders() {
    const user = localStorage.getItem('currentUser');
    const token = user ? JSON.parse(user).token : '';
    return {
      headers: new HttpHeaders({
        'Authorization': `Bearer ${token}`
      })
    };
  }

  cargarDatosSesion() {
    const user = localStorage.getItem('currentUser');
    if (user) {
      const data = JSON.parse(user);
      this.sedeId = data.sede_id;
      this.sedeNombre = data.sede || data.sede_nombre || '';
    }
  }

  cargarMetricas() {
    this.http.get<any[]>(`${environment.apiUrl}/api/v1/dashboard/metricas/?periodo=dia`, this.getHeaders()).subscribe({
      next: (res) => {
        const bogotaDate = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Bogota' });
        const todayEntries = res.filter((item: any) => item.periodo_truncado.startsWith(bogotaDate));
        
        let entradas = 0;
        let salidas = 0;
        todayEntries.forEach((item: any) => {
          if (item.tipo === 'ENTRADA') entradas += item.cantidad;
          if (item.tipo === 'SALIDA') salidas += item.cantidad;
        });

        this.entradasHoy = entradas;
        this.salidasHoy = salidas;
        this.totalEnCampus = Math.max(0, entradas - salidas);
      },
      error: (err) => console.error('Error al cargar métricas:', err)
    });
  }

  cargarProgramas() {
    this.http.get<any[]>(`${environment.apiUrl}/api/v1/programas/`, this.getHeaders()).subscribe({
      next: (res) => this.programas = res,
      error: (err) => console.error('Error al cargar programas:', err)
    });
  }

  cargarFacultades() {
    this.http.get<any[]>(`${environment.apiUrl}/api/v1/facultades/`, this.getHeaders()).subscribe({
      next: (res) => this.facultades = res,
      error: (err) => console.error('Error al cargar facultades:', err)
    });
  }

  cargarAccesosRecientes() {
    this.http.get<any[]>(`${environment.apiUrl}/api/v1/accesos-log/`, this.getHeaders()).subscribe({
      next: (res) => this.accesosRecientes = res,
      error: (err) => console.error('Error al cargar accesos:', err)
    });
  }

  mostrarToast(mensaje: string, tipo: 'success' | 'error') {
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
    }
    this.notificacion = { mensaje, tipo };
    this.timeoutId = setTimeout(() => {
      this.notificacion = null;
    }, 4000);
  }

  private obtenerMensajeError(err: any): string {
    if (!err) return 'Error al procesar la solicitud.';
    if (typeof err.error === 'string') return err.error;
    if (err.error && typeof err.error === 'object') {
      if (err.error.error) return err.error.error;
      if (err.error.detail) return err.error.detail;
      const keys = Object.keys(err.error);
      if (keys.length > 0) {
        const firstVal = err.error[keys[0]];
        return Array.isArray(firstVal) ? firstVal[0] : firstVal;
      }
    }
    return err.message || 'Error desconocido.';
  }

  onScan(event: Event) {
    event.preventDefault();
    if (this.loading) return;

    const cedula = this.cedulaIngresada.trim();
    if (!cedula) return;

    this.cedulaIngresada = ''; // Limpiar inmediatamente para evitar escaneos duplicados por rebote del lector
    this.loading = true;
    const body = {
      cedula: cedula,
      tipo: this.tipoSeleccionado
    };

    this.http.post<any>(`${environment.apiUrl}/api/v1/accesos/registrar/`, body, this.getHeaders()).subscribe({
      next: (res) => {
        this.loading = false;
        this.mostrarToast(`Acceso registrado: ${res.tipo} - ${res.usuario.nombre_completo}`, 'success');
        this.cargarMetricas();
        this.cargarAccesosRecientes();
        this.focusInput();
      },
      error: (err) => {
        this.loading = false;
        if (err.status === 404) {
          // Escenario B: Cédula no registrada en el sistema -> Abrir modal rápido
          this.mostrarModalRegistro = true;
          this.registroForm.reset({
            cedula: cedula,
            nombre_completo: '',
            rol: 'visitante',
            id_institucional: '',
            programa: '',
            facultad: ''
          });
        } else {
          const msg = this.obtenerMensajeError(err);
          this.mostrarToast(msg, 'error');
          this.focusInput();
        }
      }
    });
  }

  onRegistrarNuevo() {
    if (this.registroForm.invalid) return;

    this.loading = true;
    const formVal = this.registroForm.value;

    const payload = {
      usuario: {
        cedula: formVal.cedula,
        nombre_completo: formVal.nombre_completo,
        rol: formVal.rol,
        id_institucional: formVal.id_institucional || null,
        programa: formVal.programa ? Number(formVal.programa) : null,
        facultad: formVal.facultad ? Number(formVal.facultad) : null,
        sede: this.sedeId
      },
      tipo: this.tipoSeleccionado
    };

    this.http.post<any>(`${environment.apiUrl}/api/v1/accesos/registrar-nuevo/`, payload, this.getHeaders()).subscribe({
      next: (res) => {
        this.loading = false;
        this.mostrarModalRegistro = false;
        this.mostrarToast(`Registrado y acceso concedido: ${res.tipo} - ${res.usuario.nombre_completo}`, 'success');
        
        // Recargar contadores e historial
        this.cargarMetricas();
        this.cargarAccesosRecientes();
        this.cedulaIngresada = '';
        this.registroForm.reset();
        this.focusInput();
      },
      error: (err) => {
        console.error('Error al registrar nuevo usuario en caliente:', err);
        this.loading = false;
        const msg = this.obtenerMensajeError(err);
        this.mostrarToast(msg, 'error');
      }
    });
  }
}
