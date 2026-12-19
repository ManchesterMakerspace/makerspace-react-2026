import * as React from "react";
import Grid from "@mui/material/Grid";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { InvoiceOption } from "makerspace-ts-api-client";
import { PromotionCards } from './PromotionCards';
import { MembershipOptionCards, NoneOption } from './MembershipOptionCards';
import { PromotionsTable } from './PromotionsTable';
import { MembershipOptionsTable } from './MembershipOptionsTable';
import { useMembershipOptions } from 'hooks/useMembershipOptions';
import { actionLabel, invoiceOptionParam } from "./constants";
import { useSearchQuery, useSetSearchQuery } from "hooks/useSearchQuery";
import { MembershipOptionCard } from "./MembershipOptionCard";
 
interface Props {
  onSelect(option: InvoiceOption): void;
  shortForm?: boolean;
  showNoneOption?: boolean
}
export const MembershipOptions: React.FC<Props> = ({ onSelect, shortForm, showNoneOption = true }) => {
  const { defaultOption, normalOptions } = useMembershipOptions(showNoneOption);
  const theme = useTheme();
  const showTables = useMediaQuery(theme.breakpoints.up("md"));
  const { membershipOptionId } = useSearchQuery({ membershipOptionId: invoiceOptionParam });
  const setSearchQuery = useSetSearchQuery();

  // Plan links must resolve identically on cards and tables.
  React.useEffect(() => {
    if (shortForm || !membershipOptionId) return;
    const option = normalOptions.find(item => item.id === membershipOptionId || item.planId === membershipOptionId);
    if (option && option.id !== membershipOptionId) {
      setSearchQuery({ [invoiceOptionParam]: option.id });
    }
  }, [shortForm, membershipOptionId, normalOptions, setSearchQuery]);

  return (
    <Grid container spacing={3} justifyContent="center">
      {shortForm ? (
        <Grid size={{ xs: 12 }}>
          {defaultOption && (
            <MembershipOptionCard 
              key={defaultOption.id}
              option={defaultOption} 
              signUpButton={{ 
                onClick: onSelect,
                label: actionLabel, 
                color: "primary", 
                variant: "outlined"
              }}
            />
          )}
          <NoneOption onSelect={onSelect} />
        </Grid>
      ) : showTables ? (
        <Grid size={12}>
          <PromotionsTable onSelect={onSelect} />
          <MembershipOptionsTable showNoneOption={showNoneOption} onSelect={onSelect} />
        </Grid>
      ) : (
        <Grid size={12}>
          <PromotionCards onSelect={onSelect} />
          <MembershipOptionCards showNoneOption={showNoneOption} onSelect={onSelect} />
        </Grid>
      )}
    </Grid>
  )
}
