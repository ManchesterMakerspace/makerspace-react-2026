import * as React from "react";
import Typography from "@mui/material/Typography";
import logoInteriorUrl from "../../assets/LogoInterior.svg";
import logoOutlineUrl from "../../assets/LogoOutline.svg";

export const AppLoading: React.FC<{ isLoading: boolean }> = ({ isLoading }) => {
  if (!isLoading) return null;
  return <div role="status">
    <div className="loading-logo">
      <img className="makerspace-logo" src={logoInteriorUrl} width="200" height="200" alt="" />
      <img className="makerspace-logo" src={logoOutlineUrl} width="200" height="200" id="loading-logo-outline" alt="" />
    </div>
    <Typography align="center" variant="body1">Loading…</Typography>
  </div>;
};
