import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { cognitoAuth } from '../lib/authClient';

type AuthScreen = 'sign-in' | 'sign-up' | 'confirm-email' | 'forgot-password' | 'reset-password';

export default function AuthFlowPage({ initialScreen = 'sign-in' }: { initialScreen?: 'sign-in' | 'sign-up' }) {
  const [screen, setScreen] = useState<AuthScreen>(initialScreen);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const { mode, refresh, enterLocalDevelopment } = useAuth();

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'That authentication request could not be completed. Please try again.'); }
    finally { setBusy(false); }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (screen === 'sign-in') void run(async () => {
      const result = await cognitoAuth.signIn({ username: email.trim(), password });
      if (result.nextStep.signInStep === 'DONE') {
        await refresh();
        const requestedPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
        navigate(requestedPath || '/app', { replace: true });
      } else if (result.nextStep.signInStep === 'CONFIRM_SIGN_UP') {
        setScreen('confirm-email');
        setNotice('Confirm your email address to finish creating your account.');
      } else {
        setError(`Cognito requested an additional sign-in step (${result.nextStep.signInStep}). This app client is configured for email and password sign-in.`);
      }
    });

    if (screen === 'sign-up') void run(async () => {
      const result = await cognitoAuth.signUp({ username: email.trim(), password, options: { userAttributes: { email: email.trim(), name: name.trim() } } });
      if (result.nextStep.signUpStep === 'CONFIRM_SIGN_UP') {
        setScreen('confirm-email');
        setNotice(`A verification code was sent to ${result.nextStep.codeDeliveryDetails?.destination || email}.`);
      } else if (result.nextStep.signUpStep === 'DONE') {
        setScreen('sign-in');
        setNotice('Your account is ready. Sign in to continue.');
      } else {
        setError('Cognito returned a sign-up step this app does not support.');
      }
    });

    if (screen === 'confirm-email') void run(async () => {
      await cognitoAuth.confirmSignUp({ username: email.trim(), confirmationCode: code.trim() });
      setScreen('sign-in');
      setNotice('Email confirmed. Sign in to open your Frostline workspace.');
    });

    if (screen === 'forgot-password') void run(async () => {
      const result = await cognitoAuth.resetPassword({ username: email.trim() });
      if (result.nextStep.resetPasswordStep === 'CONFIRM_RESET_PASSWORD_WITH_CODE') {
        setScreen('reset-password');
        setNotice(`A password reset code was sent to ${result.nextStep.codeDeliveryDetails?.destination || email}.`);
      } else {
        setNotice('Cognito accepted the password reset request. Follow the next step provided by your user pool.');
      }
    });

    if (screen === 'reset-password') void run(async () => {
      await cognitoAuth.confirmResetPassword({ username: email.trim(), confirmationCode: code.trim(), newPassword: password });
      setScreen('sign-in');
      setPassword('');
      setCode('');
      setNotice('Password reset. Sign in with your new password.');
    });
  };

  const devContinue = () => {
    enterLocalDevelopment();
    navigate('/app', { replace: true });
  };

  const title: Record<AuthScreen, string> = {
    'sign-in': 'Welcome back.', 'sign-up': 'Create your account.', 'confirm-email': 'Check your email.',
    'forgot-password': 'Reset your password.', 'reset-password': 'Choose a new password.',
  };

  return <main className="auth-page">
    <section className="auth-story"><Link className="brand auth-brand" to="/"><span className="brand-mark">f<span>✳</span></span><span>frostline<span className="brand-ai">AI</span></span></Link>
      <div className="auth-story-copy"><div className="landing-eyebrow"><span /> WINTER MOBILITY, WITH MORE CERTAINTY</div><h1>Get home with a clearer picture.</h1><p>Your journey details stay connected to the account you choose. Frostline never needs your password outside the identity provider.</p><div className="auth-privacy-note"><span>◇</span><div><strong>Private account access</strong><small>Passwords are handled by Amazon Cognito when configured. Local development mode is explicitly labelled and is not real authentication.</small></div></div></div>
      <small className="auth-story-foot">Intelligent Winter Mobility and Safety Network</small>
    </section>
    <section className="auth-form-side"><div className="auth-form-wrap">
      <Link className="auth-back-link" to="/">← Frostline home</Link>
      <div className="auth-form-heading"><div className="section-kicker">{mode === 'cognito' ? 'SECURE ACCOUNT ACCESS' : mode === 'development' ? 'LOCAL DEVELOPMENT' : 'AUTHENTICATION SETUP'}</div><h2>{title[screen]}</h2><p>{screen === 'sign-in' ? 'Sign in to plan and review your journey.' : screen === 'sign-up' ? 'Only your name and email are required.' : screen === 'confirm-email' ? 'Enter the verification code sent by Cognito.' : screen === 'forgot-password' ? 'We’ll ask Cognito to send a password reset code.' : 'Enter the code and choose a new password.'}</p></div>

      {mode === 'unconfigured' && <div className="auth-system-state" role="status"><strong>Authentication isn’t configured.</strong><p>Set `VITE_AUTH_MODE=development` for an explicitly labelled local demo, or configure a Cognito User Pool ID and app client ID. No sign-in will be simulated by default.</p><Link to="/">Return to Frostline home</Link></div>}
      {mode === 'development' && <div className="auth-dev-panel"><span className="demo-badge">DEVELOPMENT MODE · NOT AUTHENTICATED WITH COGNITO</span><p>Continue with a local-only demo identity. No password is collected or stored. This mode must not be used as production authentication.</p><button className="primary-button auth-submit" disabled={busy} onClick={devContinue}>Continue as local development user <span>→</span></button><small>Backend accepts this local identity only when `AUTH_MODE=development` is set.</small><button className="auth-text-button" onClick={() => navigate('/')}>Back to public page</button></div>}

      {mode === 'cognito' && <>
        {notice && <div className="auth-notice" role="status">{notice}</div>}
        {error && <div className="inline-error" role="alert"><span>!</span><p>{error}</p></div>}
        <form className="auth-form" onSubmit={handleSubmit}>
          {screen === 'sign-up' && <label className="field-label">Full name<input autoComplete="name" required maxLength={100} value={name} onChange={event => setName(event.target.value)} /></label>}
          {screen !== 'reset-password' && <label className="field-label">Email address<input autoComplete="email" required type="email" value={email} onChange={event => setEmail(event.target.value)} /></label>}
          {screen === 'confirm-email' && <label className="field-label">Email verification code<input required inputMode="numeric" autoComplete="one-time-code" value={code} onChange={event => setCode(event.target.value)} /></label>}
          {screen === 'reset-password' && <><label className="field-label">Verification code<input required inputMode="numeric" autoComplete="one-time-code" value={code} onChange={event => setCode(event.target.value)} /></label><label className="field-label">New password<input required type="password" autoComplete="new-password" minLength={10} value={password} onChange={event => setPassword(event.target.value)} /></label></>}
          {(screen === 'sign-in' || screen === 'sign-up') && <label className="field-label">Password<input required type="password" autoComplete={screen === 'sign-up' ? 'new-password' : 'current-password'} minLength={screen === 'sign-up' ? 10 : undefined} value={password} onChange={event => setPassword(event.target.value)} /></label>}
          <button className="primary-button auth-submit" disabled={busy}>{busy && <span className="loading-spinner small-spinner" />}{busy ? 'Please wait…' : screen === 'sign-in' ? 'Sign in' : screen === 'sign-up' ? 'Create account' : screen === 'confirm-email' ? 'Verify email' : screen === 'forgot-password' ? 'Send reset code' : 'Reset password'}<span>→</span></button>
        </form>
        <div className="auth-form-links">
          {screen === 'sign-in' && <><button onClick={() => { setError(''); setNotice(''); setScreen('forgot-password'); }}>Forgot password?</button><span>New to Frostline? <button onClick={() => { setError(''); setNotice(''); setScreen('sign-up'); }}>Create an account</button></span></>}
          {screen === 'sign-up' && <span>Already registered? <button onClick={() => setScreen('sign-in')}>Sign in</button></span>}
          {screen === 'confirm-email' && <><button onClick={() => void run(async () => { const result = await cognitoAuth.resendSignUpCode({ username: email.trim() }); setNotice(`A new code was sent to ${result.destination}.`); })}>Resend code</button><button onClick={() => setScreen('sign-in')}>Back to sign in</button></>}
          {(screen === 'forgot-password' || screen === 'reset-password') && <button onClick={() => { setError(''); setScreen('sign-in'); }}>Back to sign in</button>}
        </div>
      </>}
      <div className="auth-form-foot">Not an emergency response service. If you need urgent help, contact local emergency services.</div>
    </div></section>
  </main>;
}
