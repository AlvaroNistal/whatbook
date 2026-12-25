import { useEffect, useRef, useState } from "react";

const MAX_SECONDS = 120;
/** The first one the browser supports; older iPhones only record MP4. */
const TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"];

const release = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop());

/** Records one voice message. The microphone is on only between start and stop. */
export function useRecorder(onDone: (audio: Blob) => void) {
  const [seconds, setSeconds] = useState<number | null>(null);
  /** How loud it is now, from 0 to 1, so the parent sees that they are being heard. */
  const [level, setLevel] = useState(0);
  const active = useRef<{ stop: (keep: boolean) => void } | null>(null);
  const mounted = useRef(true);
  const starting = useRef(false);

  /** Rejects when there is no microphone or it is not allowed. */
  async function start() {
    if (starting.current || active.current) return;
    starting.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      try {
        // They may have left while the browser was asking for permission.
        if (mounted.current) record(stream);
        else release(stream);
      } catch (err) {
        release(stream);
        throw err;
      }
    } finally {
      starting.current = false;
    }
  }

  function record(stream: MediaStream) {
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
      // It may also end by itself, for example when a call comes in.
      active.current = null;
      clearInterval(timer);
      release(stream);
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
    // Safari starts it paused when permission was asked for in between.
    context.resume?.().catch(() => {});
    setSeconds(0);
  }

  // Leaving the screen throws the recording away.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      active.current?.stop(false);
    };
  }, []);

  // The second tap of a double tap is not the end of a message.
  return { start, stop: () => seconds && active.current?.stop(true), seconds, level };
}
