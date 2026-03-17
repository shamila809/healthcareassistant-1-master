import { Injectable, inject } from '@angular/core';
import { FirestoreService, MedicalRecord, Reminder, MedicineLog } from './firestore.service';
import { Observable, firstValueFrom } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class ReminderService {
  private firestoreService = inject(FirestoreService);

  generateRemindersFromHistory(history: MedicalRecord[]): Reminder[] {
    const today = new Date().toISOString().split('T')[0];
    const reminders: Reminder[] = [];
    const generatedSet = new Set<string>(); // Prevent duplicates in the same run

    history.forEach(record => {
      record.prescription.forEach(med => {
        const times = this.parseFrequency(med.name, med.frequency);
        times.forEach(time => {
          const key = `${med.name}_${time}`;
          if (!generatedSet.has(key)) {
            reminders.push({
              patientId: record.patientId,
              medicine: med.name,
              dosage: med.dosage,
              time: time,
              taken: false,
              date: today
            });
            generatedSet.add(key);
          }
        });
      });
    });

    return reminders;
  }

  private parseFrequency(name: string, frequency: string): string[] {
    const freq = frequency.toLowerCase().trim();
    let times: string[] = [];
    
    // Support for structured patterns like "1-0-1", "1-1-1", etc.
    if (freq.includes('-')) {
      const parts = freq.split('-');
      if (parts.length === 3) {
        if (parts[0] === '1') times.push('08:00'); // Morning
        if (parts[1] === '1') times.push('14:00'); // Afternoon
        if (parts[2] === '1') times.push('20:00'); // Night
      }
    } else if (freq.includes('twice daily')) {
      times = ['08:00', '20:00'];
    } else if (freq.includes('three times') || freq.includes('every 8 hours')) {
      times = ['08:00', '14:00', '21:00'];
    } else if (freq.includes('once daily') || freq.includes('every morning')) {
      times = ['08:00'];
    } else if (freq.includes('every evening') || freq.includes('at night')) {
      times = ['20:00'];
    }
    
    console.log(`Medicine: ${name}, Generated times:`, times);
    return times;
  }

  async syncReminders(patientId: string, reminders: Reminder[]) {
    const today = new Date().toISOString().split('T')[0];
    const existingReminders = await firstValueFrom(this.firestoreService.getPatientReminders(patientId, today));
    
    for (const reminder of reminders) {
      const exists = existingReminders.some(r => 
        r.medicine === reminder.medicine && r.time === reminder.time
      );
      
      if (!exists) {
        await this.firestoreService.addReminder(reminder);
      }
    }
  }

  calculateAdherence(logs: MedicineLog[], medicineName: string): number {
    const medLogs = logs.filter(l => l.medicine === medicineName);
    if (medLogs.length === 0) return 0;
    
    const taken = medLogs.filter(l => l.status === 'taken').length;
    return Math.round((taken / medLogs.length) * 100);
  }
}
