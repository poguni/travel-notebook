import { supabase } from '../../lib/supabase'
import { isTheme, type Theme } from '../../theme/themes'

/**
 * 이 사용자의 설정 행을 읽습니다. 처음 로그인했다면 지금 쓰는 테마로 행을 만듭니다.
 * 돌려주는 값은 계정에 저장된 테마입니다.
 */
export async function ensureSettings(localTheme: Theme): Promise<Theme> {
  const { data, error } = await supabase.from('tn_settings').select('theme').maybeSingle()
  if (error) throw error
  if (data) return isTheme(data.theme) ? data.theme : localTheme

  // 두 기기에서 동시에 처음 로그인해도 행이 하나만 생기도록 겹치면 무시합니다
  const { error: insertError } = await supabase
    .from('tn_settings')
    .upsert({ theme: localTheme }, { onConflict: 'user_id', ignoreDuplicates: true })
  if (insertError) throw insertError
  return localTheme
}

export async function saveTheme(userId: string, theme: Theme): Promise<void> {
  const { error } = await supabase.from('tn_settings').update({ theme }).eq('user_id', userId)
  if (error) throw error
}
