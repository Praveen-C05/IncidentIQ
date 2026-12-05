export const SESSION_COOKIE_NAME = 'incidentiq_session';

/** Matches the backend 15m JWT lifetime (15 * 60 seconds). */
export const SESSION_COOKIE_MAX_AGE_SECONDS = 900;

export interface SessionCookieOptions {
  name: string;
  value: string;
  httpOnly: true;
  sameSite: 'lax';
  path: '/';
  secure: boolean;
  maxAge: number;
  expires?: Date;
}

export function buildSetSessionCookieOptions(
  token: string,
  secure: boolean,
): SessionCookieOptions {
  return {
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure,
    maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
  };
}

export function buildClearSessionCookieOptions(
  secure: boolean,
): SessionCookieOptions {
  return {
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure,
    maxAge: 0,
    expires: new Date(0),
  };
}
