import * as React from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from "@mui/material";

type Confirm = (message: string, title?: string, confirmText?: string) => Promise<boolean>;
type Request = { owner: string; message: string; title: string; confirmText: string; finish: (accepted: boolean) => void };

// A detached form or an unmounted dialog must never authorize the action.
type Controller = {
  open: (owner: string, ...args: Parameters<Confirm>) => Promise<boolean>;
  cancel: (owner: string) => void;
};
const Context = React.createContext<Controller>({ open: async () => false, cancel: () => {} });

export function useConfirmation(): Confirm {
  const controller = React.useContext(Context);
  const owner = React.useId();
  React.useLayoutEffect(() => () => controller.cancel(owner), [controller, owner]);
  return React.useCallback((...args) => controller.open(owner, ...args), [controller, owner]);
}

export function ConfirmationProvider({ children, route }: React.PropsWithChildren<{ route?: string }>) {
  const [request, setRequest] = React.useState<Request>();
  const pending = React.useRef<Request | undefined>(undefined);
  const settle = React.useCallback((accepted: boolean) => {
    pending.current?.finish(accepted);
    pending.current = undefined;
    setRequest(undefined);
  }, []);
  React.useLayoutEffect(() => {
    if (pending.current) settle(false);
  }, [route, settle]);
  React.useLayoutEffect(() => () => { pending.current?.finish(false); }, []);
  const controller = React.useMemo<Controller>(() => ({
    open: (owner, message, title = "Confirm action", confirmText = "Confirm") =>
      new Promise<boolean>(finish => {
        if (pending.current) return finish(false);
        pending.current = { owner, message, title, confirmText, finish };
        setRequest(pending.current);
      }),
    cancel: owner => {
      if (pending.current?.owner === owner) settle(false);
    },
  }), [settle]);

  return <Context.Provider value={controller}>
    {children}
    {request && <Dialog open onClose={() => settle(false)} aria-labelledby="confirm-title"
      aria-describedby="confirm-message" slotProps={{ paper: { role: "alertdialog" } }} fullWidth maxWidth="xs">
      <DialogTitle id="confirm-title">{request.title}</DialogTitle>
      <DialogContent>
        <DialogContentText id="confirm-message" sx={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>
          {request.message}
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button id="confirm-accept" variant="contained" color="error" onClick={() => settle(true)}>{request.confirmText}</Button>
        <Button id="confirm-cancel" autoFocus variant="outlined" onClick={() => settle(false)}>Cancel</Button>
      </DialogActions>
    </Dialog>}
  </Context.Provider>;
}
