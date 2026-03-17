import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ConsultationViewComponent } from '../consultation-view/consultation-view.component';

@Component({
  selector: 'app-result-modal',
  standalone: true,
  imports: [CommonModule, ConsultationViewComponent],
  templateUrl: './result-modal.component.html',
  styleUrl: './result-modal.component.scss'
})
export class ResultModalComponent {
  @Input() isOpen = false;
  @Input() loading = false;
  @Input() data: any = null;
  @Input() message: string = '';
  @Input() userRole: string = '';
  @Output() close = new EventEmitter<void>();
  @Output() editDetails = new EventEmitter<any>();
  @Output() viewTable = new EventEmitter<any>();

  onClose() {
    this.close.emit();
  }

  onEditDetails(item: any) {
    this.editDetails.emit(item);
  }

  onViewTable(data: any) {
    this.viewTable.emit(data);
  }
}
