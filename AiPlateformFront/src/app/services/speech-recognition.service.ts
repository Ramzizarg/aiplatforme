import { Injectable, NgZone } from '@angular/core';

/** Minimal typing — DOM Speech API not in this project's `types` list. */
type SpeechRecCtor = new () => {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((ev: { resultIndex: number; results: { length: number; [i: number]: { isFinal: boolean; [j: number]: { transcript: string } } } }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

/**
 * Web Speech API (SpeechRecognition). Works best in Chrome / Edge; Safari uses webkit prefix.
 * Requires HTTPS (or localhost). Uses maxAlternatives: 1 for speed.
 */
@Injectable({ providedIn: 'root' })
export class SpeechRecognitionService {
  private recognition: InstanceType<SpeechRecCtor> | null = null;
  private baseText = '';
  private finalBuffer = '';

  constructor(private zone: NgZone) {}

  isSupported(): boolean {
    if (typeof window === 'undefined') {
      return false;
    }
    const w = window as unknown as { SpeechRecognition?: SpeechRecCtor; webkitSpeechRecognition?: SpeechRecCtor };
    return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
  }

  isActive(): boolean {
    return this.recognition != null;
  }

  stop(): void {
    if (!this.recognition) {
      return;
    }
    try {
      this.recognition.stop();
    } catch {
      /* */
    }
  }

  abort(): void {
    if (!this.recognition) {
      return;
    }
    try {
      this.recognition.abort();
    } catch {
      /* */
    }
    this.recognition = null;
    this.finalBuffer = '';
  }

  start(options: {
    lang: string;
    baseText: string;
    onUpdate: (text: string) => void;
    onEnd: () => void;
    onError: (code: string) => void;
  }): void {
    this.abort();
    this.baseText = options.baseText;
    this.finalBuffer = '';

    const w = window as unknown as { SpeechRecognition?: SpeechRecCtor; webkitSpeechRecognition?: SpeechRecCtor };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      this.zone.run(() => options.onError('unsupported'));
      return;
    }

    const r = new SR();
    r.lang = options.lang;
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;

    r.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const piece = res[0]?.transcript ?? '';
        if (res.isFinal) {
          this.finalBuffer += piece;
        } else {
          interim += piece;
        }
      }
      const tail = this.finalBuffer + interim;
      const needsSpace =
        this.baseText.length > 0 &&
        tail.length > 0 &&
        !/\s$/.test(this.baseText) &&
        !/^\s/.test(tail);
      const sep = needsSpace ? ' ' : '';
      const full = this.baseText + sep + tail;
      this.zone.run(() => options.onUpdate(full));
    };

    r.onerror = (event) => {
      const code = event.error || 'unknown';
      if (code === 'aborted' || code === 'no-speech') {
        return;
      }
      this.zone.run(() => options.onError(code));
    };

    r.onend = () => {
      this.recognition = null;
      this.finalBuffer = '';
      this.zone.run(() => options.onEnd());
    };

    this.recognition = r;
    try {
      r.start();
    } catch {
      this.recognition = null;
      this.zone.run(() => options.onError('start-failed'));
    }
  }
}
