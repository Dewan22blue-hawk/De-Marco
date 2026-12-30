import { createClient } from '@/lib/supabase/server';
import { decryptSecret, encryptSecret } from '@/lib/crypto/vault';

const AI_ENV_PRIORITY = ['AI_KEY_ENCRYPTION_SECRET'] as const;

export function encryptApiKey(plain: string): string {
  return encryptSecret(plain, AI_ENV_PRIORITY);
}

export function decryptApiKey(cipherText: string): string {
  return decryptSecret(cipherText, AI_ENV_PRIORITY);
}

export async function getOrgApiKey(
  organization_id: string,
  provider: string = 'gemini'
): Promise<string | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('ai_settings')
    .select('api_key_encrypted')
    .eq('organization_id', organization_id)
    .eq('provider', provider)
    .maybeSingle();

  if (!error && data?.api_key_encrypted) {
    try {
      return decryptApiKey(data.api_key_encrypted);
    } catch (e) {
      console.error(`Failed to decrypt API key for organization ${organization_id}:`, e);
    }
  }

  if (provider === 'gemini' && process.env.GEMINI_API_KEY) {
    return process.env.GEMINI_API_KEY;
  }

  return null;
}

export async function setOrgApiKey(
  organization_id: string,
  provider: string,
  plainKey: string
): Promise<void> {
  const supabase = await createClient();
  const encryptedKey = encryptApiKey(plainKey);

  const { error } = await supabase
    .from('ai_settings')
    .upsert(
      {
        organization_id,
        provider,
        api_key_encrypted: encryptedKey,
      },
      {
        onConflict: 'organization_id, provider',
      }
    );

  if (error) {
    console.error(`Failed to save API key for organization ${organization_id}:`, error);
    throw new Error('Failed to save AI configuration');
  }
}
