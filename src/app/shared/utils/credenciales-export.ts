export interface CredencialGenerada {
  cedula: string;
  nombre_completo: string;
  password_temporal: string;
}

function descargarBlob(blob: Blob, nombreArchivo: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo;
  a.click();
  URL.revokeObjectURL(url);
}

function csvEscape(valor: string): string {
  if (/[",\n]/.test(valor)) {
    return `"${valor.replace(/"/g, '""')}"`;
  }
  return valor;
}

export function descargarCredencialesCsv(credenciales: CredencialGenerada[]) {
  if (!credenciales?.length) return;
  const filas = [
    'cedula,nombre_completo,password_temporal',
    ...credenciales.map(c => [c.cedula, c.nombre_completo, c.password_temporal].map(csvEscape).join(','))
  ];
  // BOM UTF-8 para que Excel reconozca tildes/ñ al abrir el CSV directamente.
  descargarBlob(new Blob(['﻿' + filas.join('\n')], { type: 'text/csv;charset=utf-8;' }), 'credenciales_generadas.csv');
}

// --- Generación de un .xlsx real (formato OOXML/ZIP), sin librerías de terceros ---
// Excel moderno rechaza el truco clásico de "tabla HTML guardada como .xls" (avisa que
// el formato y la extensión no coinciden). En vez de sumar una dependencia npm para esto
// (la más usada, 'xlsx' de SheetJS, tiene CVEs altos sin parche en el registro público),
// construimos a mano el ZIP mínimo válido que exige el formato .xlsx.

function u16(n: number): Uint8Array {
  return new Uint8Array([n & 0xff, (n >>> 8) & 0xff]);
}

function u32(n: number): Uint8Array {
  return new Uint8Array([n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff]);
}

function concatBytes(arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

let crc32Table: number[] | null = null;

function crc32(data: Uint8Array): number {
  if (!crc32Table) {
    crc32Table = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      crc32Table[n] = c >>> 0;
    }
  }
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < data.length; i++) {
    crc = (crc >>> 8) ^ crc32Table[(crc ^ data[i]) & 0xFF];
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

/** ZIP mínimo con entradas sin comprimir ("stored") — válido según el spec, y es
 * exactamente lo que espera un lector de paquetes OOXML como Excel. */
function buildZip(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const size = entry.data.length;

    const localHeader = concatBytes([
      u32(0x04034b50),
      u16(20), u16(0), u16(0),
      u16(0), u16(0),
      u32(crc),
      u32(size), u32(size),
      u16(nameBytes.length), u16(0),
      nameBytes,
    ]);
    localParts.push(localHeader, entry.data);

    const centralHeader = concatBytes([
      u32(0x02014b50),
      u16(20), u16(20), u16(0), u16(0),
      u16(0), u16(0),
      u32(crc),
      u32(size), u32(size),
      u16(nameBytes.length), u16(0), u16(0),
      u16(0), u16(0),
      u32(0),
      u32(offset),
      nameBytes,
    ]);
    centralParts.push(centralHeader);

    offset += localHeader.length + entry.data.length;
  }

  const localData = concatBytes(localParts);
  const centralDir = concatBytes(centralParts);

  const eocd = concatBytes([
    u32(0x06054b50),
    u16(0), u16(0),
    u16(entries.length), u16(entries.length),
    u32(centralDir.length),
    u32(localData.length),
    u16(0),
  ]);

  return concatBytes([localData, centralDir, eocd]);
}

function xmlEscape(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function descargarCredencialesExcel(credenciales: CredencialGenerada[]) {
  if (!credenciales?.length) return;

  const celda = (col: string, fila: number, texto: string) =>
    `<c r="${col}${fila}" t="inlineStr"><is><t>${xmlEscape(texto)}</t></is></c>`;

  const encabezado = `<row r="1">${celda('A', 1, 'Cedula')}${celda('B', 1, 'Nombre Completo')}${celda('C', 1, 'Password Temporal')}</row>`;
  const filas = credenciales.map((c, i) => {
    const fila = i + 2;
    return `<row r="${fila}">${celda('A', fila, c.cedula)}${celda('B', fila, c.nombre_completo)}${celda('C', fila, c.password_temporal)}</row>`;
  }).join('');

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${encabezado}${filas}</sheetData></worksheet>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets><sheet name="Credenciales" sheetId="1" r:id="rId1"/></sheets></workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
    `</Types>`;

  const encoder = new TextEncoder();
  const zipBytes = buildZip([
    { name: '[Content_Types].xml', data: encoder.encode(contentTypes) },
    { name: '_rels/.rels', data: encoder.encode(rootRels) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRels) },
    { name: 'xl/worksheets/sheet1.xml', data: encoder.encode(sheetXml) },
  ]);

  descargarBlob(
    new Blob([zipBytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    'credenciales_generadas.xlsx'
  );
}
