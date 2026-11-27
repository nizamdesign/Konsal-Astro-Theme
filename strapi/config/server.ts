import type { Core } from '@strapi/strapi';

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Server => ({
  host: env('HOST', '0.0.0.0'),
  port: env.int('PORT', 1337),
  app: {
    keys: env.array('APP_KEYS')!,
  },
  // Strapi MCP server (Streamable HTTP at /mcp, authenticated with an Admin token).
  // https://docs.strapi.io/cms/features/strapi-mcp-server
  mcp: {
    enabled: env.bool('MCP_ENABLED', true),
  },
  webhooks: {
    populateRelations: env.bool('WEBHOOKS_POPULATE_RELATIONS', false),
  },
});

export default config;
