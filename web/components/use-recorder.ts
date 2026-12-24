'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FORMATS, MAX_SECONDS } from '@/lib/voice/audio';

const PROBLEMS: Record<string, string> = {
  NotAllowedError: 'The microphone is blocked. Allow it in your browser’s address bar, then try again.',
  NotFoundError: 'No microphone was found. You can type instead.',
  NotReadableError: 'Another app is using the microphone. Close it, then try again.',
};

const QUIET = 0.006; // about -44 dB: far below quiet speech, above a muted microphone

/**
 * Watches how loud a microphone gets. The function it returns stops watching and says whether there was any sound.
 * Speech recognition can't tell: it turns silence into made-up words. If the level can't be read, sound is assumed.
 */
function watchLevel(stream: MediaStream): () => boolean {
  let loudest = 0;
  let looks = 0;
  try {
    const context = new AudioContext();
    const meter = context.createAnalyser();
    meter.fftSize = 4096; // each look covers more than the time between looks
    context.createMediaStreamSource(stream).connect(meter);
    const samples = new Float32Array(meter.fftSize);
    const look = () => {
      if (context.state !== 'running') return;
      meter.getFloatTimeDomainData(samples);
      loudest = Math.max(loudest, Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length));
      looks++;
    };
    const timer = setInterval(look, 50);
    return () => {
      look();
      clearInterval(timer);
      void context.close();
      return looks === 0 || loudest > QUIET;
    };
  } catch {
    return () => true;
  }
}

/** Records up to a minute from the microphone. The microphone is released as soon as recording stops. */
export function useRecorder(onRecorded: (audio: Blob) => void) {
  const [state, setState] = useState<'idle' | 'starting' | 'recording'>('idle');
  const [problem, setProblem] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);
  const wanted = useRef(false); // still wanted once permission is given?
  const send = useRef(onRecorded);
  useEffect(() => { send.current = onRecorded; });

  const stop = useCallback(() => {
    wanted.current = false;
    if (recorder.current?.state === 'recording') recorder.current.stop();
  }, []);

  const start = useCallback(async () => {
    if (wanted.current) return;
    wanted.current = true;
    setProblem('');
    setState('starting');
    const release = (stream: MediaStream) => stream.getTracks().forEach((t) => t.stop());
    try {
      if (!navigator.mediaDevices || !window.MediaRecorder) throw Object.assign(new Error(), { name: 'NotFoundError' });
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      if (!wanted.current) {
        release(stream);
        setState('idle');
        return;
      }
      const format = FORMATS.find((f) => MediaRecorder.isTypeSupported(f.mime));
      const chunks: Blob[] = [];
      const made = new MediaRecorder(stream, { ...(format && { mimeType: format.mime }), audioBitsPerSecond: 32_000 });
      const limit = setTimeout(stop, MAX_SECONDS * 1000);
      const hadSound = watchLevel(stream);
      made.ondataavailable = (e) => chunks.push(e.data);
      made.onstop = () => {
        clearTimeout(limit);
        const heard = hadSound();
        release(stream);
        wanted.current = false;
        setState('idle');
        if (recorder.current === made) {
          if (heard) send.current(new Blob(chunks, { type: format?.mime ?? made.mimeType }));
          else setProblem('Nothing was heard. Check that your microphone isn’t muted, then try again.');
        }
        recorder.current = null;
      };
      recorder.current = made;
      made.start();
      setState('recording');
    } catch (error) {
      wanted.current = false;
      setState('idle');
      setProblem(PROBLEMS[(error as Error).name] ?? 'Recording didn’t start. You can type instead.');
    }
  }, [stop]);

  // Leaving the page throws the recording away
  useEffect(() => () => {
    wanted.current = false;
    const current = recorder.current;
    recorder.current = null;
    if (current?.state === 'recording') current.stop();
  }, []);

  return { state, problem, start, stop };
}
