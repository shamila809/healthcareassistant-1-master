import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'filterAppointments',
  standalone: true
})
export class FilterAppointmentsPipe implements PipeTransform {
  transform(items: any[], searchText: string): any[] {
    if (!items) return [];
    if (!searchText) return items;
    const lowerCaseSearch = searchText.toLowerCase();
    return items.filter(item => item.patientName?.toLowerCase().includes(lowerCaseSearch));
  }
}
