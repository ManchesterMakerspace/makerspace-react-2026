// @ts-nocheck
import { checkoutDestination } from "ui/auth/checkoutDestination";
import { bindGiftAccount, clearGift, scanRevision, scannedGift, subscribeToScans } from './giftScan';
import { clearLoginDestination, defaultLoginDestination, loginDestination, rememberLoginDestination } from "ui/auth/loginDestination";
import * as React from 'react';
import { useNavigate, useLocation} from 'react-router-dom';
import { useDispatch } from "react-redux";

import { sessionLoginUserAction } from "ui/auth/actions";
import { ConfirmationProvider } from "ui/common/ConfirmDialog";
import Header from "ui/common/Header";
import Footer from "ui/common/Footer";
import LoadingOverlay from 'ui/common/LoadingOverlay';
import { useAuthState } from "ui/reducer/hooks";
import PrivateRouting from 'app/PrivateRouting';
import PublicRouting from 'app/PublicRouting';
import { Routing } from 'app/constants';
import ErrorBoundary from 'ui/common/ErrorBoundary';
import { setupGlobalAuthInterceptor, setGlobalDispatch } from 'ui/common/globalAuthInterceptor';

const publicPaths = [Routing.Login, Routing.SignUp, Routing.PasswordReset, '/auth/callback'];

const App: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname, search, hash } = location;
  const checkoutReturn = checkoutDestination();
  const loginReturn = loginDestination();
  const dispatch = useDispatch();

  // Register global 401 interceptor once on mount
  React.useEffect(() => {
    setupGlobalAuthInterceptor(dispatch);
    setGlobalDispatch(dispatch);
  }, []);
  const { currentUser, currentUser: { id: currentUserId }, permissions, isRequesting, error, totpEnrollmentRequired } = useAuthState();
  const scan = React.useSyncExternalStore(subscribeToScans, scanRevision);
  React.useLayoutEffect(() => {
    bindGiftAccount(currentUserId);
    if (![Routing.SignUp, Routing.Login, Routing.GiftCertificates].includes(pathname) &&
        !totpEnrollmentRequired) clearGift();
  }, [currentUserId, pathname, totpEnrollmentRequired, scan]);
  const [attemptingLogin, setAttemptingLogin] = React.useState(true);
  const [loginAttempted, setLoginAttempted] = React.useState<boolean>();
  const [authSettled, setAuthSettled] = React.useState<boolean>();
  const { current: initialPath } = React.useRef(pathname);
  const { current: initialSearch } = React.useRef(search);
  const { current: initialHash } = React.useRef(hash);
  const initialDestinationRef = React.useRef(initialPath !== Routing.Root &&
    !publicPaths.some(path => initialPath.startsWith(path))
    ? initialPath + initialSearch + initialHash : null);

  // Attempt login on mount except when going to password reset
  React.useEffect(() => {
    if (initialPath !== Routing.PasswordReset) {
      dispatch(sessionLoginUserAction());
    }
  }, []);

  React.useEffect(() => {
    setLoginAttempted(true);
  }, []);

  // One owner for session, password, provider and TOTP post-login navigation.
  React.useEffect(() => {
    if (error || isRequesting || !loginAttempted) return;
    setAttemptingLogin(false);
    if (!currentUserId) {
      setAuthSettled(false);
      return;
    }
    // An explicit Home visit wins over an earlier landing, for every role.
    const homeDestination = pathname === Routing.Home ? pathname + search + hash : null;
    if (totpEnrollmentRequired) {
      rememberLoginDestination(scannedGift() !== undefined ? Routing.SignUp :
        homeDestination || loginReturn || initialDestinationRef.current);
      initialDestinationRef.current = null;
      setAuthSettled(true);
      navigate(`/members/${currentUserId}/settings/security`, { replace: true });
      return;
    }
    // The callback finishes its login handoff; signup owns its completion route.
    if (pathname === '/auth/callback') return;
    if (pathname.startsWith(Routing.SignUp)) {
      initialDestinationRef.current = null;
      setAuthSettled(true);
      return;
    }
    if (authSettled && pathname !== Routing.Login && pathname !== Routing.Root) return;
    if (checkoutReturn) {
      window.location.assign(checkoutReturn);
      return;
    }
    const destination = homeDestination || loginReturn || initialDestinationRef.current || defaultLoginDestination(currentUser);
    initialDestinationRef.current = null;
    clearLoginDestination();
    setAuthSettled(true);
    navigate(destination, { replace: true });
  }, [error, isRequesting, loginAttempted, currentUserId, totpEnrollmentRequired, authSettled, pathname, search, hash]);

  return (
    <ErrorBoundary>
      <ConfirmationProvider route={location.key}>
        <div className="root">
          <Header />
          {/* A same-tab rescan discards the old form and its pending confirmation. */}
          <main key={scan} style={{ padding: "0 12px", overflowWrap: "anywhere" }}>
            {attemptingLogin ?
              <LoadingOverlay id="body" />
              : (currentUserId
                  ? <PrivateRouting
                      permissions={permissions}
                      currentUserId={currentUserId}
                    />
                  : <PublicRouting />)
            }
          </main>
          <Footer />
        </div>
      </ConfirmationProvider>
    </ErrorBoundary>

  )
}

export default App;
