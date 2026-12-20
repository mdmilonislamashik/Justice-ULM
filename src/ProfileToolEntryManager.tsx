import { useCallback, useEffect, useState } from 'react'
import { supabase } from './lib/supabase'

type Entry = {
  id: string
  title: string
  summary: string | null
  details: string | null
  link_url: string | null
  start_date: string | null
  end_date: string | null
  audience: 'private' | 'friends' | 'public'
  created_at: string
}

type Props = { userId: string; toolKey: string; title: string; onNotice: (message: string) => void }

const fieldStyle: React.CSSProperties = {
  display: 'block', width: '100%', boxSizing: 'border-box', minHeight: 43,
  marginTop: 6, padding: '10px 12px', border: '1px solid #d8e3ec',
  borderRadius: 10, background: '#fff', color: '#20364f', font: 'inherit', fontSize: 12
}
const buttonStyle: React.CSSProperties = {
  border: 0, borderRadius: 10, padding: '10px 13px', background: '#176b7c',
  color: '#fff', fontWeight: 800, fontSize: 11, cursor: 'pointer'
}

export default function ProfileToolEntryManager({ userId, toolKey, title, onNotice }: Props) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [entryTitle, setEntryTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [details, setDetails] = useState('')
  const [url, setUrl] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [audience, setAudience] = useState<'private' | 'friends' | 'public'>('private')

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); onNotice('Account connection is unavailable.'); return }
    setLoading(true)
    const { data, error } = await supabase.from('profile_tool_entries')
      .select('id,title,summary,details,link_url,start_date,end_date,audience,created_at')
      .eq('owner_id', userId).eq('tool_key', toolKey)
      .order('sort_order', { ascending: true }).order('created_at', { ascending: false })
    setLoading(false)
    if (error) { onNotice('Could not load this profile tool: ' + error.message); return }
    setEntries((data || []) as Entry[])
  }, [userId, toolKey, onNotice])

  useEffect(() => { void load() }, [load])

  const reset = () => {
    setEditing(null); setEntryTitle(''); setSummary(''); setDetails('')
    setUrl(''); setStartDate(''); setEndDate(''); setAudience('private')
  }

  const beginEdit = (entry: Entry) => {
    setEditing(entry.id); setEntryTitle(entry.title); setSummary(entry.summary || '')
    setDetails(entry.details || ''); setUrl(entry.link_url || '')
    setStartDate(entry.start_date || ''); setEndDate(entry.end_date || '')
    setAudience(entry.audience)
  }

  const save = async () => {
    if (!supabase || !entryTitle.trim()) { onNotice('একটি শিরোনাম লিখুন।'); return }
    let safeUrl: string | null = null
    if (url.trim()) {
      try {
        const parsed = new URL(url.trim())
        if (parsed.protocol !== 'https:') throw new Error('HTTPS only')
        safeUrl = parsed.toString()
      } catch { onNotice('লিংকটি সঠিক HTTPS URL হতে হবে।'); return }
    }
    if (startDate && endDate && endDate < startDate) { onNotice('শেষের তারিখ শুরুর তারিখের আগে হতে পারে না।'); return }
    const payload = {
      owner_id: userId, tool_key: toolKey, title: entryTitle.trim(),
      summary: summary.trim() || null, details: details.trim() || null,
      link_url: safeUrl, start_date: startDate || null, end_date: endDate || null,
      audience, updated_at: new Date().toISOString()
    }
    setSaving(true)
    const result = editing
      ? await supabase.from('profile_tool_entries').update(payload).eq('id', editing).eq('owner_id', userId).select('id').maybeSingle()
      : await supabase.from('profile_tool_entries').insert(payload).select('id').single()
    setSaving(false)
    if (result.error || !result.data) { onNotice('তথ্য সংরক্ষণ হয়নি। ' + (result.error?.message || 'Permission বা connection পরীক্ষা করুন।')); return }
    onNotice(editing ? 'পরিবর্তন সংরক্ষণ হয়েছে।' : 'নতুন তথ্য যোগ হয়েছে।')
    reset()
    await load()
  }

  const remove = async (id: string) => {
    if (!supabase || !window.confirm('এই তথ্যটি স্থায়ীভাবে মুছে ফেলবেন?')) return
    const { error } = await supabase.from('profile_tool_entries').delete().eq('id', id).eq('owner_id', userId)
    if (error) { onNotice('তথ্য মুছতে সমস্যা হয়েছে: ' + error.message); return }
    onNotice('তথ্য মুছে ফেলা হয়েছে।')
    await load()
  }

  return <div style={{ display: 'grid', gap: 12, marginTop: 14 }}>
    <div style={{ padding: 12, borderRadius: 12, background: '#eef6fa', color: '#35546c', fontSize: 11, lineHeight: 1.6 }}>
      এই অংশের তথ্য আপনার প্রোফাইলের সঙ্গে সংরক্ষিত হবে। Privacy অনুযায়ী Private, Friends বা Public নির্বাচন করুন। Private ডিফল্ট।
    </div>
    <section style={{ display: 'grid', gap: 9, padding: 13, border: '1px solid #dfe8ef', borderRadius: 14, background: '#fbfdff' }}>
      <b style={{ fontSize: 12 }}>{editing ? 'তথ্য সম্পাদনা' : 'নতুন তথ্য যোগ করুন'}</b>
      <label style={{ fontSize: 11, fontWeight: 800 }}>শিরোনাম *<input maxLength={160} value={entryTitle} onChange={e => setEntryTitle(e.target.value)} placeholder={title + ' নাম'} style={fieldStyle}/></label>
      <label style={{ fontSize: 11, fontWeight: 800 }}>সংক্ষিপ্ত বিবরণ<input maxLength={500} value={summary} onChange={e => setSummary(e.target.value)} placeholder="সংক্ষিপ্ত বিবরণ" style={fieldStyle}/></label>
      <label style={{ fontSize: 11, fontWeight: 800 }}>বিস্তারিত<textarea maxLength={8000} rows={4} value={details} onChange={e => setDetails(e.target.value)} placeholder="বিস্তারিত তথ্য, অর্জন, দায়িত্ব বা নোট" style={{ ...fieldStyle, resize: 'vertical' }}/></label>
      <label style={{ fontSize: 11, fontWeight: 800 }}>সম্পর্কিত HTTPS লিংক (ঐচ্ছিক)<input type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://example.com" style={fieldStyle}/></label>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <label style={{ fontSize: 11, fontWeight: 800 }}>শুরুর তারিখ<input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} style={fieldStyle}/></label>
        <label style={{ fontSize: 11, fontWeight: 800 }}>শেষের তারিখ<input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} style={fieldStyle}/></label>
      </div>
      <label style={{ fontSize: 11, fontWeight: 800 }}>কে দেখতে পারবে<select value={audience} onChange={e => setAudience(e.target.value as typeof audience)} style={fieldStyle}>
        <option value="private">শুধু আমি (Private)</option><option value="friends">বন্ধুরা (Friends)</option><option value="public">সবাই (Public)</option>
      </select></label>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" onClick={() => void save()} disabled={saving || !entryTitle.trim()} style={{ ...buttonStyle, opacity: saving || !entryTitle.trim() ? .6 : 1 }}>{saving ? 'সংরক্ষণ হচ্ছে…' : editing ? 'পরিবর্তন সংরক্ষণ' : 'তথ্য যোগ করুন'}</button>
        {editing && <button type="button" onClick={reset} style={{ ...buttonStyle, background: '#64748b' }}>বাতিল</button>}
      </div>
    </section>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <b style={{ fontSize: 12 }}>সংরক্ষিত তথ্য ({entries.length})</b>
      <button type="button" onClick={() => void load()} style={{ ...buttonStyle, background: '#e7f0f5', color: '#24516b' }}>Refresh</button>
    </div>
    {loading ? <p style={{ fontSize: 11, color: '#718398' }}>তথ্য লোড হচ্ছে…</p> : entries.length === 0
      ? <p style={{ fontSize: 11, color: '#718398' }}>এখনো কোনো তথ্য যোগ করা হয়নি।</p>
      : entries.map(entry => <article key={entry.id} style={{ display: 'grid', gap: 6, padding: 12, border: '1px solid #e0e8ef', borderRadius: 13, background: '#fff' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
          <b style={{ fontSize: 12, color: '#243d55' }}>{entry.title}</b>
          <small style={{ whiteSpace: 'nowrap', fontSize: 9, color: '#60788c' }}>{entry.audience === 'public' ? 'Public' : entry.audience === 'friends' ? 'Friends' : 'Private'}</small>
        </div>
        {entry.summary && <p style={{ margin: 0, fontSize: 11, color: '#526a80' }}>{entry.summary}</p>}
        {entry.details && <p style={{ margin: 0, fontSize: 11, lineHeight: 1.6, whiteSpace: 'pre-wrap', color: '#526a80' }}>{entry.details}</p>}
        {entry.link_url && <a href={entry.link_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 11, color: '#176b7c', overflowWrap: 'anywhere' }}>{entry.link_url}</a>}
        {(entry.start_date || entry.end_date) && <small style={{ fontSize: 10, color: '#718398' }}>{entry.start_date || '…'} – {entry.end_date || 'বর্তমান'}</small>}
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={() => beginEdit(entry)} style={{ ...buttonStyle, background: '#e7f0f5', color: '#24516b' }}>Edit</button>
          <button type="button" onClick={() => void remove(entry.id)} style={{ ...buttonStyle, background: '#fff0f0', color: '#a33131' }}>Delete</button>
        </div>
      </article>)}
  </div>
}
