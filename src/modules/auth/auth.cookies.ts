import type { CookieOptions, Response } from 'express';

const cookieOptions = (): CookieOptions => {
  const isProd = process.env.NODE_ENV === 'production';

  return {
    domain: isProd ? '.muhnro.com' : undefined,
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
  };
};

export const setAccessCookie = (
  res: Response,
  accessToken: string,
  expires: Date,
) => {
  res.cookie('access_token', accessToken, { ...cookieOptions(), expires });
};

export const setAuthCookies = (
  res: Response,
  tokens: { accessToken: string; refreshToken: string; expiresAt: Date },
) => {
  setAccessCookie(res, tokens.accessToken, tokens.expiresAt);
  res.cookie('refresh_token', tokens.refreshToken, {
    ...cookieOptions(),
    expires: tokens.expiresAt,
  });
};

export const clearAuthCookies = (res: Response) => {
  res.clearCookie('access_token', cookieOptions());
  res.clearCookie('refresh_token', cookieOptions());
};

export const setVerificationCookie = (
  res: Response,
  token: string,
  expires: Date,
) => {
  res.cookie('verify_token', token, { ...cookieOptions(), expires });
};

export const clearVerificationCookie = (res: Response) => {
  res.clearCookie('verify_token', cookieOptions());
};

export const setReactivationCookie = (
  res: Response,
  token: string,
  expires: Date,
) => {
  res.cookie('reactivate_token', token, { ...cookieOptions(), expires });
};

export const clearReactivationCookie = (res: Response) => {
  res.clearCookie('reactivate_token', cookieOptions());
};

export const setTwoFactorCookie = (
  res: Response,
  token: string,
  expires: Date,
) => {
  res.cookie('two_factor_token', token, { ...cookieOptions(), expires });
};

export const clearTwoFactorCookie = (res: Response) => {
  res.clearCookie('two_factor_token', cookieOptions());
};

export const setTrustedDeviceCookie = (
  res: Response,
  token: string,
  expires: Date,
) => {
  res.cookie('trusted_device', token, { ...cookieOptions(), expires });
};

export const setPasskeyCookie = (
  res: Response,
  token: string,
  expires: Date,
) => {
  res.cookie('passkey_token', token, { ...cookieOptions(), expires });
};

export const clearPasskeyCookie = (res: Response) => {
  res.clearCookie('passkey_token', cookieOptions());
};

export const setGoogleCookie = (
  res: Response,
  token: string,
  expires: Date,
) => {
  res.cookie('google_token', token, { ...cookieOptions(), expires });
};

export const clearGoogleCookie = (res: Response) => {
  res.clearCookie('google_token', cookieOptions());
};
