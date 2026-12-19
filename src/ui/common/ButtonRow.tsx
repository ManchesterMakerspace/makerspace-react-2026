import * as React from "react";
import Stack from "@mui/material/Stack";
import Button, { ButtonProps } from "@mui/material/Button";
import kebabCase from "lodash-es/kebabCase";

export interface ActionButtonProps {
  color: ButtonProps["color"];
  variant: ButtonProps["variant"];
  disabled?: boolean;
  onClick: () => void;
  label: string;
  id?: string;
  style?: { [key: string]: string }
}


export const ActionButton: React.FC<ActionButtonProps> = (props) => (
  <Button
    id={props.id}
    style={props.style}
    color={props.color}
    variant={props.variant}
    disabled={props.disabled}
    onClick={props.onClick}
  >
    {props.label}
  </Button>
)

const ButtonRow: React.FC<{ actionButtons: ActionButtonProps[] }> = (props) => {
  return (
    <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap" }} spacing={1}>
      {Array.isArray(props.actionButtons) && props.actionButtons.map((action, index) => (
        <ActionButton {...action} key={`${kebabCase(action.label)}-${index}`} />
      ))}
    </Stack>
  )
}

export default ButtonRow;