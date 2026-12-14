import './CodePosts.css'
import { useMemo, useState } from 'react'
import { Code2, Play, Copy, ChevronDown, ChevronUp, Maximize2, X } from 'lucide-react'

export type CodeProject = {
  title: string
  language: string
  code: string
}

const MARKER = '[[JUSTICE_ULM_CODE_V1]]'

export function encodeCodePost(project: CodeProject, caption = '') {
  return MARKER + JSON.stringify({ ...project, caption })
}

export function decodeCodePost(content: string): (CodeProject & { caption?: string }) | null {
  if (!content?.startsWith(MARKER)) return null
  try {
    const value = JSON.parse(content.slice(MARKER.length))
    if (typeof value.code !== 'string' || typeof value.language !== 'string') return null
    return { title: String(value.title || 'Code project'), language: value.language, code: value.code, caption: String(value.caption || '') }
  } catch { return null }
}

function makePreview(project: CodeProject) {
  const language = project.language.toLowerCase()
  const code = project.code
  const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
  if (language === 'html') {
    const policy = '<meta http-equiv="Content-Security-Policy" content="' + csp + '">'
    return /<head[\s>]/i.test(code) ? code.replace(/<head([^>]*)>/i, '<head$1>' + policy) : '<!doctype html><html><head>' + policy + '</head><body>' + code + '</body></html>'
  }
  if (language === 'css') return '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="' + csp + '"><style>' + code + '</style></head><body><main class="demo">CSS preview area</main></body></html>'
  if (language === 'javascript' || language === 'js') return '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="' + csp + '"></head><body><main id="app">JavaScript preview</main><script>' + code.replace(/<\/script/gi, '<\\/script') + '</script></body></html>'
  return ''
}

const LANGUAGES = ['HTML', 'CSS', 'JavaScript', 'React', 'Vue', 'Python', 'PHP', 'Java', 'C++', 'C', 'TypeScript']

export function CodePostComposer({ value, onChange }: { value: CodeProject | null; onChange: (value: CodeProject | null) => void }) {
  const [open, setOpen] = useState(false)
  const [showPreview, setShowPreview] = useState(true)
  const project = value || { title: '', language: 'HTML', code: '' }
  const preview = useMemo(() => makePreview(project), [project.language, project.code])
  return <section className="julm-code-composer">
    <button type="button" className="julm-code-toggle" onClick={() => { setOpen(v => !v); if (!open && !value) onChange(project) }} aria-expanded={open}>
      <Code2 size={17}/><span>কোড / ওয়েবসাইট প্রজেক্ট যোগ করুন</span>{open ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}
    </button>
    {open && <div className="julm-code-editor">
      <div className="julm-code-fields">
        <input aria-label="Project title" placeholder="প্রজেক্টের নাম (ঐচ্ছিক)" value={project.title} onChange={e => onChange({ ...project, title: e.target.value })}/>
        <select aria-label="Programming language" value={project.language} onChange={e => onChange({ ...project, language: e.target.value })}>{LANGUAGES.map(language => <option key={language}>{language}</option>)}</select>
      </div>
      <textarea spellCheck={false} autoCapitalize="off" autoCorrect="off" className="julm-code-input" aria-label="Code editor" placeholder="আপনার কোড এখানে পেস্ট করুন…" value={project.code} onChange={e => onChange({ ...project, code: e.target.value })}/>
      <div className="julm-code-actions">
        <button type="button" onClick={() => setShowPreview(v => !v)}><Play size={15}/>{showPreview ? 'Preview লুকান' : 'Preview দেখুন'}</button>
        <button type="button" onClick={() => onChange(null)}><X size={15}/> কোড সরান</button>
        <small>{project.code.length.toLocaleString()} characters</small>
      </div>
      {showPreview && <CodePreview project={project} preview={preview}/>}
      {!preview && project.code && <p className="julm-code-runtime-note">এই ভাষার কোড পোস্টে নিরাপদভাবে দেখানো হবে। চালানোর জন্য আলাদা server-side sandbox/compiler প্রয়োজন; এখানে সরাসরি execute করা হচ্ছে না।</p>}
    </div>}
  </section>
}

function CodePreview({ project, preview }: { project: CodeProject; preview: string }) {
  const [expanded, setExpanded] = useState(false)
  if (!preview || !project.code.trim()) return <div className="julm-code-preview-empty">HTML, CSS অথবা JavaScript কোড দিলে এখানে Live Preview দেখা যাবে।</div>
  return <div className={expanded ? 'julm-code-preview expanded' : 'julm-code-preview'}>
    <div className="julm-code-preview-head"><b><span className="julm-live-dot"/> Live Preview</b><button type="button" onClick={() => setExpanded(v => !v)} aria-label={expanded ? 'Collapse preview' : 'Expand preview'}><Maximize2 size={15}/></button></div>
    <iframe title="Isolated code preview" sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={preview}/>
  </div>
}

export function CodePostCard({ content }: { content: string }) {
  const project = decodeCodePost(content)
  const [showCode, setShowCode] = useState(false)
  const [expanded, setExpanded] = useState(false)
  if (!project) return null
  const preview = makePreview(project)
  const copy = async () => { try { await navigator.clipboard.writeText(project.code) } catch { /* clipboard may be unavailable */ } }
  return <section className="julm-code-post">
    {project.caption && <p className="post-content">{project.caption}</p>}
    <header className="julm-code-post-head"><span className="julm-code-post-icon"><Code2 size={19}/></span><span><b>{project.title || 'Code project'}</b><small>{project.language} · Justice ULM Code Post</small></span></header>
    {preview ? <div className={expanded ? 'julm-code-preview expanded' : 'julm-code-preview'}><div className="julm-code-preview-head"><b><span className="julm-live-dot"/> Live Website Preview</b><button type="button" onClick={() => setExpanded(v => !v)}><Maximize2 size={15}/>{expanded ? ' ছোট করুন' : ' বড় করুন'}</button></div><iframe title="Published website preview" sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={preview}/></div> : <div className="julm-code-runtime-note">এই {project.language} প্রজেক্টের সোর্স কোড পোস্ট করা হয়েছে। এই ভাষা চালাতে আলাদা নিরাপদ compiler/runtime প্রয়োজন।</div>}
    <div className="julm-code-post-actions"><button type="button" onClick={() => setShowCode(v => !v)}><Code2 size={15}/>{showCode ? 'কোড লুকান' : 'কোড দেখুন'}</button><button type="button" onClick={() => void copy()}><Copy size={15}/> কোড কপি</button></div>
    {showCode && <pre className="julm-code-source"><code>{project.code}</code></pre>}
  </section>
}


export function isLegacyHtmlPost(content: string) {
  const value = (content || '').trim()
  return /^(?:<!doctype\\s+html|<html(?:\\s|>))/i.test(value)
}

export function LegacyHtmlPostCard({ content }: { content: string }) {
  return <CodePostCard content={encodeCodePost({ title: 'HTML Website', language: 'HTML', code: content })}/>
}
