// @ts-nocheck
import * as React from "react";
import { useTheme } from "@mui/material/styles";
import { ActionMeta, OnChangeValue } from "react-select";
import AsyncSelect from "react-select/async";
import Creatable from "react-select/creatable";
import AsyncCreatable from "react-select/async-creatable";
import { AsyncProps } from "react-select/async";
import { CreatableProps } from "react-select/creatable";

import { formDialogClass } from "ui/common/FormModal";
import Form from "ui/common/Form";

export type SelectOption = { label: string, value: string, id?: string };

interface Props {
  name: string;
  createable?: boolean;
  getFormRef?: () => Form;
}

export type AsyncSelectProps<OptionType> = AsyncProps<OptionType, false> & Props;
export type CreateableSelectProps<OptionType> = CreatableProps<OptionType, false> & Props;
export type AsyncCreateableSelectProps<OptionType> = AsyncSelectProps<OptionType> & CreateableSelectProps<OptionType>;

function ModifiedSelect<OptionType>(props: any) {
  const { element: Element, getFormRef, name, ...rest } = props;

  const onChange = (option: OnChangeValue<OptionType, false>, action: ActionMeta<OptionType>) => {
    const form = getFormRef && getFormRef();
    if (form) {
      form.setValue(name, option);
      form.setError(name, undefined);
    }
    if (rest.onChange) rest.onChange(option, action);
  };

  const formDialog = document.getElementsByClassName(formDialogClass)[0];
  const { palette, shadows } = useTheme();
  const modifiedProps = {
    ...rest,
    "aria-label": rest["aria-label"] || rest.placeholder || name,
    theme: base => ({ ...base, colors: { ...base.colors,
      neutral0: palette.background.paper, neutral5: palette.action.disabledBackground,
      neutral10: palette.action.selected, neutral20: palette.text.secondary,
      neutral30: palette.text.primary, neutral40: palette.text.secondary,
      neutral50: palette.text.secondary, neutral60: palette.text.secondary,
      neutral70: palette.text.primary, neutral80: palette.text.primary, neutral90: palette.text.primary,
      primary: palette.primary.main, primary25: palette.action.hover,
      primary50: palette.action.selected, primary75: palette.action.focus,
      danger: palette.error.main, dangerLight: palette.action.hover,
    } }),
    styles: {
      menu: base => ({ ...base, backgroundColor: palette.background.elevated || palette.background.paper, boxShadow: shadows[4] }),
      option: (base, state) => ({ ...base, color: state.isDisabled ? palette.text.disabled
        : state.isSelected ? palette.primary.contrastText : palette.text.primary,
        outline: state.isFocused ? "2px solid " + palette.primary.main : undefined, outlineOffset: -2 }),
      ...rest.styles,
    },
    name,
    ...(formDialog && { menuPortalTarget: formDialog as HTMLElement }),
    onChange,
  };

  return <Element {...modifiedProps} />;
}

export function AsyncCreatableSelect<OptionType>(props: AsyncCreateableSelectProps<OptionType>): React.ReactElement {
  return <ModifiedSelect {...props} element={AsyncCreatable} />;
}

export function AsyncSelectFixed<OptionType>(props: AsyncSelectProps<OptionType>): React.ReactElement {
  return <ModifiedSelect {...props} element={AsyncSelect} />;
}

export function CreateableSelect<OptionType>(props: CreateableSelectProps<OptionType>): React.ReactElement {
  return <ModifiedSelect {...props} element={Creatable} />;
}

export default AsyncSelectFixed;
