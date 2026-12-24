import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { MAX_PHOTOS } from "@whatbook/shared";
import { createIsbnReader } from "../barcode";
import { useI18n } from "../i18n";
import { toJpeg } from "../photo";

interface Props {
  mode: "barcodes" | "covers";
  /** Called once for each new barcode while the camera stays open. */
  onIsbn: (isbn: string) => void;
  onPhotos: (photos: string[]) => void;
  /** The camera is missing or not allowed. */
  onBlocked: () => void;
  onClose: () => void;
}

/** A camera that stays open for many books in a row. */
export function CameraView({ mode, onIsbn, onPhotos, onBlocked, onClose }: Props) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [live, setLive] = useState(false);
  const [found, setFound] = useState<string[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);

  useEffect(() => {
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;
    let closed = false;
    dialog.current!.showModal();

    async function start() {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      if (closed) return stream.getTracks().forEach((track) => track.stop());
      const v = video.current!;
      v.srcObject = stream;
      await v.play();
      setLive(true);
      if (mode !== "barcodes") return;

      const read = await createIsbnReader();
      const seen = new Set<string>();
      let sideways = false;
      const look = () => {
        if (closed) return;
        const isbn = v.videoWidth ? read(v, v.videoWidth, v.videoHeight, 1000, sideways) : null;
        sideways = !sideways;
        if (isbn && !seen.has(isbn)) {
          seen.add(isbn);
          setFound([...seen]);
          navigator.vibrate?.(60);
          onIsbn(isbn);
        }
        timer = setTimeout(look, 120);
      };
      look();
    }
    // Also covers browsers with no camera support, where mediaDevices is undefined.
    start().catch(() => !closed && onBlocked());

    return () => {
      closed = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const shoot = () => {
    const v = video.current!;
    setPhotos((ps) => [...ps, toJpeg(v, v.videoWidth, v.videoHeight, 1600)]);
  };

  return (
    <dialog className="camera" ref={dialog} onClose={onClose} aria-label={mode === "barcodes" ? t.add.barcodes : t.add.covers}>
      <video ref={video} playsInline muted />
      <button className="camera-close" onClick={onClose} aria-label={t.add.close}><X size={24} aria-hidden="true" /></button>
      <div className="camera-bar">
        <p role="status">
          {!live ? t.add.opening
            : mode === "barcodes" ? (found.length ? t.add.scanned(found.length) : t.add.aim)
            : photos.length ? t.add.taken(photos.length, MAX_PHOTOS) : t.add.aimCovers(MAX_PHOTOS)}
        </p>
        {mode === "covers" && (
          <>
            {photos.length > 0 && (
              <div className="shots">{photos.map((p, i) => (
                <button key={i} onClick={() => setPhotos((ps) => ps.filter((_, j) => j !== i))} aria-label={t.add.removePhoto(i + 1)}>
                  <img src={p} alt="" /><X size={14} aria-hidden="true" />
                </button>
              ))}</div>
            )}
            <div className="actions">
              <button onClick={shoot} disabled={!live || photos.length >= MAX_PHOTOS}>{t.add.shoot}</button>
              <button className="primary" onClick={() => onPhotos(photos)} disabled={!photos.length}>{t.add.read(photos.length)}</button>
            </div>
          </>
        )}
        {mode === "barcodes" && <button className="primary" onClick={onClose}>{t.add.finish}</button>}
      </div>
    </dialog>
  );
}
