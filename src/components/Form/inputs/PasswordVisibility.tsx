import * as React from 'react';
import IconButton from '@mui/material/IconButton';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';

export default function PasswordVisibility({ masked, onClick }: { masked: boolean; onClick: () => void }) {
  const label = masked ? 'Show password' : 'Hide password';
  return <IconButton type="button" edge="end" aria-label={label} title={label} onClick={onClick}>
    {masked ? <Visibility /> : <VisibilityOff />}
  </IconButton>;
}
