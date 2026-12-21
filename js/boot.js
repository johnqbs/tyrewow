// Starts every page: renders the right shell from <body data-shell>, mounts the demo bar and
// applies presentation mode. Page modules import boot() and then render their own content.
import { getState, subscribe, refresh } from './store.js';
import { renderSiteShell, renderPortalShell } from './ui/shell-site.js';
import { renderAdminShell } from './ui/shell-admin.js';
import { renderDriverShell } from './ui/shell-driver.js';
import { renderReferenceShell } from './ui/shell-ref.js';
import { mountDemoBar } from './ui/demo-bar.js';

export function boot(opts = {}) {
  refresh();
  setInterval(refresh, 5000);
  const b = document.body.dataset;
  const shell = opts.shell || b.shell;
  const active = opts.active || b.active;
  let allowed = true;
  let portal = null;
  if (shell === 'site' || shell === 'public') { renderSiteShell({ active, variant: b.variant }); portal = 'site'; }
  else if (shell === 'portal') { renderPortalShell({ active }); portal = 'trade'; }
  else if (shell === 'admin') { allowed = renderAdminShell({ active: b.route, module: b.module }); portal = 'admin'; }
  else if (shell === 'driver') { renderDriverShell(opts); portal = 'driver'; }
  else if (shell === 'reference') { renderReferenceShell({ route: b.route }); }

  const applyPresentation = () => document.body.classList.toggle('presenting', !!getState().options.presentation);
  applyPresentation();
  subscribe(applyPresentation);
  mountDemoBar(portal);
  return { allowed, state: getState() };
}
