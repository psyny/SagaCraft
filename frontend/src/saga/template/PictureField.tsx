/** A picture of the Saga template (plan 110): an archetype's, a guidance theme's. A thumbnail, "Picture…" (the app's
 *  uploader, where it's cropped and resized) and ✕ to take it off. The template keeps the upload's id; the picture
 *  shows from the ruleset's URL for it, or from the URL the uploader just gave. */
import { useState } from 'react'
import type { Ruleset, TemplatePicture } from '../../api/types'
import ImageUploader from '../../components/imageEditor/ImageUploader'
import Modal from '../../components/Modal'
import Picture from '../../components/Picture'
import { useSaga } from '../SagaContext'

// Pictures uploaded in this session, by id: shown until the ruleset comes back with them
const uploaded = new Map<number, string>()

/** Where the ruleset shows the picture of an upload (an archetype's or a theme's), if it does. */
export function pictureUrl(ruleset: Ruleset, fileId: number): string | undefined {
  const holders: { picture?: TemplatePicture | null }[] = [...(ruleset.archetypes ?? []), ...(ruleset.guidance?.themes ?? [])]
  return holders.find((h) => h.picture?.file_id === fileId && h.picture.url)?.picture?.url
}

export default function PictureField({ value, onChange, label = 'Picture' }: {
  value: TemplatePicture | null | undefined; onChange: (next: TemplatePicture | null) => void; label?: string
}) {
  const { sagaId, ruleset } = useSaga()
  const [uploading, setUploading] = useState(false)
  const url = value ? value.url ?? uploaded.get(value.file_id) ?? pictureUrl(ruleset, value.file_id) : undefined
  return (
    <div className="picture-field">
      <span className="picture-field-label">{label} <span className="muted small">(shown where it's chosen and read; goes with an export's Pictures)</span></span>
      <div className="picture-field-row">
        {value && <Picture url={url} mode="full" className="picture-field-thumb" alt={label} />}
        <button type="button" className="small" onClick={() => setUploading(true)}>{value ? 'Change…' : 'Picture…'}</button>
        {value && <button type="button" className="small ghost danger" aria-label={`Remove the ${label.toLowerCase()}`} title="Remove the picture" onClick={() => onChange(null)}>✕</button>}
        {!value && <span className="muted small">None</span>}
      </div>
      <Modal open={uploading} wide title={label} onClose={() => setUploading(false)}>
        {uploading && (
          <ImageUploader sagaId={sagaId} category="character" onCancel={() => setUploading(false)} onUploaded={(file) => {
            uploaded.set(file.id, file.url)
            onChange({ file_id: file.id, url: file.url })
            setUploading(false)
          }} />
        )}
      </Modal>
    </div>
  )
}
