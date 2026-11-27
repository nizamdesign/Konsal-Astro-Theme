import type { Core } from '@strapi/strapi';

const allowedMediaTypes = [
  'image/*',
  'video/*',
  'audio/*',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.*',
  'text/plain',
  'text/csv',
];

const deniedTypes = [
  'application/vnd.microsoft.portable-executable',
  'application/x-msdownload',
  'application/x-msdos-program',
  'application/x-executable',
  'application/x-dosexec',
  'application/x-sh',
  'text/x-shellscript',
  'application/x-mach-binary',
];

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Plugin => ({
  'users-permissions': {
    config: {
      jwtManagement: 'refresh',
      sessions: {
        httpOnly: true,
      },
    },
  },
  upload: {
    config: {
      security: {
        allowedTypes: allowedMediaTypes,
        // The Konsal service icons are SVG files, so SVG uploads are allowed
        // (admins only; the site renders them through <img>, which never runs
        // scripts). Set UPLOAD_ALLOW_SVG=false to block them again.
        deniedTypes: env.bool('UPLOAD_ALLOW_SVG', true) ? deniedTypes : ['image/svg+xml', ...deniedTypes],
      },
    },
  },
});

export default config;
