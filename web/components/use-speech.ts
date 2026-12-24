'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { sentences, speakable } from '@/lib/voice/audio';

/** Reads text aloud with the browser's own voice. Free, private, and it works offline in most browsers. */
export function useSpeech() {
  const [speaking, setSpeaking] = useState<string | null>(null);
  const turn = useRef(0);

  const stop = useCallback(() => {
    turn.current++;
    setSpeaking(null);
    window.speechSynthesis?.cancel();
  }, []);

  /** `key` says what is being read, so a page can show which one is playing. */
  const speak = useCallback((key: string, text: string) => {
    if (!window.speechSynthesis) return;
    stop();
    const mine = turn.current;
    const pieces = sentences(speakable(text));
    if (!pieces.length) return;
    setSpeaking(key);
    pieces.forEach((piece, i) => {
      const said = new SpeechSynthesisUtterance(piece);
      said.lang = 'en';
      const end = () => { if (mine === turn.current && i === pieces.length - 1) setSpeaking(null); };
      said.onend = end;
      said.onerror = end;
      window.speechSynthesis.speak(said);
    });
  }, [stop]);

  useEffect(() => stop, [stop]);
  return { speaking, speak, stop };
}
