import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../shared/services/auth.service';

export interface MetricaAgrupada {
  periodo_truncado: string;
  entradas: number;
  salidas: number;
}

export interface RegistroReciente {
  id: number;
  entrada: string;
  salida: string | null;
  sede_nombre: string;
  usuario: {
    cedula: string;
    id_institucional?: string;
    nombre_completo: string;
    rol: string;
  };
}

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-dashboard.component.html',
  styleUrls: []
})
export class AdminDashboardComponent implements OnInit {
  private http = inject(HttpClient);
  private authService = inject(AuthService);

  // Catálogos
  sedes: any[] = [];

  // Filtros activos
  periodoSeleccionado: 'dia' | 'semana' | 'mes' | 'anio' = 'dia';
  sedeSeleccionada = '';
  rolSeleccionado = '';
  soloActivos = false;

  // Métricas rápidas calculadas
  entradasHoy = 0;
  salidasHoy = 0;
  totalEnCampus = 0;

  // Datos del backend
  metricasAgrupadas: MetricaAgrupada[] = [];
  logsRecientes: RegistroReciente[] = [];

  // Paginación de la tabla de accesos
  paginaActual = 1;
  limitePorPagina = 5;

  get logsPaginados(): RegistroReciente[] {
    const inicio = (this.paginaActual - 1) * this.limitePorPagina;
    const fin = inicio + this.limitePorPagina;
    return this.logsRecientes.slice(inicio, fin);
  }

  get totalPaginas(): number {
    return Math.ceil(this.logsRecientes.length / this.limitePorPagina) || 1;
  }

  get mostrarDesde(): number {
    if (this.logsRecientes.length === 0) return 0;
    return (this.paginaActual - 1) * this.limitePorPagina + 1;
  }

  get mostrarHasta(): number {
    return Math.min(this.paginaActual * this.limitePorPagina, this.logsRecientes.length);
  }

  cambiarPagina(nuevaPagina: number) {
    if (nuevaPagina >= 1 && nuevaPagina <= this.totalPaginas) {
      this.paginaActual = nuevaPagina;
    }
  }

  private getHeaders() {
    const token = this.authService.getToken();
    return {
      headers: new HttpHeaders({
        'Authorization': `Bearer ${token}`
      })
    };
  }

  ngOnInit() {
    this.cargarSedes();
    this.cargarDatos();
  }

  cargarSedes() {
    this.http.get<any[]>(`${environment.apiUrl}/api/v1/sedes/`, this.getHeaders()).subscribe({
      next: (res) => this.sedes = res,
      error: (err) => console.error('Error al cargar sedes:', err)
    });
  }

  cargarDatos() {
    // 1. Cargar métricas agrupadas
    let metricsUrl = `${environment.apiUrl}/api/v1/dashboard/metricas/?periodo=${this.periodoSeleccionado}`;
    if (this.sedeSeleccionada) {
      metricsUrl += `&sede_id=${this.sedeSeleccionada}`;
    }
    if (this.rolSeleccionado) {
      metricsUrl += `&rol=${this.rolSeleccionado}`;
    }

    this.http.get<MetricaAgrupada[]>(metricsUrl, this.getHeaders()).subscribe({
      next: (res) => {
        this.metricasAgrupadas = res;
        this.calcularResumenMetricas();
      },
      error: (err) => console.error('Error al cargar métricas:', err)
    });

    // 2. Cargar logs de accesos recientes
    let logsUrl = `${environment.apiUrl}/api/v1/accesos-log/`;
    const params: string[] = [];
    if (this.sedeSeleccionada) {
      params.push(`sede_id=${this.sedeSeleccionada}`);
    }
    if (this.rolSeleccionado) {
      params.push(`rol=${this.rolSeleccionado}`);
    }
    if (this.soloActivos) {
      params.push(`activo=true`);
    }
    if (params.length > 0) {
      logsUrl += `?${params.join('&')}`;
    }

    this.http.get<RegistroReciente[]>(logsUrl, this.getHeaders()).subscribe({
      next: (res) => this.logsRecientes = res,
      error: (err) => console.error('Error al cargar accesos recientes:', err)
    });
  }

  calcularResumenMetricas() {
    let totalEntradas = 0;
    let totalSalidas = 0;

    this.metricasAgrupadas.forEach(item => {
      totalEntradas += item.entradas || 0;
      totalSalidas += item.salidas || 0;
    });

    this.entradasHoy = totalEntradas;
    this.salidasHoy = totalSalidas;
    this.totalEnCampus = Math.max(0, totalEntradas - totalSalidas);
  }

  onPeriodoChange() {
    this.paginaActual = 1;
    this.cargarDatos();
  }

  onFiltrosChange() {
    this.paginaActual = 1;
    this.cargarDatos();
  }

  getRolLabel(rol: string | undefined): string {
    if (!rol) return '';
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

  getRolBadgeClass(rol: string | undefined): string {
    if (!rol) return '';
    const base = 'inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wide';
    switch (rol) {
      case 'trabajador_tc':
        return `${base} bg-primary/10 text-primary`;
      case 'trabajador_mt':
        return `${base} bg-secondary/10 text-secondary`;
      case 'externo':
        return `${base} bg-accent/15 text-amber-800`;
      case 'visitante':
        return `${base} bg-gray-100 text-gray-600`;
      case 'estudiante':
        return `${base} bg-blue-50 text-blue-700`;
      case 'profesor':
        return `${base} bg-teal-50 text-teal-700`;
      case 'portero':
        return `${base} bg-gray-100 text-gray-700`;
      case 'admin':
        return `${base} bg-red-50 text-red-700`;
      default:
        return `${base} bg-gray-100 text-gray-600`;
    }
  }
}
