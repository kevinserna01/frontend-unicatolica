import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-reusable-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div *ngIf="visible" class="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fadeIn" (click)="onBackdropClick($event)">
      <div 
        class="bg-surface rounded-2xl border border-gray-150 shadow-2xl w-full p-6 space-y-5 animate-scaleUp overflow-y-auto max-h-[90vh] flex flex-col"
        [ngClass]="{
          'max-w-sm': size === 'sm',
          'max-w-md': size === 'md',
          'max-w-lg': size === 'lg'
        }"
        (click)="$event.stopPropagation()"
      >
        <!-- Encabezado del Modal -->
        <div class="flex items-center justify-between pb-3 border-b border-gray-100 flex-shrink-0">
          <h3 class="text-lg font-bold text-gray-800 tracking-tight">{{ title }}</h3>
          <button (click)="onClose()" class="text-gray-400 hover:text-gray-600 transition-all focus:outline-none">
            <svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <!-- Contenido Proyectado -->
        <div class="flex-grow pt-1">
          <ng-content></ng-content>
        </div>
      </div>
    </div>
  `
})
export class ReusableModalComponent {
  @Input() visible = false;
  @Input() title = '';
  @Input() size: 'sm' | 'md' | 'lg' = 'md';
  @Output() close = new EventEmitter<void>();

  onClose() {
    this.close.emit();
  }

  onBackdropClick(event: MouseEvent) {
    this.onClose();
  }
}
