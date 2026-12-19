import * as React from 'react';
import Chip from '@mui/material/Chip';
import { isSafeWebUrl } from 'ui/utils/isSafeWebUrl';

export default function CheckoutTrainingPlanLink({ url }: { url?: string | null }) {
  if (!isSafeWebUrl(url)) return null;
  return <Chip component="a" clickable size="small" variant="outlined" label="Checkout training plan"
    href={url} target="_blank" rel="noopener noreferrer" sx={{ m: 0.5, maxWidth: '100%' }} />;
}
