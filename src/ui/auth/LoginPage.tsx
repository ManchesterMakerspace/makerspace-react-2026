import * as React from 'react';
import { useNavigate } from 'react-router-dom';

import Grid from "@mui/material/Grid";
import Paper from '@mui/material/Paper';
import Button from '@mui/material/Button';
import BrandLogo from "ui/common/BrandLogo";

import LoginForm from "ui/auth/LoginForm";
import { Routing } from 'app/constants';


const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const goToRegister = React.useCallback(() => navigate(Routing.Root), []);
  return (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12, md: 6 }} sx={{ display: { xs: "none", sm: "block" } }}>
        <BrandLogo />
      </Grid>

      <Grid size={{ xs: 12, md: 6 }}>
        <Grid container justifyContent="center" spacing={3}>
          <Grid size={{ xs: 12 }}>
            <Paper sx={{ minWidth: 0, p: 2 }}>
              <LoginForm />
            </Paper>
          </Grid>
          <Grid size={{ xs: 12 }} container justifyContent="center" alignItems="center">
            <Button id="auth-toggle" variant="outlined" color="secondary" fullWidth onClick={goToRegister}>
              Register
            </Button>
          </Grid>
        </Grid>
      </Grid>
    </Grid>
  )
}

export default LoginPage;
