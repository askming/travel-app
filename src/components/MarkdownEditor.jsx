import { useEffect, useRef, useState } from 'react'
import MDEditor, { commands } from '@uiw/react-md-editor'
import '@uiw/react-md-editor/markdown-editor.css'
import '@uiw/react-markdown-preview/markdown.css'
import remarkEmoji from 'remark-emoji'
import EmojiPanel from './EmojiPanel'

const TOOLBAR = [
  commands.bold, commands.italic, commands.strikethrough,
  commands.divider,
  commands.title1, commands.title2,
  commands.divider,
  commands.unorderedListCommand, commands.orderedListCommand, commands.checkedListCommand,
  commands.divider,
  commands.link,
  commands.quote,
]

const PREVIEW_OPTIONS = {
  remarkPlugins: [[remarkEmoji, { accessible: true }]],
}

// `preview`: adds Edit / Preview toggles to the toolbar.
// `emoji`:   adds a 😊 button that opens a searchable emoji panel and inserts at the cursor.
export default function MarkdownEditor({ value, onChange, placeholder, height = 140, preview = false, emoji = false }) {
  const [emojiOpen, setEmojiOpen] = useState(false)
  const apiRef = useRef(null) // the editor's text API, captured when the emoji button is pressed
  const boxRef = useRef(null)

  useEffect(() => {
    if (!emojiOpen) return
    const close = e => { if (boxRef.current && !boxRef.current.contains(e.target)) setEmojiOpen(false) }
    const esc = e => { if (e.key === 'Escape') setEmojiOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [emojiOpen])

  const emojiCommand = {
    name: 'emoji',
    keyCommand: 'emoji',
    buttonProps: { 'aria-label': 'Insert emoji', title: 'Insert emoji' },
    icon: <span style={{ fontSize: 13, lineHeight: 1 }}>😊</span>,
    execute: (_state, api) => { apiRef.current = api; setEmojiOpen(o => !o) },
  }

  const toolbar = emoji ? [...TOOLBAR, commands.divider, emojiCommand] : TOOLBAR
  const extra = preview ? [commands.codeEdit, commands.codePreview, commands.fullscreen] : [commands.fullscreen]

  return (
    <div ref={boxRef} className="relative">
      {/* Native corner handle (resize: vertical) sizes the wrapper; the editor fills it. */}
      <div data-color-mode="light" className="rounded-lg overflow-hidden" style={{ height, minHeight: 80, resize: 'vertical' }}>
        <MDEditor
          value={value || ''}
          onChange={v => onChange(v ?? '')}
          preview="edit"
          commands={toolbar}
          extraCommands={extra}
          visibleDragbar={false}
          height="100%"
          textareaProps={{ placeholder }}
          previewOptions={PREVIEW_OPTIONS}
          style={{ '--md-editor-box-shadow': 'none' }}
        />
      </div>
      {emojiOpen && (
        // Rendered outside the clipped editor box so it can overflow below short editors.
        <div className="absolute left-0 sm:left-auto sm:right-0 top-9 z-30">
          <EmojiPanel onPick={ch => { apiRef.current?.replaceSelection(ch); setEmojiOpen(false) }} />
        </div>
      )}
    </div>
  )
}
