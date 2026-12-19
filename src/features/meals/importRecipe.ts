import { supabase } from '../../lib/supabase'

export interface ImportedRecipe {
  title: string
  servings: number | null
  ingredients: string[]
  method: string[]
  sourceUrl: string
}

/** Reads a recipe page through the recipe-import Edge Function. Throws with a readable message. */
export async function importRecipe(url: string): Promise<ImportedRecipe> {
  if (!supabase) throw new Error('Not connected.')
  const { data, error } = await supabase.functions.invoke('recipe-import', { body: { url: url.trim() } })
  if (error) {
    let message = error.message
    try {
      const body = await (error as { context?: Response }).context?.json()
      if (body?.error) message = body.error
    } catch {
      /* keep the generic message */
    }
    throw new Error(message)
  }
  return (data as { recipe: ImportedRecipe }).recipe
}

/** The first web link in some copied text (iOS Share → Copy can include the page title). */
export function linkIn(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s<>"']+/i)
  return m ? m[0].replace(/[),.]+$/, '') : null
}
