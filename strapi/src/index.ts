import type { Core } from '@strapi/strapi';

/** Content the Astro site reads without a token. */
const PUBLIC_READ_ACTIONS = [
  'api::blog.blog.find',
  'api::blog.blog.findOne',
  'api::service.service.find',
  'api::service.service.findOne',
];

export default {
  register() {},

  /**
   * Grant the Public role read access to Blogs and Services so the Astro
   * frontend can fetch published entries. Runs on every start and only adds
   * missing permissions, so changes made in the admin panel are kept.
   */
  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    const publicRole = await strapi
      .query('plugin::users-permissions.role')
      .findOne({ where: { type: 'public' } });
    if (!publicRole) return;

    for (const action of PUBLIC_READ_ACTIONS) {
      const existing = await strapi
        .query('plugin::users-permissions.permission')
        .findOne({ where: { action, role: publicRole.id } });
      if (!existing) {
        await strapi
          .query('plugin::users-permissions.permission')
          .create({ data: { action, role: publicRole.id } });
      }
    }
  },
};
