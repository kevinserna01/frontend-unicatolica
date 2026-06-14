# Sistema de Diseño - UNICATÓLICA Cali

Esta guía de diseño e implementación (Skill) contiene las directrices visuales, de maquetación y de estilo corporativo para la creación y modificación de vistas en el frontend de UNICATÓLICA. Cualquier agente o programador trabajando en este repositorio debe cumplir de manera estricta con estas pautas.

---

## 🎨 1. Sistema de Colores (Tokens de Tailwind)

Utilizar únicamente la paleta establecida en `tailwind.config.js`:
*   **Color Primario (Azul Institucional)**: `bg-primary` o `text-primary` (`#003876`) y `bg-primary-dark` / `hover:bg-primary-dark` (`#00254e`).
*   **Color Secundario (Azul Petróleo)**: `bg-secondary` o `text-secondary` (`#005E70`) y su variante `bg-secondary-light` (`#007b92`).
*   **Color de Acento (Amarillo / Dorado)**: `bg-accent` o `text-accent` (`#F2A900`).
*   **Fondo General**: `bg-background` (`#F3F4F6`).
*   **Superficies / Tarjetas**: `bg-surface` (`#FFFFFF`).

---

## 🖱️ 2. Botones de Acción Principal (Creación)

Los botones principales para crear registros (ej. *"Crear nuevo usuario"*, *"Crear nueva sede"*, *"Crear nuevo programa"*) deben tener las siguientes características:
*   **Ubicación**: Colocados dentro del encabezado de la tarjeta de la tabla correspondiente (`flex items-center justify-between pb-3.5 border-b border-gray-100`), alineados a la derecha.
*   **Estilo**: Formato de **píldora completamente redondeada** (`rounded-full`).
*   **Color**: Fondo en **amarillo corporativo** (`bg-accent`), hover suave (`hover:bg-accent/90`) y texto azul oscuro (`text-primary`).
*   **Clases CSS Recomendadas**:
    ```html
    <button (click)="mostrarFormulario = true"
      class="bg-accent hover:bg-accent/90 text-primary text-xs font-extrabold px-5 py-2.5 rounded-full transition-all duration-250 shadow-xs hover:shadow-sm flex items-center space-x-1.5 hover:-translate-y-0.5 active:translate-y-0">
      <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 4v16m8-8H4" />
      </svg>
      <span>Crear nuevo [elemento]</span>
    </button>
    ```

---

## 🗂️ 3. Modales de Creación y Formularios

Cuando se requiera un formulario de creación, este debe desplegarse como un modal sobrepuesto en lugar de ocupar espacio permanente en la vista.
*   **Fondo de Modal (Backdrop)**: Desenfoque difuminado con fondo oscuro translúcido:
    `fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fadeIn`
*   **Contenedor del Formulario**:
    `bg-surface rounded-2xl border border-gray-150 shadow-2xl max-w-md w-full p-6 space-y-5 animate-scaleUp`
*   **Soporte Responsivo para Formularios Largos**: Si el formulario contiene varios campos, se debe habilitar scroll interno vertical para evitar recortes en celulares:
    `overflow-y-auto max-h-[90vh]`
*   **Botón de Submit del Modal**: Estilizado en amarillo corporativo (`bg-accent hover:bg-accent/90 text-primary rounded-xl px-5 py-2.5 font-extrabold`).

---

## 📊 4. Diseño de Tablas y Listados

Las tablas de datos deben ser limpias, organizadas y fáciles de leer:
*   **Ancho Completo**: Deben abarcar el 100% de la anchura del contenedor (`min-w-full`).
*   **Scroll Horizontal Adaptativo**: La tabla debe estar envuelta en un contenedor con clase `overflow-x-auto` para asegurar que las columnas no se desborden ni se corten en pantallas móviles:
    ```html
    <div class="overflow-x-auto rounded-xl border border-gray-100">
      <table class="min-w-full divide-y divide-gray-100 text-sm">
        ...
      </table>
    </div>
    ```
*   **Roles y Etiquetas**: Mostrar los roles de usuario de forma sencilla, en texto plano capitalizado (`text-gray-600 font-semibold capitalize`), sin badges de colores chillones ni puntos decorativos para preservar el estilo sobrio e institucional.
*   **Iniciales / Avatares**: Representar a los usuarios usando sus iniciales en un círculo de color uniforme:
    `h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs flex-shrink-0 tracking-wider`

---

## 📐 5. Tamaños y Dimensiones de Iconos

Para asegurar la adaptabilidad visual en navegadores modernos y evitar que los iconos SVG escalen sin control:
*   **Tamaño en Barra Lateral o Menús**: Utilizar siempre `h-6 w-6`.
*   **Tamaño en Tablas / Detalles**: Utilizar `h-5 w-5` o `h-4 w-4`.
*   **Evitar tamaños fraccionarios**: No usar clases inexistentes o problemáticas en Tailwind tales como `h-5.5`, `w-4.5`, o similares.
