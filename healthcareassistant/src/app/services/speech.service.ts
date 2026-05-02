import { Injectable, OnDestroy, inject } from '@angular/core';
import { Router, NavigationStart } from '@angular/router';
import { filter } from 'rxjs/operators';

@Injectable({
  providedIn: 'root'
})
export class SpeechService implements OnDestroy {
  private currentAudio: HTMLAudioElement | null = null;
  private router = inject(Router);

  constructor() {
    // Stop all audio on navigation
    this.router.events.pipe(
      filter(event => event instanceof NavigationStart)
    ).subscribe(() => {
      this.stopAll();
    });

    // Stop audio when page is hidden
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stopAll();
      }
    });
  }

  playAudio(url: string) {
    this.stopAll();
    
    this.currentAudio = new Audio(url);
    this.currentAudio.play().catch(err => {
      console.error('Error playing audio', err);
    });

    this.currentAudio.onended = () => {
      this.currentAudio = null;
    };
  }

  speak(text: string) {
    if (!('speechSynthesis' in window)) return;

    this.stopAll();

    const cleaned = this.cleanText(text);
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.rate = 0.9;
    utterance.pitch = 1;
    
    window.speechSynthesis.speak(utterance);
  }

  stopAll() {
    // Stop HTML Audio
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.src = '';
      this.currentAudio.load();
      this.currentAudio = null;
    }

    // Stop Speech Synthesis
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  private cleanText(text: string): string {
    if (!text) return '';
    return text
      .replace(/<[^>]+>/g, ' ') // Remove HTML tags
      .replace(/(\*\*|__|\*|_)/g, ' ') // Markdown bold/italic/underscore
      .replace(/^\s*[-*]\s+/gm, '. ') // Bullets to periods
      .replace(/[^a-zA-Z0-9\s.,']/g, ' ') // Only letters, numbers, space, period, comma, apostrophe
      .replace(/\s+/g, ' ') // Normalize spaces
      .trim();
  }

  ngOnDestroy() {
    this.stopAll();
  }
}
