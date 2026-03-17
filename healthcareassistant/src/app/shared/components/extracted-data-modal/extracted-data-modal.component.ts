import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-extracted-data-modal',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './extracted-data-modal.component.html',
  styleUrl: './extracted-data-modal.component.scss'
})
export class ExtractedDataModalComponent {
  @Input() isOpen = false;
  @Input() data: any = null;
  @Output() close = new EventEmitter<void>();

  get ext() {
    return this.data?.extracted_data || {};
  }

  get diseases() {
    return this.ext.custom_disease ? [this.ext.custom_disease] : (this.ext.diseases || []);
  }

  get symptoms() {
    return this.ext.symptoms || [];
  }

  get medicines() {
    return this.ext.medicines || [];
  }

  onClose() {
    this.close.emit();
  }
}
