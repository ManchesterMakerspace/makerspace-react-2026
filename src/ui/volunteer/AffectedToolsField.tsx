import * as React from 'react';
import { Checkbox, FormControl, IconButton, InputLabel, ListItemText, MenuItem, Select, Stack, Tooltip } from '@mui/material';
import HelpOutlineIcon from '@mui/icons-material/HelpOutlined';
import { toolAvailabilityLabel } from 'ui/common/ToolAvailability';

interface Choice {
  id: string;
  name: string;
  shopId: string;
  disabled?: boolean;
  outOfService?: boolean;
}

export const affectedToolOptions = (tools: Choice[], shopId?: string) =>
  tools.filter(tool => shopId && tool.shopId === shopId && !tool.disabled);

const help = 'Affected tools are impacted by this task and show the bounty on the public tour. ' +
  'Prerequisites are checkouts needed to claim it. A tool can be in both lists.';

export default function AffectedToolsField({ tools, shopId, value, onChange }: {
  tools: Choice[];
  shopId?: string;
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const labelId = React.useId();
  const options = affectedToolOptions(tools, shopId);
  return <Stack direction="row" sx={{ alignItems: 'center' }} spacing={0.5}>
    <FormControl fullWidth disabled={!shopId} sx={{ minWidth: 0 }}>
      <InputLabel id={labelId}>Tool affected (optional)</InputLabel>
      <Select multiple labelId={labelId} label="Tool affected (optional)" value={value}
        onChange={event => onChange(typeof event.target.value === 'string'
          ? event.target.value.split(',') : event.target.value)}
        sx={{ '& .MuiSelect-select': { whiteSpace: 'normal', overflowWrap: 'anywhere' } }}
        renderValue={ids => options.filter(tool => ids.includes(tool.id)).map(toolAvailabilityLabel).join(', ')}>
        {!options.length && <MenuItem disabled>No available tools in this shop</MenuItem>}
        {options.map(tool => <MenuItem key={tool.id} value={tool.id}>
          <Checkbox checked={value.includes(tool.id)} tabIndex={-1} />
          <ListItemText primary={toolAvailabilityLabel(tool)} />
        </MenuItem>)}
      </Select>
    </FormControl>
    <Tooltip describeChild title={help}>
      <IconButton aria-label="About affected tools and prerequisites"><HelpOutlineIcon /></IconButton>
    </Tooltip>
  </Stack>;
}
