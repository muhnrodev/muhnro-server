import type { Request } from 'express';
import Bowser from 'bowser';

export type RequestContext = {
  ipAddress?: string;
  userAgent?: string;
};

export type DeviceType = 'desktop' | 'mobile' | 'tablet' | 'unknown';

export const getRequestContext = (req: Request): RequestContext => ({
  ipAddress: req.ip,
  userAgent: req.headers['user-agent'],
});
export const describeDevice = (
  userAgent?: string | null,
): { name: string; type: DeviceType } => {
  if (!userAgent) return { name: 'Unknown device', type: 'unknown' };

  const { browser, os, platform } = Bowser.parse(userAgent);
  const system = ['iPhone', 'iPad'].includes(platform.model ?? '')
    ? platform.model
    : os.name;

  if (!browser.name || !system) {
    return { name: 'Unknown device', type: 'unknown' };
  }

  const type = ['desktop', 'mobile', 'tablet'].includes(platform.type ?? '')
    ? (platform.type as DeviceType)
    : 'unknown';

  return { name: `${browser.name} on ${system}`, type };
};
