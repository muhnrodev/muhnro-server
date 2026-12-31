export const getPasskeySettings = () => {
  const { origin, hostname } = new URL(
    process.env.FRONTEND_URL || 'http://localhost:3000',
  );
  return { origin, domain: process.env.PASSKEY_DOMAIN || hostname };
};
