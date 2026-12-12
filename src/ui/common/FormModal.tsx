import * as React from "react";
import Dialog from "@mui/material/Dialog";

import Form from "ui/common/Form";

interface FormModalProps {
  formRef?: (ref: Form) => Form | void;
  id: string;
  isOpen: boolean;
  title?: string;
  closeHandler?: () => void;
  cancelText?: string;
  onSubmit?: (form: Form) => void;
  submitText?: string;
  submitDisabled?: boolean;
  loading?: boolean;
  children?: React.ReactNode;
  error?: string;
  fullScreen?: boolean;
  style?: { [key: string]: string };
}



export const formDialogClass = "form-modal-dialog";

const FormModal = (props: FormModalProps) => {
  const { formRef, isOpen, id, loading, title, closeHandler, cancelText,
    submitText, onSubmit, children, error, style, fullScreen } = props;

  return (
    <Dialog
      aria-label={title ? undefined : id.replace(/[-_]/g, " ")}
      aria-labelledby={title ? `${id}-title` : undefined}
      className={formDialogClass}
      sx={{ "& .MuiDialog-paperScrollPaper": { overflow: "visible" } }}
      fullWidth={true}
      fullScreen={fullScreen}
      open={isOpen}
      onClose={closeHandler}
      scroll={"body"}
    >
      <Form
        ref={(ref) => { formRef?.(ref); }}
        id={id}
        title={title}
        onCancel={closeHandler}
        cancelText={cancelText}
        loading={loading}
        onSubmit={onSubmit}
        submitText={submitText}
        submitDisabled={props.submitDisabled}
        error={error}
        style={style}
      >
        {children}
      </Form>
    </Dialog>
  );
}

export default FormModal;
