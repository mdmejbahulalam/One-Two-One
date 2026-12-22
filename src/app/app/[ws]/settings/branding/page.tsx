import type { Metadata } from 'next';
import { requireWorkspace } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { removeLogoAction, updateBrandColorAction, uploadLogoAction } from '../actions';
import { BrandColorForm, LogoForm } from './branding-forms';

export const metadata: Metadata = { title: 'Branding' };

export default async function BrandingPage({ params }: PageProps<'/app/[ws]/settings/branding'>) {
  const { ws } = await params;
  const { workspace } = await requireWorkspace(ws);
  let logoUrl: string | null = null;
  if (workspace.logo_path) {
    const supabase = await createClient();
    const { data } = await supabase.storage
      .from('branding')
      .createSignedUrl(workspace.logo_path, 300);
    logoUrl = data?.signedUrl ?? null;
  }
  return (
    <div className="grid max-w-4xl gap-6 lg:grid-cols-2">
      <section aria-labelledby="logo-heading" className="glass flex flex-col gap-4 p-6">
        <h2 id="logo-heading" className="text-md font-semibold text-fg">
          Logo
        </h2>
        <LogoForm
          logoUrl={logoUrl}
          upload={uploadLogoAction.bind(null, workspace.slug)}
          remove={removeLogoAction.bind(null, workspace.slug)}
        />
      </section>
      <section aria-labelledby="colour-heading" className="glass flex flex-col gap-4 p-6">
        <h2 id="colour-heading" className="text-md font-semibold text-fg">
          Brand colour
        </h2>
        <BrandColorForm
          initial={workspace.brand_color ?? ''}
          action={updateBrandColorAction.bind(null, workspace.slug)}
        />
      </section>
    </div>
  );
}
