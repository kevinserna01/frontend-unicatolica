import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../shared/services/auth.service';
import { ReusableModalComponent } from '../../shared/reusable-modal/reusable-modal.component';
import {
  descargarCredencialesCsv as descargarCsvUtil,
  descargarCredencialesExcel as descargarExcelUtil
} from '../../shared/utils/credenciales-export';

@Component({
  selector: 'app-admin-carga-masiva',
  standalone: true,
  imports: [CommonModule, ReusableModalComponent],
  templateUrl: './admin-carga-masiva.component.html',
  styleUrls: []
})
export class AdminCargaMasivaComponent {
  private http = inject(HttpClient);
  private authService = inject(AuthService);

  mostrarGuia = false;

  archivoSeleccionado: File | null = null;
  resultadoCarga: any = null;
  errorCarga = '';
  loading = false;
  isDragOver = false;
  mostrarCredenciales = false;

  private getHeaders() {
    const token = this.authService.getToken();
    return new HttpHeaders({ 'Authorization': `Bearer ${token}` });
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    this.isDragOver = true;
  }

  onDragLeave(event: DragEvent) {
    this.isDragOver = false;
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    this.isDragOver = false;
    const file = event.dataTransfer?.files?.[0];
    if (file) this.setFile(file);
  }

  onFileSelected(event: any) {
    const file = event.target.files?.[0];
    if (file) this.setFile(file);
  }

  setFile(file: File) {
    const valid = file.name.toLowerCase().endsWith('.csv') || file.name.toLowerCase().endsWith('.xlsx');
    if (!valid) {
      this.errorCarga = 'Solo se permiten archivos CSV o XLSX.';
      return;
    }
    this.archivoSeleccionado = file;
    this.resultadoCarga = null;
    this.errorCarga = '';
  }

  resetear() {
    this.archivoSeleccionado = null;
    this.resultadoCarga = null;
    this.errorCarga = '';
    this.mostrarCredenciales = false;
  }

  descargarCredencialesCsv() {
    descargarCsvUtil(this.resultadoCarga?.credenciales_generadas);
  }

  descargarCredencialesExcel() {
    descargarExcelUtil(this.resultadoCarga?.credenciales_generadas);
  }

  procesarCarga() {
    if (!this.archivoSeleccionado) return;
    this.loading = true;
    this.errorCarga = '';

    const formData = new FormData();
    formData.append('file', this.archivoSeleccionado);

    this.http.post<any>(`${environment.apiUrl}/api/v1/usuarios/cargar-masivo/`, formData, {
      headers: this.getHeaders()
    }).subscribe({
      next: (res) => {
        this.loading = false;
        this.resultadoCarga = res;
      },
      error: (err) => {
        this.loading = false;
        this.errorCarga = err.error?.error || 'Error al procesar el archivo CSV.';
      }
    });
  }

  get fileSizeLabel(): string {
    if (!this.archivoSeleccionado) return '';
    const bytes = this.archivoSeleccionado.size;
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  get fileTypeLabel(): string {
    if (!this.archivoSeleccionado) return '';
    return this.archivoSeleccionado.name.toLowerCase().endsWith('.xlsx') ? 'XLSX' : 'CSV';
  }
}
