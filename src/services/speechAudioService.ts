import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

let playback = 0;
const useNativeSpeech = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('TextToSpeech');

export function isSpeechSynthesisAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeakingAudio(): void {
  playback++;
  if (useNativeSpeech) {
    void TextToSpeech.stop().catch(() => {});
  } else if (isSpeechSynthesisAvailable()) {
    window.speechSynthesis.cancel();
  }
}

export function playSpokenScript(
  text: string,
  options: {
    rate?: number;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  } = {}
): void {
  const token = ++playback;
  if (useNativeSpeech) {
    options.onStart?.();
    void TextToSpeech.speak({ text, lang: 'en-GB', rate: options.rate ?? 0.96 })
      .then(() => {
        if (token === playback) options.onEnd?.();
      })
      .catch(() => {
        if (token === playback) options.onError?.();
      });
    return;
  }
  if (!isSpeechSynthesisAvailable()) {
    options.onError?.();
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = options.rate ?? 0.96;
  utterance.pitch = 1.0;

  const voices = window.speechSynthesis.getVoices();
  const preferredVoice =
    voices.find((v) => /en-GB/i.test(v.lang)) ||
    voices.find((v) => /en-AU|en-US/i.test(v.lang)) ||
    voices.find((v) => v.lang.startsWith('en'));

  if (preferredVoice) {
    utterance.voice = preferredVoice;
  }

  utterance.onstart = () => {
    if (token === playback) options.onStart?.();
  };
  utterance.onend = () => {
    if (token === playback) options.onEnd?.();
  };
  utterance.onerror = (e) => {
    if (token !== playback) return;
    if (e.error === 'canceled' || e.error === 'interrupted') options.onEnd?.();
    else options.onError?.();
  };

  window.speechSynthesis.speak(utterance);
}
