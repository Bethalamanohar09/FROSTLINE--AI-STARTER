import { Amplify } from 'aws-amplify';
import {
  confirmResetPassword,
  confirmSignUp,
  fetchAuthSession,
  fetchUserAttributes,
  getCurrentUser,
  resetPassword,
  resendSignUpCode,
  signIn,
  signOut,
  signUp,
} from 'aws-amplify/auth';

export type AuthMode = 'cognito' | 'development' | 'unconfigured';
export type FrostlineUser = { id: string; name: string; email: string; groups: string[]; isDevelopmentUser?: boolean };

const userPoolId = import.meta.env.VITE_COGNITO_USER_POOL_ID?.trim();
const userPoolClientId = import.meta.env.VITE_COGNITO_USER_POOL_CLIENT_ID?.trim();
const requestedMode = import.meta.env.VITE_AUTH_MODE;
export const authMode: AuthMode = requestedMode === 'development'
  ? 'development'
  : (requestedMode === undefined || requestedMode === 'cognito') && userPoolId && userPoolClientId ? 'cognito' : 'unconfigured';

if (authMode === 'cognito') {
  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId: userPoolId!,
        userPoolClientId: userPoolClientId!,
        loginWith: { email: true },
        signUpVerificationMethod: 'code',
        userAttributes: { email: { required: true }, name: { required: true } },
        passwordFormat: { minLength: 10, requireLowercase: true, requireUppercase: true, requireNumbers: true, requireSpecialCharacters: true },
      },
    },
  });
}

const devSessionKey = 'frostline.local-development-session';

export function hasLocalDevelopmentSession(): boolean {
  return authMode === 'development' && sessionStorage.getItem(devSessionKey) === 'active';
}

export function startLocalDevelopmentSession(): FrostlineUser {
  if (authMode !== 'development') throw new Error('Local development access is not enabled.');
  sessionStorage.setItem(devSessionKey, 'active');
  return { id: 'local-demo-user', name: 'Local Development User', email: 'local-demo@invalid', groups: [], isDevelopmentUser: true };
}

export async function readCurrentCognitoUser(): Promise<FrostlineUser | null> {
  if (authMode !== 'cognito') return null;
  try {
    const [current, attributes, session] = await Promise.all([getCurrentUser(), fetchUserAttributes(), fetchAuthSession()]);
    const rawGroups = session.tokens?.accessToken.payload['cognito:groups'];
    return {
      id: current.userId,
      name: attributes.name || current.username,
      email: attributes.email || current.username,
      groups: Array.isArray(rawGroups) ? rawGroups.filter((group): group is string => typeof group === 'string') : [],
    };
  } catch {
    return null;
  }
}

export async function getAccessToken(): Promise<string | undefined> {
  if (authMode === 'development') return hasLocalDevelopmentSession() ? 'local-dev:local-demo-user' : undefined;
  if (authMode !== 'cognito') return undefined;
  const session = await fetchAuthSession();
  return session.tokens?.accessToken?.toString();
}

export async function signOutCurrentUser(): Promise<void> {
  if (authMode === 'development') {
    sessionStorage.removeItem(devSessionKey);
    return;
  }
  if (authMode === 'cognito') await signOut();
}

export const cognitoAuth = {
  signIn,
  signUp,
  confirmSignUp,
  resendSignUpCode,
  resetPassword,
  confirmResetPassword,
};
