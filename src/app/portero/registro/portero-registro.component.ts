import { Component, ElementRef, HostListener, OnInit, OnDestroy, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ReusableModalComponent } from '../../shared/reusable-modal/reusable-modal.component';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../shared/services/auth.service';

@Component({
  selector: 'app-portero-registro',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, ReusableModalComponent],
  templateUrl: './portero-registro.component.html',
  styleUrls: []
})
export class PorteroRegistroComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private http = inject(HttpClient);
  private authService = inject(AuthService);

  @ViewChild('scannerInput', { static: true }) scannerInput!: ElementRef<HTMLInputElement>;

  // Entrada de escaneo
  cedulaIngresada = '';

  // Conectividad Serial (Web Serial API)
  serialPort: any = null;
  serialReader: any = null;
  serialConnected = false;
  serialBuffer = '';
  serialTimeoutId: any = null;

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
  // Sede del portero
  sedeId: number | null = null;
  sedeNombre = '';

  // Catálogos para el modal
  programas: { id: number; nombre: string }[] = [];
  facultades: { id: number; nombre: string }[] = [];
  
  // Historial de accesos registrados (Bitácora)
  accesosRecientes: any[] = [];
  ultimoEscaneo: { cedula: string; timestamp: number } | null = null;

  // Filtro de fecha para la bitácora (inicializado a la fecha de hoy local)
  fechaFiltro: string = (() => {
    const hoy = new Date();
    const offset = hoy.getTimezoneOffset();
    const hoyLocal = new Date(hoy.getTime() - (offset * 60 * 1000));
    return hoyLocal.toISOString().split('T')[0];
  })();

  // Paginación
  paginaActual = 1;
  limitePorPagina = 5;

  // Búsqueda en la bitácora
  terminoBusqueda = '';

  get accesosFiltrados(): any[] {
    if (!this.terminoBusqueda) {
      return this.accesosRecientes;
    }
    const term = this.terminoBusqueda.toLowerCase().trim();
    return this.accesosRecientes.filter(acc => {
      const nombre = (acc.usuario?.nombre_completo || '').toLowerCase();
      const cedula = (acc.usuario?.cedula || '').toLowerCase();
      const idInst = (acc.usuario?.id_institucional || '').toLowerCase();
      return nombre.includes(term) || cedula.includes(term) || idInst.includes(term);
    });
  }

  onBusquedaChange() {
    this.paginaActual = 1;
  }

  get accesosPaginados(): any[] {
    const inicio = (this.paginaActual - 1) * this.limitePorPagina;
    const fin = inicio + this.limitePorPagina;
    return this.accesosFiltrados.slice(inicio, fin);
  }

  get totalPaginas(): number {
    return Math.ceil(this.accesosFiltrados.length / this.limitePorPagina) || 1;
  }

  get mostrarDesde(): number {
    if (this.accesosFiltrados.length === 0) return 0;
    return (this.paginaActual - 1) * this.limitePorPagina + 1;
  }

  get mostrarHasta(): number {
    return Math.min(this.paginaActual * this.limitePorPagina, this.accesosFiltrados.length);
  }

  cambiarPagina(nuevaPagina: number) {
    if (nuevaPagina >= 1 && nuevaPagina <= this.totalPaginas) {
      this.paginaActual = nuevaPagina;
    }
  }

  onFechaChange() {
    this.cargarAccesosRecientes();
    this.cargarMetricas();
  }

  puedeProcesarScan(cedula: string): boolean {
    const ahora = Date.now();
    if (this.ultimoEscaneo && this.ultimoEscaneo.cedula === cedula) {
      const diferencia = ahora - this.ultimoEscaneo.timestamp;
      if (diferencia < 3000) { // 3 segundos de cooldown
        console.warn(`Escaneo duplicado detectado para ${cedula} (hace ${diferencia}ms). Omitiendo.`);
        return false;
      }
    }
    this.ultimoEscaneo = { cedula, timestamp: ahora };
    return true;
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

  ngOnDestroy() {
    this.disconnectSerial();
  }

  @HostListener('document:click', ['$event'])
  keepFocus(event: MouseEvent) {
    if (this.mostrarModalRegistro) return;
    
    const target = event.target as HTMLElement;
    if (!target) return;
    
    // Si se hizo click en el input de búsqueda o en el calendario, no robar el foco
    if (target.closest('input[type="date"]') || target.closest('input[placeholder*="Buscar"]')) {
      return;
    }
    
    this.focusInput();
  }

  focusInput() {
    setTimeout(() => {
      if (this.scannerInput && this.scannerInput.nativeElement) {
        this.scannerInput.nativeElement.focus();
      }
    }, 50);
  }

  private getHeaders() {
    const token = this.authService.getToken();
    return {
      headers: new HttpHeaders({
        'Authorization': `Bearer ${token}`
      })
    };
  }

  cargarDatosSesion() {
    const sessionInfo = this.authService.getSessionInfo();
    if (sessionInfo) {
      this.sedeId = sessionInfo.sede_id;
      this.sedeNombre = sessionInfo.sede || '';
    }
  }

  cargarMetricas() {
    this.http.get<any[]>(`${environment.apiUrl}/api/v1/dashboard/metricas/portero/?periodo=dia`, this.getHeaders()).subscribe({
      next: (res) => {
        const targetDate = this.fechaFiltro;
        const todayEntry = res.find((item: any) => item.periodo_truncado.startsWith(targetDate));
        
        if (todayEntry) {
          this.entradasHoy = todayEntry.entradas;
          this.salidasHoy = todayEntry.salidas;
          this.totalEnCampus = Math.max(0, todayEntry.entradas - todayEntry.salidas);
        } else {
          this.entradasHoy = 0;
          this.salidasHoy = 0;
          this.totalEnCampus = 0;
        }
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
    let url = `${environment.apiUrl}/api/v1/accesos-log/`;
    if (this.fechaFiltro) {
      url += `?fecha=${this.fechaFiltro}`;
    }
    this.http.get<any[]>(url, this.getHeaders()).subscribe({
      next: (res) => {
        this.accesosRecientes = res;
        this.paginaActual = 1; // Resetear a la primera página al recargar para ver el más reciente
      },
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

    if (!this.puedeProcesarScan(cedula)) {
      this.cedulaIngresada = '';
      return;
    }

    this.cedulaIngresada = ''; // Limpiar inmediatamente para evitar escaneos duplicados por rebote del lector
    this.loading = true;
    const body = {
      cedula: cedula
      // No enviamos tipo para que el backend lo calcule automáticamente alternando
    };

    this.http.post<any>(`${environment.apiUrl}/api/v1/accesos/registrar/`, body, this.getHeaders()).subscribe({
      next: (res) => {
        this.loading = false;
        this.mostrarToast(`Acceso registrado: ${res.salida ? 'SALIDA' : 'ENTRADA'} - ${res.usuario.nombre_completo}`, 'success');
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
      }
    };

    this.http.post<any>(`${environment.apiUrl}/api/v1/accesos/registrar-nuevo/`, payload, this.getHeaders()).subscribe({
      next: (res) => {
        this.loading = false;
        this.mostrarModalRegistro = false;
        this.mostrarToast(`Registrado y acceso concedido: ENTRADA - ${res.usuario.nombre_completo}`, 'success');
        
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

  // ==========================================
  // 3. INTEGRACIÓN CON LECTOR SERIAL (WEB SERIAL API)
  // ==========================================

  async toggleSerialConnection() {
    if (this.serialConnected) {
      await this.disconnectSerial();
    } else {
      await this.connectSerial();
    }
  }

  async connectSerial() {
    if (!('serial' in navigator)) {
      this.mostrarToast('Tu navegador no soporta la lectura de puertos seriales. Usa Chrome o Edge.', 'error');
      return;
    }

    try {
      this.serialPort = await (navigator as any).serial.requestPort();
      await this.serialPort.open({ baudRate: 9600 });
      this.serialConnected = true;
      this.mostrarToast('Lector serial conectado con éxito.', 'success');
      this.readSerialStream();
    } catch (err: any) {
      console.error('Error al conectar puerto serial:', err);
      this.mostrarToast('No se pudo conectar el lector: ' + err.message, 'error');
      this.serialConnected = false;
    }
  }

  async disconnectSerial() {
    try {
      if (this.serialReader) {
        await this.serialReader.cancel();
        this.serialReader = null;
      }
      if (this.serialPort) {
        await this.serialPort.close();
        this.serialPort = null;
      }
      this.serialConnected = false;
      this.mostrarToast('Lector serial desconectado.', 'success');
    } catch (err: any) {
      console.error('Error al desconectar puerto serial:', err);
    }
  }

  async readSerialStream() {
    while (this.serialPort && this.serialPort.readable) {
      try {
        const textDecoder = new TextDecoderStream('latin1');
        const readableStreamClosed = this.serialPort.readable.pipeTo(textDecoder.writable);
        const reader = textDecoder.readable.getReader();
        this.serialReader = reader;

        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) {
              break;
            }
            if (value) {
              console.log('Datos seriales recibidos:', JSON.stringify(value));
              this.serialBuffer += value;
              console.log('Buffer acumulado:', JSON.stringify(this.serialBuffer));
              
              // Reiniciar el temporizador de inactividad
              if (this.serialTimeoutId) {
                clearTimeout(this.serialTimeoutId);
              }
              this.serialTimeoutId = setTimeout(() => {
                console.log('Inactividad detectada. Procesando por timeout...');
                this.procesarBufferPorTimeout();
              }, 150); // 150ms de inactividad asumen que la ráfaga de escaneo terminó

              this.procesarBufferSerial();
            }
          }
        } catch (err) {
          console.error('Error leyendo del stream serial:', err);
        } finally {
          reader.releaseLock();
        }
      } catch (err) {
        console.error('Error en pipeTo serial:', err);
        break;
      }
    }
    this.serialConnected = false;
  }

  procesarBufferSerial() {
    console.log('procesarBufferSerial con longitud:', this.serialBuffer.length);
    
    // 1. Cédula Tradicional Amarilla
    // Si la longitud es >= 170 y contiene letras en los primeros 100 caracteres, es una cédula tradicional.
    if (this.serialBuffer.length >= 170 && /[a-zA-Z]/.test(this.serialBuffer.substring(0, 100))) {
      console.log('Detectado formato Cédula Tradicional (Longitud >= 170 con letras)');
      let rawData = this.serialBuffer;
      
      const idxSuffix = this.serialBuffer.indexOf("0000000102");
      if (idxSuffix !== -1) {
        console.log('Detectado sufijo 0000000102 en índice:', idxSuffix);
        const fullLen = idxSuffix + 10;
        rawData = this.serialBuffer.substring(0, fullLen);
        this.serialBuffer = this.serialBuffer.substring(fullLen);
      } else {
        // Consumir todo el buffer para evitar que se divida en el timeout
        this.serialBuffer = '';
      }
      this.decodificarYRegistrarTradicional(rawData);
      return;
    }

    // 2. Cédula Digital (MRZ - 3 líneas y la tercera tiene '<')
    const lineas = this.serialBuffer.split(/[\r\n]+/).map(s => s.trim()).filter(s => s.length > 0);
    if (lineas.length >= 3 && lineas[2].includes('<')) {
      console.log('Detectado formato MRZ de Cédula Digital (3 líneas)');
      const mrzLineas = lineas.slice(0, 3);
      const idxConsumido = this.serialBuffer.indexOf(mrzLineas[2]) + mrzLineas[2].length;
      this.serialBuffer = this.serialBuffer.substring(idxConsumido);
      this.decodificarYRegistrarDigital(mrzLineas);
      return;
    }

    // 3. Carnet Estudiantil / Código de barras simple (sólo dígitos que termina en salto de línea \r o \n)
    const idxNewline = this.serialBuffer.search(/[\r\n]/);
    if (idxNewline !== -1) {
      const token = this.serialBuffer.substring(0, idxNewline).trim();
      console.log('Detectado delimitador de línea para token simple:', JSON.stringify(token));
      let nextIdx = idxNewline;
      while (nextIdx < this.serialBuffer.length && (this.serialBuffer[nextIdx] === '\r' || this.serialBuffer[nextIdx] === '\n')) {
        nextIdx++;
      }
      this.serialBuffer = this.serialBuffer.substring(nextIdx);
      
      if (token && /^\d+$/.test(token)) {
        this.registrarCedulaDirecta(token);
      }
      return;
    }
  }

  procesarBufferPorTimeout() {
    const cleaned = this.serialBuffer.trim();
    console.log('procesarBufferPorTimeout - Contenido buffer (cleaned):', JSON.stringify(cleaned));
    if (!cleaned) return;

    // A. Si es un carnet estudiantil / cédula directa (solo números)
    if (/^\d+$/.test(cleaned)) {
      console.log('Timeout: Detectado solo dígitos (carnet/cédula directa)');
      this.serialBuffer = '';
      this.registrarCedulaDirecta(cleaned);
      return;
    }

    // B. Cédula digital MRZ (si se leyó pero no se detectaron los saltos de línea correctamente)
    const rawMrz = cleaned.replace(/[\r\n]+/g, '');
    if (rawMrz.includes('<') && rawMrz.length === 90) {
      console.log('Timeout: Detectado MRZ de Cédula Digital');
      const lineas = [
        rawMrz.substring(0, 30),
        rawMrz.substring(30, 60),
        rawMrz.substring(60, 90)
      ];
      this.serialBuffer = '';
      this.decodificarYRegistrarDigital(lineas);
      return;
    }

    // C. Cédula tradicional (si llegó incompleta o sin el sufijo final pero contiene PubDSK o layout estático)
    if (cleaned.length >= 170 && /[a-zA-Z]/.test(cleaned.substring(0, 100))) {
      console.log('Timeout: Detectada Cédula Tradicional (PubDSK o layout estático)');
      const rawData = this.serialBuffer;
      this.serialBuffer = '';
      this.decodificarYRegistrarTradicional(rawData);
      return;
    }

    // Fallback: extraer sólo dígitos si parece tener un número de documento largo y limpio
    const digitsOnly = cleaned.replace(/\D/g, '');
    if (digitsOnly && digitsOnly.length >= 4 && digitsOnly.length <= 15) {
      console.log('Timeout: Aplicando fallback de sólo dígitos extraídos:', digitsOnly);
      this.serialBuffer = '';
      this.registrarCedulaDirecta(digitsOnly);
      return;
    }

    console.log('Timeout: No se pudo parsear el buffer. Limpiando buffer para evitar contaminación.');
    // Limpiar para evitar contaminación de datos residuales
    this.serialBuffer = '';
  }

  decodificarYRegistrarTradicional(rawData: string) {
    console.log('decodificarYRegistrarTradicional - longitud rawData:', rawData.length);
    try {
      const mark = "PubDSK_";
      let markIdx = rawData.indexOf(mark);
      console.log('decodificarYRegistrarTradicional - markIdx (PubDSK_):', markIdx);
      
      let offset = -1;
      if (markIdx !== -1) {
        offset = markIdx - 24;
      } else {
        // Verificar alineación por defecto (offset = 0)
        const genderChar = rawData.charAt(151);
        const birthdateStr = rawData.substring(152, 160);
        if ((genderChar === 'M' || genderChar === 'F') && /^\d{8}$/.test(birthdateStr)) {
          console.log('Cédula amarilla alineada por defecto detectada (offset = 0)');
          offset = 0;
        } else {
          // Buscar alineación por patrón de nacimiento
          const regexBirth = /(M|F)\d{8}/g;
          let match;
          while ((match = regexBirth.exec(rawData)) !== null) {
            const matchedIndex = match.index;
            offset = matchedIndex - 151;
            console.log(`Offset dinámico encontrado por patrón de nacimiento en índice ${matchedIndex}: offset = ${offset}`);
            break;
          }
        }
      }

      if (offset !== -1) {
        console.log('decodificarYRegistrarTradicional - offset final utilizado:', offset);
        
        const getField = (start: number, end: number) => {
          const s = start + offset;
          const e = end + offset;
          if (s < 0 || e > rawData.length) return "";
          return rawData.substring(s, e).replace(/\x00/g, "").trim();
        };

        const cedula = getField(48, 58).replace(/^0+/, ''); // Quitar ceros a la izquierda para emparejar con registros manuales
        const primerApellido = getField(58, 80);
        const segundoApellido = getField(81, 104);
        const primerNombre = getField(104, 127);
        const segundoNombre = getField(127, 150);
        const generoRaw = getField(151, 152);
        const fechaNac = getField(152, 160); // YYYYMMDD
        
        console.log('decodificarYRegistrarTradicional - Campos extraídos:', {
          cedula, primerApellido, segundoApellido, primerNombre, segundoNombre, generoRaw, fechaNac
        });

        const anio = fechaNac.substring(0, 4);
        const mes = fechaNac.substring(4, 6);
        const dia = fechaNac.substring(6, 8);

        this.procesarLectorCompletado({
          cedula,
          nombres: `${primerNombre} ${segundoNombre}`.trim(),
          apellidos: `${primerApellido} ${segundoApellido}`.trim(),
          genero: generoRaw === 'M' ? 'Masculino' : 'Femenino',
          fecha_nacimiento: `${anio}-${mes}-${dia}`,
          rh: getField(166, 168)
        });
      } else {
        console.log('decodificarYRegistrarTradicional - No se pudo determinar la alineación (offset). Intentando fallback alternativo...');
        // Fallback usando lógica de buscar primera letra y signos +/-
        const sI = rawData.search(/[a-zA-Z]/);
        if (sI !== -1) {
          const slice = rawData.substring(sI - 10);
          const btIndex = slice.search(/[+-]/);
          if (btIndex !== -1) {
            let usableData = slice.substring(0, btIndex + 1).replace(/  +/g, ' ');
            const dataArray = usableData.split(' ');
            const firstAlpha = dataArray[0].search(/[a-zA-Z]/);
            const cedula = dataArray[0].substring(0, firstAlpha).replace(/^0+/, '');
            
            const toTitle = (s: string) => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';
            
            const primerApellido = toTitle(dataArray[0].substring(firstAlpha));
            const segundoApellido = dataArray.length > 3 ? toTitle(dataArray[1]) : '';
            const primerNombre = dataArray.length > 3 ? toTitle(dataArray[2]) : toTitle(dataArray[1]);
            const segundoNombre = dataArray.length > 4 ? toTitle(dataArray[3]) : '';
            
            const extraData = dataArray.length > 4 ? dataArray[4] : dataArray.length > 3 ? dataArray[3] : dataArray[2];
            const genderIndex = extraData.search(/M|F/);
            const generoRaw = extraData.substring(genderIndex, genderIndex + 1);
            const fechaNacRaw = extraData.substring(genderIndex + 1, genderIndex + 9);
            const rh = extraData.substring(genderIndex + 15, genderIndex + 17);
            
            const anio = fechaNacRaw.substring(0, 4);
            const mes = fechaNacRaw.substring(4, 6);
            const dia = fechaNacRaw.substring(6, 8);

            console.log('decodificarYRegistrarTradicional fallback - Campos extraídos:', {
              cedula, primerApellido, segundoApellido, primerNombre, segundoNombre, generoRaw, fechaNacRaw, rh
            });

            this.procesarLectorCompletado({
              cedula,
              nombres: `${primerNombre} ${segundoNombre}`.trim(),
              apellidos: `${primerApellido} ${segundoApellido}`.trim(),
              genero: generoRaw === 'M' ? 'Masculino' : 'Femenino',
              fecha_nacimiento: `${anio}-${mes}-${dia}`,
              rh
            });
          }
        }
      }
    } catch (err) {
      console.error("Error al decodificar cédula tradicional:", err);
      this.mostrarToast("Error al decodificar cédula amarilla.", "error");
    }
  }

  decodificarYRegistrarDigital(lineas: string[]) {
    try {
      const linea1 = lineas[0];
      const linea2 = lineas[1];
      const linea3 = lineas[2];

      const cedula = linea2.substring(18, 28).replace(/</g, '').trim();

      const fechaNacRaw = linea2.substring(0, 6);
      const yy = parseInt(fechaNacRaw.substring(0, 2), 10);
      const mm = fechaNacRaw.substring(2, 4);
      const dd = fechaNacRaw.substring(4, 6);
      const anio = yy > 30 ? 1900 + yy : 2000 + yy;
      const fechaNacimiento = `${anio}-${mm}-${dd}`;

      const sexo = linea2.charAt(7);
      const genero = sexo === 'M' ? 'Masculino' : 'Femenino';

      const partes = linea3.split('<<');
      const apellidosRaw = partes[0] || "";
      const nombresRaw = partes[1] || "";

      const toTitleCase = (str: string) => {
        return str.replace(/</g, ' ').trim().toLowerCase().split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      };

      this.procesarLectorCompletado({
        cedula,
        nombres: toTitleCase(nombresRaw),
        apellidos: toTitleCase(apellidosRaw),
        genero,
        fecha_nacimiento: fechaNacimiento,
        rh: 'O+'
      });
    } catch (err) {
      console.error("Error al decodificar cédula digital:", err);
      this.mostrarToast("Error al decodificar cédula digital.", "error");
    }
  }

  registrarCedulaDirecta(cedula: string) {
    this.cedulaIngresada = cedula;
    this.onScan(new Event('submit'));
  }

  procesarLectorCompletado(profile: any) {
    if (!this.puedeProcesarScan(profile.cedula)) {
      return;
    }
    this.loading = true;
    const body = {
      cedula: profile.cedula
      // No enviamos tipo para que el backend lo calcule automáticamente alternando
    };

    this.http.post<any>(`${environment.apiUrl}/api/v1/accesos/registrar/`, body, this.getHeaders()).subscribe({
      next: (res) => {
        this.loading = false;
        this.mostrarToast(`Acceso registrado: ${res.salida ? 'SALIDA' : 'ENTRADA'} - ${res.usuario.nombre_completo}`, 'success');
        this.cargarMetricas();
        this.cargarAccesosRecientes();
      },
      error: (err) => {
        this.loading = false;
        if (err.status === 404) {
          this.mostrarModalRegistro = true;
          this.registroForm.reset({
            cedula: profile.cedula,
            nombre_completo: `${profile.nombres} ${profile.apellidos}`.trim(),
            rol: 'visitante',
            id_institucional: '',
            programa: '',
            facultad: ''
          });
        } else {
          const msg = this.obtenerMensajeError(err);
          this.mostrarToast(msg, 'error');
        }
      }
    });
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
    const base = 'inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wide';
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
