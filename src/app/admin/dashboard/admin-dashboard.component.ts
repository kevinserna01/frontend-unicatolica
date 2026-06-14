import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

export interface MetricaAgrupada {
  periodo_truncado: string;
  tipo: 'ENTRADA' | 'SALIDA';
  cantidad: number;
}

export interface RegistroReciente {
  id: number;
  tipo: 'ENTRADA' | 'SALIDA';
  fecha_hora: string;
  sede_nombre: string;
  usuario: {
    cedula: string;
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
  periodoSeleccionado: 'dia' | 'semana' | 'mes' = 'dia';

  // Métricas rápidas
  entradasHoy = 345;
  salidasHoy = 289;
  totalEnCampus = 56;

  // Métricas agregadas por período (simulado de GET /dashboard/metricas/)
  metricasAgrupadas: MetricaAgrupada[] = [
    { periodo_truncado: '2026-06-13', tipo: 'ENTRADA', cantidad: 345 },
    { periodo_truncado: '2026-06-13', tipo: 'SALIDA', cantidad: 289 },
    { periodo_truncado: '2026-06-12', tipo: 'ENTRADA', cantidad: 412 },
    { periodo_truncado: '2026-06-12', tipo: 'SALIDA', cantidad: 390 },
    { periodo_truncado: '2026-06-11', tipo: 'ENTRADA', cantidad: 388 },
    { periodo_truncado: '2026-06-11', tipo: 'SALIDA', cantidad: 375 }
  ];

  // Logs de accesos recientes
  logsRecientes: RegistroReciente[] = [
    {
      id: 5,
      tipo: 'ENTRADA',
      fecha_hora: '2026-06-13T19:20:00Z',
      sede_nombre: 'PANCE',
      usuario: {
        cedula: '123456789',
        nombre_completo: 'Juan Perez',
        rol: 'visitante'
      }
    },
    {
      id: 4,
      tipo: 'ENTRADA',
      fecha_hora: '2026-06-13T19:15:00Z',
      sede_nombre: 'MELENDEZ',
      usuario: {
        cedula: '111111111',
        nombre_completo: 'Administrador Principal',
        rol: 'admin'
      }
    },
    {
      id: 3,
      tipo: 'SALIDA',
      fecha_hora: '2026-06-13T18:40:00Z',
      sede_nombre: 'PANCE',
      usuario: {
        cedula: '222222222',
        nombre_completo: 'Pedro Portero',
        rol: 'portero'
      }
    },
    {
      id: 2,
      tipo: 'ENTRADA',
      fecha_hora: '2026-06-13T18:05:00Z',
      sede_nombre: 'LOPEZ',
      usuario: {
        cedula: '987654321',
        nombre_completo: 'Ana Maria Lopez',
        rol: 'estudiante'
      }
    },
    {
      id: 1,
      tipo: 'ENTRADA',
      fecha_hora: '2026-06-13T17:50:00Z',
      sede_nombre: 'PANCE',
      usuario: {
        cedula: '444444444',
        nombre_completo: 'Carlos Profesor',
        rol: 'profesor'
      }
    }
  ];

  ngOnInit() {
    this.cargarMetricas();
  }

  cargarMetricas() {
    // Aquí se conectará con el endpoint del backend:
    // GET /api/v1/dashboard/metricas/?periodo=...
    console.log(`Cargando métricas para periodo: ${this.periodoSeleccionado}`);
  }

  onPeriodoChange() {
    this.cargarMetricas();
  }
}
