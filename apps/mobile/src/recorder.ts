import { useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { AudioQuality, IOSOutputFormat, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState, type RecordingOptions } from "expo-audio";
import { File } from "expo-file-system";
import type { Recording } from "@whatbook/shared/src/client";
import { discard } from "./photos";

const MAX_SECONDS = 120;
/** Enough for a voice, and small to send. */
const VOICE: RecordingOptions = {
  extension: ".m4a", sampleRate: 22050, numberOfChannels: 1, bitRate: 32000, isMeteringEnabled: true,
  android: { outputFormat: "mpeg4", audioEncoder: "aac" },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.HIGH, linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false },
  web: { mimeType: "audio/webm", bitsPerSecond: 32000 },
};
const read = async (uri: string): Promise<Recording> => (Platform.OS === "web"
  ? { data: await (await fetch(uri)).arrayBuffer(), type: "audio/webm" }
  : { data: await new File(uri).arrayBuffer(), type: "audio/mp4" });

/** Records one voice message. The microphone is on only between start and stop, and the file goes as soon as it is read. */
export function useRecorder({ onDone, onCut, onFail }: {
  onDone: (audio: Recording) => void;
  /** It ended by itself, for example because a call came in. */
  onCut: (audio: Recording) => void;
  onFail: () => void;
}) {
  const recorder = useAudioRecorder(VOICE);
  const state = useAudioRecorderState(recorder, 100);
  const [on, setOn] = useState(false);
  const busy = useRef(false);
  const active = useRef(false);
  const mounted = useRef(true);
  const file = useRef<string | null>(null);
  const started = useRef(0);
  const seconds = Math.floor(state.durationMillis / 1000);

  const drop = () => {
    if (file.current) discard([file.current]);
    file.current = null;
  };

  /** Rejects when there is no microphone or it is not allowed. */
  async function start() {
    if (busy.current || active.current) return;
    busy.current = true;
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) throw new Error("not allowed");
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      // They may have left while the phone was asking for permission.
      if (!mounted.current) return;
      recorder.record();
      file.current = recorder.uri;
      started.current = Date.now();
      active.current = true;
      setOn(true);
    } finally {
      busy.current = false;
    }
  }

  async function finish(then: "done" | "cut" | "drop") {
    if (!active.current) return;
    active.current = false;
    try {
      await recorder.stop();
      file.current = recorder.uri ?? file.current;
      const audio = then === "drop" || !file.current ? null : await read(file.current);
      if (!mounted.current) return;
      setOn(false);
      if (audio) (then === "done" ? onDone : onCut)(audio);
      else if (then !== "drop") onFail();
    } catch {
      if (!mounted.current) return;
      setOn(false);
      if (then !== "drop") onFail();
    } finally {
      drop();
      setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    }
  }
  const latest = useRef(finish);
  latest.current = finish;

  useEffect(() => {
    if (on && seconds >= MAX_SECONDS) void latest.current("done");
  }, [on, seconds]);
  // A call or another app takes the microphone away.
  useEffect(() => {
    if (on && !state.isRecording && Date.now() - started.current > 1500) void latest.current("cut");
  }, [on, state.isRecording]);
  useEffect(() => {
    mounted.current = true;
    const listener = AppState.addEventListener("change", (s) => s === "background" && void latest.current("cut"));
    return () => {
      mounted.current = false;
      listener.remove();
      // Leaving the screen throws the recording away; the recorder itself stops with the screen.
      if (active.current) setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      active.current = false;
      drop();
    };
  }, []);

  return {
    start,
    // The second tap of a double tap is not the end of a message.
    stop: () => void (Date.now() - started.current > 700 && latest.current("done")),
    cancel: () => latest.current("drop"),
    recording: on, seconds,
    /** How loud it is now, from 0 to 1, so the parent sees that they are being heard. */
    level: on ? Math.min(1, Math.max(0, ((state.metering ?? -50) + 50) / 45)) : 0,
  };
}
