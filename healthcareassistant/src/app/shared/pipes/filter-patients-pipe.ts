import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'filterPatients',
  standalone: true
})
export class FilterPatientsPipe implements PipeTransform {
  transform(items: any[] | null, searchText: string): any[] {
    if (!items) return [];
    if (!searchText) return items;
    const lowerCaseSearch = searchText.toLowerCase();
    return items.filter((item: any) => item.fullName?.toLowerCase().includes(lowerCaseSearch));
  }
}
