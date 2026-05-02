import { Injectable, inject } from '@angular/core';
import { Auth, authState, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, User, updateProfile, updatePassword } from '@angular/fire/auth';
import { Firestore, doc, setDoc, getDoc } from '@angular/fire/firestore';
import { BehaviorSubject, Observable, from } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

export interface UserProfile {
  uid: string;
  email: string | null;
  role: 'doctor' | 'patient';
  age?: number | null;
  bloodGroup?: string | null;
  height?: string | null;
  weight?: string | null;
  gender?: string | null;
  phone?: string | null;
  fullName?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private auth: Auth = inject(Auth);
  private firestore: Firestore = inject(Firestore);

  public user$: Observable<User | null> = authState(this.auth);
  private currentUserSubject = new BehaviorSubject<User | null>(null);

  constructor() {
    this.user$.subscribe(user => {
      this.currentUserSubject.next(user);
    });
  }

  get currentUser(): User | null {
    return this.currentUserSubject.value;
  }

  async login(email: string, pass: string) {
    const credentials = await signInWithEmailAndPassword(this.auth, email, pass);
    return credentials;
  }

  async register(email: string, pass: string, profileData?: Partial<UserProfile>) {
    console.log("Firebase Auth: Starting createUserWithEmailAndPassword...");
    const credentials = await createUserWithEmailAndPassword(this.auth, email, pass);
    console.log("Firebase Auth: Success! User UID:", credentials.user.uid);
    console.log("Firestore: Creating user profile...");
    await this.createUserProfile(credentials.user.uid, email, profileData);
    console.log("Firestore: Profile created successfully.");
    return credentials;
  }

  private async createUserProfile(uid: string, email: string, profileData?: Partial<UserProfile>) {
    const userRef = doc(this.firestore, `users/${uid}`);
    console.log("Firestore: Setting document users/" + uid);
    try {
      await setDoc(userRef, {
        uid,
        email,
        role: 'patient',
        isNewUser: true,
        ...profileData
      });
    } catch (err) {
      console.error("Firestore: setDoc FAILED:", err);
      throw err;
    }
  }

  async getUserRole(uid: string): Promise<'doctor' | 'patient'> {
    const userRef = doc(this.firestore, `users/${uid}`);
    const docSnap = await getDoc(userRef);
    if (docSnap.exists()) {
      return (docSnap.data() as UserProfile).role;
    }
    return 'patient'; // Default fallback
  }

  logout() {
    return signOut(this.auth);
  }

  async updateProfile(profileData: { displayName?: string; photoURL?: string }) {
    if (this.auth.currentUser) {
      return updateProfile(this.auth.currentUser, profileData);
    }
    throw new Error('No valid user logged in to update profile.');
  }

  async updateUserPassword(newPassword: string) {
    if (this.auth.currentUser) {
      return updatePassword(this.auth.currentUser, newPassword);
    }
    throw new Error('No valid user logged in to update password.');
  }
}
