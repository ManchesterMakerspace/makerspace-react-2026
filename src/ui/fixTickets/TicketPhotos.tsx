import * as React from 'react';
import { Alert, Box, Button, CircularProgress, Link, Stack, Typography } from '@mui/material';
import { FixTicketEvent, loadTicketPhoto, photoFailureReason, TicketPhoto, TicketPhotoError, uploadTicketPhoto } from 'api/fixTickets';
import { PhotoPicker, PhotoPreview, PhotoSelection, usePhoto, ZoomablePhoto } from 'ui/common/PhotoControls';

type Selection = PhotoSelection & { photoId?: string };

export function useTicketPhotos(open: boolean) {
  const [photos, setPhotos] = React.useState<Selection[]>([]);
  const [error, setError] = React.useState('');
  React.useEffect(() => {
    if (!open) { setPhotos([]); setError(''); }
  }, [open]);

  const upload = async () => {
    const staged: Selection[] = [];
    const failed: string[] = [];
    // Stage one image at a time. Keep the IDs if saving the ticket itself needs a retry.
    for (const [index, photo] of photos.entries()) {
      try {
        const photoId = photo.photoId || await uploadTicketPhoto(photo.file, photo.id);
        staged.push({ ...photo, photoId });
      } catch (error) {
        const detail = error instanceof TicketPhotoError ? error.message : 'The portal did not confirm the upload.';
        failed.push(`Photo ${index + 1} failed to upload. ${detail}`);
      }
    }
    const warning = failed.join(' ');
    setPhotos(staged);
    setError(warning && `${warning} Choose the failed photos again.`);
    return { ids: staged.map(photo => photo.photoId!), warning };
  };

  return { photos, setPhotos, error, setError, upload };
}

export function TicketPhotoPicker({ draft, disabled, centralSlack }: {
  draft: ReturnType<typeof useTicketPhotos>; disabled: boolean; centralSlack?: boolean;
}) {
  const { photos, setPhotos, error, setError } = draft;
  return <Stack spacing={1} sx={{ minWidth: 0 }}>
    <Typography variant="body2">Add up to 3 still JPEG or PNG photos, each up to 10 MiB and 25 megapixels.</Typography>
    <Typography variant="body2" color="text.secondary">
      {centralSlack !== false && 'People in the central Slack channel may see photos even if they cannot open this ticket. '}
      Leave out faces, name tags and private information.
    </Typography>
    <PhotoPicker multiple remaining={3 - photos.length} disabled={disabled} onChoose={(added, message) => {
      setError(message);
      setPhotos(current => [...current, ...added]);
    }} />
    {error && <Alert severity="warning">{error}</Alert>}
    {!!photos.length && <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1 }}>
      {photos.map(({ file, id }, i) => <Stack key={id} spacing={0.5}>
        <PhotoPreview file={file} alt={`Photo ${i + 1} preview`} compact />
        <Button disabled={disabled} onClick={() => { setPhotos(prev => prev.filter(photo => photo.id !== id)); setError(''); }}>
          Remove photo {i + 1}
        </Button>
      </Stack>)}
    </Box>}
  </Stack>;
}

function TicketThumbnail({ ticketId, photo, index }: { ticketId: string; photo: TicketPhoto; index: number }) {
  const { url, failed, retry } = usePhoto(loadTicketPhoto, ticketId, photo.status === 'ready' ? photo.id : undefined);
  const label = `Photo ${index + 1}`;
  if (photo.status === 'pending') return <Typography role="status">{label} is processing…</Typography>;
  if (photo.status === 'unavailable') return <Typography color="text.secondary">{label} is unavailable.</Typography>;
  if (photo.status === 'failed') return <Alert severity="warning" sx={{ overflowWrap: 'anywhere' }}>
    {label} failed to upload. {photo.failureReason && photoFailureReason(photo.failureReason)} The sender can resubmit it with Add note.
  </Alert>;
  if (failed) return <Alert severity="warning" action={<Button onClick={retry}>Retry</Button>}>{label} unavailable.</Alert>;
  return url ? <ZoomablePhoto url={url} alt={label} thumbnail /> : <CircularProgress size={24} aria-label={`Loading photo ${index + 1}`} />;
}

function slackFileLink(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && /^[a-z0-9-]+\.slack\.com$/.test(url.hostname) &&
      url.hostname !== 'files.slack.com' && url.pathname.startsWith('/files/') &&
      !url.port && !url.search && !url.hash && !url.username && !url.password;
  } catch { return false; }
}

export function TicketAttachments({ ticketId, event }: { ticketId: string; event?: FixTicketEvent }) {
  const links = event?.fileLinks?.filter(file => slackFileLink(file.url)) || [];
  if (!event?.photos?.length && !links.length) return null;
  return <Stack spacing={1} sx={{ mt: 1 }}>
    {!!event.photos?.length && <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      {event.photos.map((photo, index) => <TicketThumbnail key={photo.id} ticketId={ticketId} photo={photo} index={index} />)}
    </Stack>}
    {!!links.length && <Typography variant="body2" color="text.secondary">These files require Slack access.</Typography>}
    {links.map(file => <Link key={file.url} href={file.url} target="_blank" rel="noopener noreferrer">{file.label}</Link>)}
  </Stack>;
}

export function photoOnlyPendingOrFailed(event: FixTicketEvent) {
  return (event.kind === 'slack_photo' || (event.kind === 'note' && !event.note)) &&
    !!event.photos?.length && event.photos.every(p => p.status === 'pending' || p.status === 'failed');
}
