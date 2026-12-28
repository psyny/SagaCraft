/**
 * Plan 115: the DM's answers hold a Set as players see it, plus the one part this screen says it shows beyond that
 * (the take being prepared, the desktop being prepared: `api/client.ts` `setShown`), never every part. When the part
 * shown isn't in the Stage this screen has (it was just picked, or the Stage came from a push), the Stage is read
 * again, once.
 */
import { useEffect, useRef } from 'react'
import { api } from '../api'
import type { StageEditor } from './types'

export function useShownPart(editor: StageEditor | undefined, missing: boolean, part: string): void {
  const asked = useRef<string | null>(null)
  const sagaId = editor?.sagaId, stageId = editor?.stage.id, run = editor?.run
  useEffect(() => {
    if (!missing) { asked.current = null; return }
    if (!run || sagaId === undefined || stageId === undefined || asked.current === part) return
    asked.current = part
    void run(() => api.stage(sagaId, stageId))
  }, [missing, part, run, sagaId, stageId])
}
