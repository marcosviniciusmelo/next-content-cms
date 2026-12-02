import type { ReactNode } from 'react';
export {InitialSetup} from './initial-setup.js';
export function AdminLayout({ children }: { children: ReactNode }) {
  return <div className="ncc-admin"><main>{children}</main></div>;
}
export function FoundationPage() {
  return <><p className="ncc-eyebrow">Integration ready</p><h1>Your CMS foundation is connected.</h1><p>This page confirms the admin entry point is mounted inside your Next.js application.</p><section aria-labelledby="ncc-status"><h2 id="ncc-status">Available in this milestone</h2><ul><li>Validated server configuration</li><li>Lazy MongoDB adapter</li><li>Generic admin and HTTP entry points</li><li>Installation diagnostics</li></ul></section><aside>Authentication and content management arrive in the next milestones. No administrative operations or private configuration are exposed here.</aside></>;
}
