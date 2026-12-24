import { useEffect, useRef, useState } from "react";

const MAX_SECONDS = 120;
/** The first one the browser supports; older iPhones only record MP4. */
const TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"];

/** Records one voice message. The microphone is on only between start and stop. */
export function useRecorder(onDone: (audio: Blob) => void) {
  const [seconds, setSeconds] = useState<number | null>(null);
  /** How loud it is now, from 0 to 1, so the parent sees that they are being heard. */
  const [level, setLevel] = useState(0);
  const active = useRef<{ stop: (keep: boolean) => void } | null>(null);

  /** Rejects when there is no microphone or it is not allowed. */
  async function start() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32_000 });
    const chunks: Blob[] = [];
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const started = Date.now();
    let keep = true;

    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(samples);
      setLevel(Math.min(1, samples.reduce((max, v) => Math.max(max, Math.abs(v - 128)), 0) / 50));
      const elapsed = Math.floor((Date.now() - started) / 1000);
      setSeconds(elapsed);
      if (elapsed >= MAX_SECONDS) active.current?.stop(true);
    }, 100);

    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = () => {
      clearInterval(timer);
      stream.getTracks().forEach((track) => track.stop());
      context.close();
      if (!keep) return;
      setSeconds(null);
      setLevel(0);
      onDone(new Blob(chunks, { type: recorder.mimeType.split(";")[0] }));
    };
    active.current = {
      stop: (wanted) => {
        keep = wanted;
        active.current = null;
        if (recorder.state !== "inactive") recorder.stop();
      },
    };
    recorder.start();
    setSeconds(0);
  }

  // Leaving the screen throws the recording away.
  useEffect(() => () => active.current?.stop(false), []);

  return { start, stop: () => active.current?.stop(true), seconds, level };
}
