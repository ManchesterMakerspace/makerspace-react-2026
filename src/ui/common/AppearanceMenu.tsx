import * as React from 'react';
import { IconButton, ListItemIcon, Menu, MenuItem, Tooltip } from '@mui/material';
import ContrastIcon from '@mui/icons-material/Contrast';
import CheckIcon from '@mui/icons-material/Check';
import { AppearanceContext } from 'app/Appearance';

export default function AppearanceMenu() {
  const { choice, choose } = React.useContext(AppearanceContext);
  const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
  return <>
    <Tooltip title="Appearance">
      <IconButton color="primary" id="appearance-button" aria-label="Appearance" aria-haspopup="menu"
        aria-controls={anchor ? 'appearance-menu' : undefined} aria-expanded={!!anchor}
        onClick={event => setAnchor(event.currentTarget)}>
        <ContrastIcon fontSize="large" />
      </IconButton>
    </Tooltip>
    <Menu id="appearance-menu" anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}
      slotProps={{ list: { 'aria-label': 'Appearance' } }}>
      {(['system', 'light', 'dark'] as const).map(value =>
        <MenuItem key={value} role="menuitemradio" selected={choice === value} aria-checked={choice === value}
          onClick={() => { choose(value); setAnchor(null); }}>
          <ListItemIcon>{choice === value && <CheckIcon fontSize="small" />}</ListItemIcon>
          {value[0].toUpperCase() + value.slice(1)}
        </MenuItem>)}
    </Menu>
  </>;
}
