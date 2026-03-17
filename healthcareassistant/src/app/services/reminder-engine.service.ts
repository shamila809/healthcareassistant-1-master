import { Injectable, inject, signal } from '@angular/core';
import { Reminder, FirestoreService } from './firestore.service';
import { SpeechService } from './speech.service';
import { interval } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class ReminderEngineService {
  private firestoreService = inject(FirestoreService);
  private speechService = inject(SpeechService);
  
  private activeReminders = signal<Reminder[]>([]);
  private notifiedReminders = new Set<string>();

  constructor() {
    this.requestNotificationPermission();
    this.startEngine();
  }

  setReminders(reminders: Reminder[]) {
    this.activeReminders.set(reminders);
  }

  private requestNotificationPermission() {
    if ('Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission().then(permission => {
          console.log('Notification permission status:', permission);
        });
      } else {
        console.log('Notification permission current state:', Notification.permission);
      }
    }
  }

  simulateNotification() {
    console.log("Simulating notification...");
    this.triggerAlert({
      medicine: "Test Medication",
      dosage: "500mg",
      time: "Now",
      patientId: "test-id",
      taken: false,
      date: new Date().toISOString().split('T')[0]
    });
  }

  private startEngine() {
    // Check every minute
    interval(60000).subscribe(() => {
      this.checkReminders();
    });
  }

  private checkReminders() {
    const now = new Date();
    const currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    
    this.activeReminders().forEach(reminder => {
      const reminderId = `${reminder.id}_${reminder.time}`;
      
      if (reminder.time === currentTime && !reminder.taken && !this.notifiedReminders.has(reminderId)) {
        this.triggerAlert(reminder);
        this.notifiedReminders.add(reminderId);
      }
    });
  }

  private triggerAlert(reminder: Reminder) {
    console.log("Reminder triggered for:", reminder.medicine);
    console.log("Notification permission:", Notification.permission);

    // 1. Browser Notification
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        const n = new Notification('🔔 Medication Reminder', {
          body: `Time to take your medicine: ${reminder.medicine} ${reminder.dosage}`,
          icon: '/assets/medicine-icon.png'
        });
        console.log("Notification sent for medicine:", reminder.medicine);
      } catch (err) {
        console.error("Failed to send notification object:", err);
      }
    } else {
      console.warn("Notification not sent: Permission is", Notification.permission);
      // Fallback: browser alert if it's not a background check (though engine runs in frontend)
      if (Notification.permission === 'denied') {
        alert(`🔔 Medication Reminder: Time to take ${reminder.medicine} ${reminder.dosage}`);
      }
    }

    // 2. Audio Reminder (Speech Synthesis)
    this.speechService.speak(`Reminder. Please take your medicine ${reminder.medicine} ${reminder.dosage} now.`);
  }
}
