import 'server-only';
import { renderContractPdf } from '@/features/contracts/pdf';
import { getContract } from '@/features/sales/queries';
import { uploadClientFile } from '@/lib/files/upload';
import { createClient } from '@/lib/supabase/server';

/**
 * Renders the signed contract (body + signature certificate) and stores it as a
 * client-visible file, then links it with attach_contract_pdf (which re-checks that the
 * caller just signed or is an owner/admin). Runs as the caller, never the service role.
 */
export async function storeSignedPdf(input: {
  workspaceId: string;
  timeZone: string;
  contractId: string;
  uploader: { id: string; kind: 'member' | 'client' };
}): Promise<void> {
  const supabase = await createClient();
  const contract = await getContract(input.workspaceId, input.contractId);
  const bytes = await renderContractPdf(contract, input.timeZone);
  const file = new File([Buffer.from(bytes)], `${contract.number}-signed.pdf`, {
    type: 'application/pdf',
  });
  const fileId = await uploadClientFile({
    supabase,
    workspaceId: input.workspaceId,
    clientId: contract.clientId,
    file,
    visibility: 'client',
    uploader: input.uploader,
  });
  const { error } = await supabase.rpc('attach_contract_pdf', {
    p_contract: contract.id,
    p_file: fileId,
  });
  if (error) throw error;
}
