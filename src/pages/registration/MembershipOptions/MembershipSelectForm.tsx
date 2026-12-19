import * as React from "react";
import Typography from "@mui/material/Typography";
import Grid from "@mui/material/Grid";

import { InvoiceOption } from "makerspace-ts-api-client";
import { discountParam, invoiceOptionParam, MembershipOptions } from '../MembershipOptions';
import { useSearchQuery, useSetSearchQuery } from "hooks/useSearchQuery";
import { useMembershipOptions } from "hooks/useMembershipOptions";
import { Form } from "components/Form/Form";
import { CartPreview } from "../SignUpWorkflow/CartPreview";

interface Props {
  onSubmit(invoiceOption: InvoiceOption, discountId?: string): void;
  showNoneOption?: boolean;
  children?: React.ReactNode;
}

export const MembershipSelectForm: React.FC<Props> = ({ onSubmit, showNoneOption, children }) => {
  const {
    invoiceOptionId: invoiceOptionIdParam,
    discountId: discountIdParam,
  } = useSearchQuery({
    invoiceOptionId: invoiceOptionParam,
    discountId: discountParam
  });

  const { allOptions, promotionOptions, defaultOption } = useMembershipOptions(true);

  const [invoiceOption, setInvoiceOption] = React.useState(allOptions.find(({ id }) => id === invoiceOptionIdParam));
  const setSearchQuery = useSetSearchQuery();
  const updateInvoiceOption = React.useCallback((newOpt: InvoiceOption) => {
    setSearchQuery({ [invoiceOptionParam]: newOpt.id });
    setInvoiceOption(newOpt);
  }, [setSearchQuery, setInvoiceOption]);

  React.useEffect(() => {
    setInvoiceOption(allOptions.find(({ id }) => id === invoiceOptionIdParam));
  }, [invoiceOptionIdParam, allOptions]);

  React.useEffect(() => {
    const firstSelection = promotionOptions[0] || defaultOption;
    !invoiceOptionIdParam && firstSelection && updateInvoiceOption(firstSelection);
  }, [defaultOption]);

  return (
    <Form
      id="membership-select-form"
      onSubmit={() => onSubmit(invoiceOption, discountIdParam)}
      hideFooter={true}
    >
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 8 }}>
          <Typography variant="body1">
            {invoiceOption ? "Confirm" : "Select"} your membership selection. If you have a discount code, please enter it now.
          </Typography>
          <MembershipOptions onSelect={updateInvoiceOption} showNoneOption={showNoneOption} />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <CartPreview />
        </Grid>
      </Grid>
      <>{children}</>
    </Form>
  );
};
