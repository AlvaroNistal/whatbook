import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Aperture, Images, X, Zap, ZapOff } from "lucide-react";
import { MAX_PHOTOS } from "@whatbook/shared";
import { readIsbns, type Area } from "../barcode";
import { useI18n } from "../i18n";
import { toJpeg } from "../photo";
import { Cover } from "./Cover";

/** A barcode already read. No title yet while it is being looked up; null if no catalogue has it. */
export interface Scanned { id: string; isbn: string; title: string | null | undefined; author: string | null; coverUrl: string | null }

interface Props {
  /** Without AI, only barcodes can be read. */
  canPhotograph: boolean;
  scanned: Scanned[];
  /** Called once for each new barcode while the camera stays open. */
  onIsbn: (isbn: string) => void;
  onPhotos: (photos: string[]) => void;
  /** Photos from the gallery, together with any just taken. */
  onFiles: (e: ChangeEvent<HTMLInputElement>, taken: string[]) => void;
  /** The camera is missing or not allowed. */
  onBlocked: () => void;
  onClose: () => void;
}
interface Shot { id: number; data: string }
/** Newer than the types the compiler knows. */
type Extras = { zoom?: { min: number; max: number }; torch?: boolean };

/** What is on screen: the picture fills the view, so its edges are cut off. */
function visible(v: HTMLVideoElement): Area {
  const scale = Math.max(v.clientWidth / v.videoWidth, v.clientHeight / v.videoHeight);
  const [width, height] = [Math.min(v.videoWidth, v.clientWidth / scale), Math.min(v.videoHeight, v.clientHeight / scale)];
  return { x: (v.videoWidth - width) / 2, y: (v.videoHeight - height) / 2, width, height };
}
const middle = (a: Area): Area => ({ x: a.x + a.width * 0.08, y: a.y + a.height * 0.25, width: a.width * 0.84, height: a.height * 0.5 });

/** Whatever has just landed on the shelf comes into view. */
const showNew = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest", inline: "end" });

/** One camera for everything: it notices barcodes on its own, and the shutter is there for covers and spines. Each book lands on the shelf below. */
export function CameraView({ canPhotograph, scanned, onIsbn, onPhotos, onFiles, onBlocked, onClose }: Props) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const [live, setLive] = useState(false);
  const [photos, setPhotos] = useState<Shot[]>([]);
  const [extras, setExtras] = useState<Extras>({});
  const [torch, setTorch] = useState(false);
  const [zoom, setZoom] = useState(1);
  /** Counts events, so that each one replays its short animation. */
  const [blink, setBlink] = useState(0);
  const [hits, setHits] = useState(0);
  const [failed, setFailed] = useState(false);
  const seen = useRef(new Set<string>());
  const shots = useRef(0);
  /** Goes up to open the camera again, after the phone has taken it away. */
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stream: MediaStream | undefined;
    let closed = false;
    if (!dialog.current!.open) dialog.current!.showModal();
    setLive(false);
    const again = () => document.visibilityState === "visible" && track.current?.readyState === "ended" && setAttempt((n) => n + 1);
    document.addEventListener("visibilitychange", again);
    (async () => {
      // As sharp as the phone offers: thin bars and small spines need it.
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } },
      });
      if (closed) return stream.getTracks().forEach((s) => s.stop());
      track.current = stream.getVideoTracks()[0];
      track.current.onended = again;
      setTorch(false);
      setZoom(1);
      setExtras((track.current.getCapabilities?.() ?? {}) as Extras);
      video.current!.srcObject = stream;
      await video.current!.play();
      setLive(true);
      // Also covers browsers with no camera support, where mediaDevices is undefined.
    })().catch(() => !closed && onBlocked());
    return () => {
      closed = true;
      document.removeEventListener("visibilitychange", again);
      stream?.getTracks().forEach((s) => s.stop());
    };
  }, [attempt]);

  /** Photos not read yet would be lost. */
  const mayClose = () => !photos.length || window.confirm(t.add.confirmClose(photos.length));

  const adjust = (setting: object) => track.current?.applyConstraints({ advanced: [setting] } as MediaTrackConstraints).catch(() => {});
  const changeZoom = (to: number) => {
    setZoom(to);
    adjust({ zoom: to });
  };
  const canZoom = (extras.zoom?.max ?? 1) >= 2 && (extras.zoom?.min ?? 1) <= 1;

  useEffect(() => {
    if (!live) return;
    let closed = false;
    let timer: ReturnType<typeof setTimeout>;
    let turn = 0;
    const look = async () => {
      const v = video.current;
      if (closed || !v) return;
      try {
        if (v.videoWidth && v.clientWidth) {
          const all = visible(v);
          // Mostly the middle, in full detail; now and then the whole view.
          const isbns = await readIsbns(v, turn++ % 3 === 2 ? all : middle(all), 1600);
          if (closed) return;
          for (const isbn of isbns) {
            if (seen.current.has(isbn)) continue;
            seen.current.add(isbn);
            setHits((n) => n + 1);
            navigator.vibrate?.(60);
            onIsbn(isbn);
          }
        }
        timer = setTimeout(look, 60);
      } catch (err) {
        // The reader itself did not start, so waiting will not help.
        console.warn("barcode reader:", err);
        if (!closed) setFailed(true);
      }
    };
    look();
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [live]);

  const shoot = () => {
    const v = video.current!;
    if (!v.videoWidth) return;
    try {
      const shot = { id: shots.current++, data: toJpeg(v, visible(v), 2048, 0.88) };
      // Two quick taps must not go over the limit.
      setPhotos((ps) => (ps.length < MAX_PHOTOS ? [...ps, shot] : ps));
    } catch {
      // Out of memory: nothing lands on the shelf, and the shutter can be pressed again.
      return;
    }
    setBlink((n) => n + 1);
  };

  const full = photos.length >= MAX_PHOTOS;
  const latest = scanned[0];
  const status = !live ? t.add.opening
    : photos.length ? t.add.taken(photos.length, MAX_PHOTOS)
    : latest ? (latest.title ? t.add.got(latest.title) : latest.title === null ? t.add.noDetails : t.add.lookingOne)
    : failed ? t.add.readerFailed
    : canPhotograph ? t.add.aim : t.add.aimBarcode;

  return (
    <dialog className="camera" ref={dialog} onClose={onClose} onCancel={(e) => { if (!mayClose()) e.preventDefault(); }} aria-label={t.add.camera}>
      <div className="cam-top">
        <button className="cam-round" onClick={() => mayClose() && onClose()} aria-label={t.add.close}><X size={22} aria-hidden="true" /></button>
        <p role="status">{status}</p>
      </div>

      <div className="cam-view">
        <video ref={video} playsInline muted autoPlay onPause={(e) => e.currentTarget.play().catch(() => {})} />
        {hits > 0 && <div key={`h${hits}`} className="cam-hit" aria-hidden="true" />}
        {blink > 0 && <div key={`b${blink}`} className="cam-blink" aria-hidden="true" />}
        <div className="cam-tools">
          {canZoom && live && <button onClick={() => changeZoom(zoom === 1 ? 2 : 1)} aria-pressed={zoom === 2} aria-label={t.add.zoom}>{zoom}×</button>}
          {extras.torch && (
            <button aria-pressed={torch} aria-label={t.add.torch} onClick={() => { setTorch(!torch); adjust({ torch: !torch }); }}>
              {torch ? <Zap size={18} aria-hidden="true" /> : <ZapOff size={18} aria-hidden="true" />}
            </button>
          )}
        </div>
      </div>

      <div className="cam-shelf" role="group" aria-label={t.add.shelf}>
        <div className="cam-row">
          {!scanned.length && !photos.length && <p>{t.add.shelfEmpty}</p>}
          {[...scanned].reverse().map((s) => (
            <div key={s.id} ref={showNew} className={`cam-item${s.title === undefined ? " waiting" : ""}`}>
              <Cover edition={{ title: s.title || s.isbn, coverUrl: s.coverUrl }} author={s.author} />
            </div>
          ))}
          {photos.map((p, i) => (
            <button key={p.id} ref={showNew} className="cam-item cam-photo" onClick={() => setPhotos((ps) => ps.filter((x) => x.id !== p.id))} aria-label={t.add.removePhoto(i + 1)}>
              <img src={p.data} alt="" /><span><X size={13} aria-hidden="true" /></span>
            </button>
          ))}
        </div>
      </div>

      <div className="cam-bar">
        <label className="button cam-gallery">
          <Images size={20} aria-hidden="true" /> {t.add.gallery}
          <input type="file" accept="image/*" multiple onChange={(e) => onFiles(e, photos.map((p) => p.data))} />
        </label>
        {canPhotograph ? (
          <button className="cam-shutter" onClick={shoot} disabled={!live || full} aria-label={t.add.shoot}>
            {/* One stretch of the ring for each photo that fits. */}
            <svg className="cam-ring" viewBox="0 0 100 100" aria-hidden="true">
              {Array.from({ length: MAX_PHOTOS }, (_, i) => (
                <circle key={i} className={i < photos.length ? "used" : ""} cx="50" cy="50" r="46" pathLength={MAX_PHOTOS * 10} strokeDasharray={`7 ${MAX_PHOTOS * 10 - 7}`} strokeDashoffset={-i * 10 - 1.5} />
              ))}
            </svg>
            <i><Aperture key={blink} className={blink ? "turn" : ""} size={38} strokeWidth={1.6} aria-hidden="true" /></i>
          </button>
        ) : <span />}
        {photos.length
          ? <button className="primary cam-done" onClick={() => onPhotos(photos.map((p) => p.data))}>{t.add.read(photos.length)}</button>
          : <button className="cam-done" onClick={onClose}>{t.add.finish}</button>}
      </div>
    </dialog>
  );
}
