import { Injectable, inject } from '@angular/core';
import { Firestore, collection, collectionData, doc, setDoc, addDoc, query, where, orderBy, getDocs, Timestamp, deleteDoc, updateDoc } from '@angular/fire/firestore';
import { Observable, from } from 'rxjs';
import { map } from 'rxjs/operators';

export interface Appointment {
    id?: string;
    patientId: string;
    patientName: string;
    doctorId: string;
    doctorName: string;
    date: Date;
    status: 'pending' | 'completed' | 'cancelled';
    notes?: string;
}

export interface Medicine {
    name: string;
    dosage: string;
    frequency: string;
    duration: string;
    timing: string;
}

export interface MedicalRecord {
    id?: string;
    patientId: string;
    patientName?: string;
    doctorId: string;
    doctorName?: string;
    date: Date;
    diagnosis: string;
    symptoms?: string[];
    cause?: string;
    prescription: Medicine[];
    transcription?: string;
    summary?: string;
    careSuggestions?: string;
    additionalNotes?: string;
}

export interface Reminder {
    id?: string;
    patientId: string;
    medicine: string;
    dosage: string;
    time: string; // HH:mm
    taken: boolean;
    taken_time?: Date | Timestamp;
    date: string; // YYYY-MM-DD
}

export interface MedicineLog {
    id?: string;
    patientId: string;
    medicine: string;
    date: Date;
    status: 'taken' | 'missed';
}

@Injectable({
    providedIn: 'root'
})
export class FirestoreService {
    private firestore = inject(Firestore);

    // Appointments
    async addAppointment(appointment: Appointment) {
        const appointmentsRef = collection(this.firestore, 'appointments');
        return addDoc(appointmentsRef, {
            ...appointment,
            date: appointment.date instanceof Date ? Timestamp.fromDate(appointment.date) : appointment.date
        });
    }

    getPatientAppointments(patientId: string): Observable<Appointment[]> {
        const appointmentsRef = collection(this.firestore, 'appointments');
        const q = query(appointmentsRef, where('patientId', '==', patientId));
        return collectionData(q, { idField: 'id' }).pipe(
            map(docs => {
                const mapped = docs.map(d => ({ 
                    ...d, 
                    date: (d['date'] as Timestamp)?.toDate() || new Date() 
                } as Appointment));
                return mapped
                    .filter(a => !a.doctorName?.toLowerCase().includes('jolly'))
                    .sort((a, b) => b.date.getTime() - a.date.getTime());
            })
        );
    }

    getDoctorAppointments(doctorId: string): Observable<Appointment[]> {
        const appointmentsRef = collection(this.firestore, 'appointments');
        const q = query(appointmentsRef, where('doctorId', '==', doctorId));
        return collectionData(q, { idField: 'id' }).pipe(
            map(docs => {
                const mapped = docs.map(d => ({ 
                    ...d, 
                    date: (d['date'] as Timestamp)?.toDate() || new Date() 
                } as Appointment));
                return mapped
                    .filter(a => !a.doctorName?.toLowerCase().includes('jolly'))
                    .sort((a, b) => b.date.getTime() - a.date.getTime());
            })
        );
    }

    // Medical Records
    async addMedicalRecord(record: MedicalRecord) {
        const recordsRef = collection(this.firestore, 'medical_records');
        return addDoc(recordsRef, {
            ...record,
            date: record.date instanceof Date ? Timestamp.fromDate(record.date) : record.date
        });
    }

    getPatientMedicalHistory(patientId: string): Observable<MedicalRecord[]> {
        const recordsRef = collection(this.firestore, 'medical_records');
        const q = query(recordsRef, where('patientId', '==', patientId));
        return collectionData(q, { idField: 'id' }).pipe(
            map(docs => {
                const mapped = docs.map(d => {
                    let dateVal: Date;
                    const rawDate = d['date'];
                    if (rawDate?.toDate) {
                        dateVal = rawDate.toDate();
                    } else if (rawDate instanceof Date) {
                        dateVal = rawDate;
                    } else if (rawDate?.seconds) {
                        dateVal = new Date(rawDate.seconds * 1000);
                    } else if (typeof rawDate === 'string' || typeof rawDate === 'number') {
                        dateVal = new Date(rawDate);
                    } else {
                        dateVal = new Date();
                    }
                    return { ...d, date: dateVal } as MedicalRecord;
                });
                return mapped
                    .filter(r => !r.doctorName?.toLowerCase().includes('jolly'))
                    .sort((a, b) => b.date.getTime() - a.date.getTime());
            })
        );
    }

    getDoctorConsultationHistory(doctorId: string): Observable<MedicalRecord[]> {
        const recordsRef = collection(this.firestore, 'medical_records');
        const q = query(recordsRef, where('doctorId', '==', doctorId));
        return collectionData(q, { idField: 'id' }).pipe(
            map(docs => {
                const mapped = docs.map(d => {
                    let dateVal: Date;
                    const rawDate = d['date'];
                    if (rawDate?.toDate) {
                        dateVal = rawDate.toDate();
                    } else if (rawDate instanceof Date) {
                        dateVal = rawDate;
                    } else if (typeof rawDate === 'string' || typeof rawDate === 'number') {
                        dateVal = new Date(rawDate);
                    } else if (rawDate?.seconds) {
                        dateVal = new Date(rawDate.seconds * 1000);
                    } else {
                        dateVal = new Date();
                    }
                    return { ...d, date: dateVal } as MedicalRecord;
                });
                return mapped
                    .filter(r => !r.doctorName?.toLowerCase().includes('jolly'))
                    .sort((a, b) => b.date.getTime() - a.date.getTime());
            })
        );
    }

    async updateMedicalRecord(id: string, updates: Partial<MedicalRecord>) {
        const recordRef = doc(this.firestore, `medical_records/${id}`);
        return updateDoc(recordRef, {
            ...updates,
            date: updates.date instanceof Date ? Timestamp.fromDate(updates.date) : updates.date
        });
    }

    async deleteMedicalRecord(id: string) {
        const recordRef = doc(this.firestore, `medical_records/${id}`);
        return deleteDoc(recordRef);
    }

    // Doctors / Patients Directory
    getUsersByRole(role: 'doctor' | 'patient'): Observable<any[]> {
        const usersRef = collection(this.firestore, 'users');
        const q = query(usersRef, where('role', '==', role));
        return collectionData(q, { idField: 'uid' }).pipe(
            map(users => users.filter(u => {
                const name = u['fullName'] || '';
                return !name.toLowerCase().includes('jolly');
            }))
        );
    }

    async updateAppointmentStatus(id: string, status: 'pending' | 'completed' | 'cancelled') {
        const apptRef = doc(this.firestore, `appointments/${id}`);
        await setDoc(apptRef, { status }, { merge: true });
    }

    async getUserProfile(uid: string): Promise<any> {
        const userRef = doc(this.firestore, `users/${uid}`);
        const q = query(collection(this.firestore, 'users'), where('uid', '==', uid));
        const docSnap = await getDocs(q);
        return docSnap.docs[0]?.data();
    }

    async updateUserProfile(uid: string, data: any): Promise<void> {
        const userRef = doc(this.firestore, `users/${uid}`);
        await setDoc(userRef, data, { merge: true });
    }

    // Reminders
    async addReminder(reminder: Reminder) {
        const remindersRef = collection(this.firestore, 'reminders');
        return addDoc(remindersRef, reminder);
    }

    getPatientReminders(patientId: string, date: string): Observable<Reminder[]> {
        const remindersRef = collection(this.firestore, 'reminders');
        const q = query(remindersRef, where('patientId', '==', patientId), where('date', '==', date));
        return collectionData(q, { idField: 'id' }) as Observable<Reminder[]>;
    }

    async updateReminderStatus(id: string, taken: boolean, taken_time?: Date) {
        const reminderRef = doc(this.firestore, `reminders/${id}`);
        const updates: any = { taken };
        if (taken_time) {
            updates.taken_time = Timestamp.fromDate(taken_time);
        }
        return updateDoc(reminderRef, updates);
    }

    // Medicine Logs
    async addMedicineLog(log: MedicineLog) {
        const logsRef = collection(this.firestore, 'medicine_logs');
        return addDoc(logsRef, {
            ...log,
            date: Timestamp.fromDate(log.date)
        });
    }

    getMedicineLogs(patientId: string): Observable<MedicineLog[]> {
        const logsRef = collection(this.firestore, 'medicine_logs');
        const q = query(logsRef, where('patientId', '==', patientId));
        return collectionData(q, { idField: 'id' }).pipe(
            map(docs => docs.map(d => ({ ...d, date: (d['date'] as Timestamp).toDate() } as MedicineLog)))
        );
    }
}
