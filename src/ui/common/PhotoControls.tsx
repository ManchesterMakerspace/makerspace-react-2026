import React from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import generateUUID from "ui/utils/generateUUID";

export type PhotoSelection = { file: File; id: string };

// The server also verifies actual image format, frame count and dimensions.
export function PhotoPicker({ disabled, remaining = 1, multiple, onChoose }: {
  disabled: boolean; remaining?: number; multiple?: boolean;
  onChoose: (photos: PhotoSelection[], error: string) => void;
}) {
  const input = React.useRef<HTMLInputElement>(null);
  const label = multiple ? "Choose photos" : "Choose photo";
  const choose = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;
    if (files.length > remaining) {
      onChoose([], `Choose up to ${remaining} more ${remaining === 1 ? "photo" : "photos"}.`);
      return;
    }
    const photos: PhotoSelection[] = [];
    const invalid: number[] = [];
    files.forEach((file, index) => {
      if (!["image/jpeg", "image/png"].includes(file.type) || !file.size || file.size > 10 * 1024 * 1024) {
        invalid.push(index + 1);
      } else photos.push({ file, id: crypto.randomUUID?.() || generateUUID() });
    });
    onChoose(photos, invalid.length ? `Skipped selection ${invalid.join(", ")}. Choose a JPEG or PNG up to 10 MiB.` : "");
  };
  return <>
    <Button variant="outlined" disabled={disabled || !remaining} onClick={() => input.current?.click()}>{label}</Button>
    <input hidden ref={input} type="file" multiple={multiple} accept="image/jpeg,image/png" aria-label={label}
      onChange={choose} disabled={disabled || !remaining} />
  </>;
}

export function PhotoPreview({ file, alt = "Upload preview", compact }: { file: File; alt?: string; compact?: boolean }) {
  const [preview, setPreview] = React.useState("");
  React.useEffect(() => {
    const src = URL.createObjectURL(file);
    setPreview(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  return preview && <Box component="img" src={preview} alt={alt}
    sx={{ maxWidth: "100%", height: compact ? 100 : "auto", maxHeight: 240, objectFit: "contain" }} />;
}

export function usePhoto(load: (ownerId: string, photoId: string, signal: AbortSignal) => Promise<Blob>, ownerId: string, id?: string) {
  const [url, setUrl] = React.useState("");
  const [failed, setFailed] = React.useState(false);
  const [attempt, retry] = React.useReducer(n => n + 1, 0);
  React.useEffect(() => {
    setUrl("");
    setFailed(false);
    if (!id) return;
    const controller = new AbortController();
    let src: string;
    load(ownerId, id, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      src = URL.createObjectURL(blob);
      setUrl(src);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => {
      controller.abort();
      if (src) URL.revokeObjectURL(src);
    };
  }, [load, ownerId, id, attempt]);
  return { url, failed, retry };
}

export function ZoomablePhoto({ url, alt, thumbnail }: { url: string; alt: string; thumbnail?: boolean }) {
  const [large, setLarge] = React.useState(false);
  const title = React.useId();
  return <>
    <Button onClick={() => setLarge(true)} aria-label={`Enlarge ${alt}`}
      sx={{ p: 0, width: "100%", maxWidth: thumbnail ? 160 : undefined }}>
      <img src={url} alt={alt} style={{ width: "100%", maxHeight: thumbnail ? 124 : 360, objectFit: "contain" }} />
    </Button>
    <Dialog open={large} onClose={() => setLarge(false)} maxWidth="lg" aria-labelledby={title}>
      <DialogTitle id={title}>{alt}</DialogTitle>
      <DialogContent><img src={url} alt={alt} style={{ maxWidth: "100%", maxHeight: "70vh" }} /></DialogContent>
      <DialogActions><Button onClick={() => setLarge(false)}>Close</Button></DialogActions>
    </Dialog>
  </>;
}
