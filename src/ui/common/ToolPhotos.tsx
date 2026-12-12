import React from "react";
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, Stack, Typography } from "@mui/material";
import type { ToolGallery } from "app/entities/toolCheckout";
import { addToolPhoto, loadToolPhoto, removeToolPhoto } from "api/toolCheckouts";
import { apiErrorMessage } from "ui/common/apiErrors";

type Props = { tool: ToolGallery; onChanged: () => void };
type Selection = { file: File; id: string };

function useImage(toolId: string, id?: string) {
  const [url, setUrl] = React.useState("");
  const [failed, setFailed] = React.useState(false);
  const [attempt, retry] = React.useReducer(n => n + 1, 0);
  React.useEffect(() => {
    setUrl("");
    setFailed(false);
    if (!id) return;
    const controller = new AbortController();
    let src: string;
    loadToolPhoto(toolId, id, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      src = URL.createObjectURL(blob);
      setUrl(src);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => {
      controller.abort();
      if (src) URL.revokeObjectURL(src);
    };
  }, [toolId, id, attempt]);
  return { url, failed, retry };
}

function Thumbnail({ tool, id, index, selected, onClick }: {
  tool: ToolGallery; id: string; index: number; selected?: string; onClick: () => void;
}) {
  const image = useImage(tool.id, selected === undefined ? id : undefined);
  const url = selected ?? image.url;
  return <Button aria-label={`Photo ${index + 1}`} aria-pressed={selected !== undefined}
    variant={selected !== undefined ? "contained" : "outlined"} onClick={onClick}
    sx={{ p: 0.5, minWidth: 56, minHeight: 56 }}>
    {url ? <img src={url} alt="" width={46} height={46} style={{ objectFit: "cover" }} /> : index + 1}
  </Button>;
}

function SelectedPhoto({ tool, image, index, onRefresh }: {
  tool: ToolGallery; image: ReturnType<typeof useImage>; index: number; onRefresh: () => void;
}) {
  const { url, failed, retry } = image;
  const [large, setLarge] = React.useState(false);
  if (failed) return <Alert severity="warning" action={<Button onClick={() => { retry(); onRefresh(); }}>Retry</Button>}>
    Photo unavailable.
  </Alert>;
  if (!url) return <CircularProgress size={26} aria-label="Loading photo" />;
  const alt = `${tool.name}, photo ${index + 1}`;
  return <>
    <Button onClick={() => setLarge(true)} aria-label={`Enlarge ${alt}`} sx={{ p: 0, width: "100%" }}>
      <img src={url} alt={alt} style={{ width: "100%", maxHeight: 360, objectFit: "contain" }} />
    </Button>
    <Dialog open={large} onClose={() => setLarge(false)} maxWidth="lg" aria-labelledby="photo-zoom-title">
      <DialogTitle id="photo-zoom-title">{alt}</DialogTitle>
      <DialogContent><img src={url} alt={alt} style={{ maxWidth: "100%", maxHeight: "70vh" }} /></DialogContent>
      <DialogActions><Button onClick={() => setLarge(false)}>Close</Button></DialogActions>
    </Dialog>
  </>;
}

export function ToolPhotos({ tool, onChanged }: Props) {
  const ids = tool.photoIds || [];
  const [current, select] = React.useState("");
  const index = Math.max(0, ids.indexOf(current));
  const id = ids[index];
  const image = useImage(tool.id, id);
  const [upload, setUpload] = React.useState<Selection>();
  const [preview, setPreview] = React.useState("");
  const [removing, setRemoving] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  React.useEffect(() => {
    if (!upload) return;
    const src = URL.createObjectURL(upload.file);
    setPreview(src);
    return () => URL.revokeObjectURL(src);
  }, [upload]);

  const choose = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setNotice(""); setError(""); setUpload(undefined);
    if (!["image/jpeg", "image/png"].includes(file.type) || !file.size || file.size > 10 * 1024 * 1024) {
      setError("Choose a JPEG or PNG up to 10 MiB.");
      return;
    }
    setUpload({ file, id: crypto.randomUUID() });
  };

  const save = async (removeId?: string) => {
    setBusy(true); setError(""); setNotice("");
    try {
      if (removeId) {
        await removeToolPhoto(tool.id, removeId);
        setNotice("Photo removed from the gallery.");
      } else if (upload) {
        select(await addToolPhoto(tool.id, upload.file, upload.id));
        setUpload(undefined); setNotice("Photo added.");
      }
      onChanged();
    } catch (e) {
      setError(apiErrorMessage(e.response?.data, "Could not save the change. Please retry."));
    } finally {
      setBusy(false); setRemoving("");
    }
  };

  return <Stack spacing={1.5} sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
    <Typography variant="h6" component="h3">{tool.name} photos</Typography>
    {id ? <>
      <SelectedPhoto key={id} tool={tool} image={image} index={index} onRefresh={onChanged} />
      {ids.length > 1 && <>
        <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", justifyContent: "center", alignItems: "center" }} spacing={1}>
          <Button onClick={() => select(ids[(index + ids.length - 1) % ids.length])}>Previous</Button>
          <Typography aria-live="polite">{index + 1} of {ids.length}</Typography>
          <Button onClick={() => select(ids[(index + 1) % ids.length])}>Next</Button>
        </Stack>
        <Stack direction="row" spacing={1} sx={{ overflowX: "auto", pb: 1 }}>
          {ids.slice(Math.max(0, index - 2), index + 3).map(photo =>
            <Thumbnail key={photo} tool={tool} id={photo} index={ids.indexOf(photo)}
              selected={id === photo ? image.url : undefined} onClick={() => select(photo)} />)}
        </Stack>
      </>}
    </> : <Typography color="text.secondary">No photos yet.</Typography>}
    {notice && <Alert severity="success">{notice}</Alert>}
    {error && <Alert severity="error">{error}</Alert>}
    {tool.canAddPhoto && <>
      <Typography variant="body2">Photos may appear on the public tool page. Leave people and private information out of the frame.</Typography>
      <Button component="label" variant="outlined" disabled={busy}>
        Choose photo
        <input type="file" accept="image/jpeg,image/png" aria-label="Choose photo"
          onChange={choose} disabled={busy} style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} />
      </Button>
      {upload && <>
        <Box component="img" src={preview} alt="Upload preview" sx={{ maxWidth: "100%", maxHeight: 240, objectFit: "contain" }} />
        <Button variant="contained" disabled={busy} onClick={() => save()}>Upload photo</Button>
        <Button disabled={busy} onClick={() => setUpload(undefined)}>Cancel</Button>
      </>}
    </>}
    {busy && <CircularProgress size={24} aria-label="Saving photo" />}
    {tool.canRemovePhoto && id && !upload &&
      <Button color="error" disabled={busy} onClick={() => setRemoving(id)}>Remove photo</Button>}
    <Dialog open={!!removing} onClose={() => !busy && setRemoving("")} aria-labelledby="photo-remove-title">
      <DialogTitle id="photo-remove-title">Remove this photo?</DialogTitle>
      <DialogContent>The Slack file will remain. Public copies may stay cached for up to seven days.</DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={() => setRemoving("")}>Cancel</Button>
        <Button disabled={busy} color="error" onClick={() => save(removing)}>Remove</Button>
      </DialogActions>
    </Dialog>
  </Stack>;
}

export function ToolPhotosButton(props: Props) {
  const [open, setOpen] = React.useState(false);
  return <>
    <Button variant="outlined" onClick={() => setOpen(true)}>Photos ({props.tool.photoIds?.length || 0})</Button>
    <Dialog open={open} fullWidth maxWidth="sm" onClose={() => setOpen(false)} aria-labelledby="gallery-title">
      <DialogTitle id="gallery-title">Tool gallery</DialogTitle>
      <DialogContent><ToolPhotos key={props.tool.id} {...props} /></DialogContent>
      <DialogActions><Button onClick={() => setOpen(false)}>Close</Button></DialogActions>
    </Dialog>
  </>;
}
