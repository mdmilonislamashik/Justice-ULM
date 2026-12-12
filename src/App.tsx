import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Heart, MessageCircle, ImagePlus, LogIn, LogOut, ShieldCheck, Scale, Search, Globe2, Settings, X, UserRound, LockKeyhole } from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'

type Profile = { id: string; display_name: string | null; username: string | null; avatar_url: string | null }
type Comment = { id: string; user_id: string; body: string; created_at: string; profiles?: Profile }
type Post = { id: string; user_id: string; content: string; media_url: string | null; visibility?: 'public' | 'followers' | 'private'; media_type?: string | null; content_hash?: string | null; declared_source?: string | null; detection_status?: string; created_at: string; profiles?: Profile; likes?: { user_id: string }[]; comments?: Comment[] }

export default function App() {
const translations: Record<string, string> = {"লোড হচ্ছে…":"Loading…","আপনার সেটিংস সংরক্ষণ হয়েছে।":"Your settings have been saved.","শুধু ছবি আপলোড করা যাবে।":"Only image files can be uploaded.","প্রোফাইল ছবির আকার ৫ MB-এর কম হতে হবে।":"Profile image must be smaller than 5 MB.","ছবি আপলোড হয়েছে। সেটিংস সংরক্ষণ করুন।":"Image uploaded. Save your settings.","পাসওয়ার্ড দুটি মিলছে না।":"The passwords do not match.","পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।":"Password must be at least 8 characters.","পাসওয়ার্ড পরিবর্তন হয়েছে।":"Password changed.","অ্যাকাউন্ট সাময়িকভাবে নিষ্ক্রিয় করবেন? পাবলিক পোস্ট ফিড থেকে লুকানো হবে। পরে লগইন করে আবার চালু করতে পারবেন।":"Temporarily deactivate your account? Your public posts will be hidden from the feed. You can reactivate it by logging in again.","অ্যাকাউন্ট সাময়িকভাবে নিষ্ক্রিয় হয়েছে।":"Your account has been temporarily deactivated.","অ্যাকাউন্ট আবার চালু হয়েছে।":"Your account has been reactivated.","অ্যাকাউন্ট তৈরির অনুরোধ সফল। ইমেইল যাচাই করতে হতে পারে।":"Sign-up request successful. You may need to verify your email.","পোস্ট প্রকাশিত হয়েছে।":"Post published.","আপনার মন্তব্য প্রকাশিত হয়েছে।":"Your comment has been published.","প্রাইভেসি পরিবর্তন করা যায়নি। পোস্টের মালিক হিসেবে আবার লগইন করে চেষ্টা করুন।":"Could not change privacy. Please sign in again as the post owner and retry.","পোস্টের প্রাইভেসি আপডেট হয়েছে।":"Post privacy updated.","শুধু ছবি, অডিও বা ভিডিও ফাইল আপলোড করা যাবে।":"Only image, audio, or video files can be uploaded.","ফাইলের আকার ৮ MB-এর কম হতে হবে।":"File must be smaller than 8 MB.","ফাইল পরীক্ষা করা হচ্ছে…":"Checking file…","সতর্কতা: একই ফাইলের হুবহু কপি Justice ULM-এ আগে পাওয়া গেছে। আপলোড বন্ধ রাখা হয়েছে.":"Warning: An exact copy of this file already exists on Justice ULM. Upload blocked.","ফাইল আপলোড হয়েছে। হুবহু কপি পরীক্ষা সম্পন্ন; AI-উৎস ও কপিরাইট যাচাই এখনো নিশ্চিত নয়।":"File uploaded. Exact-duplicate check completed; AI-origin and copyright checks are not yet confirmed.","ফাইল পরীক্ষা বা আপলোড করা যায়নি।":"Could not check or upload the file.","আইন ও ধারা খুলছে…":"Opening laws and sections…","সেটিংস খুলছে…":"Opening settings…","নিউজ ফিড লোড হচ্ছে…":"Loading news feed…","কমিউনিটি লোড হচ্ছে…":"Loading communities…","মেসেজ লোড হচ্ছে…":"Loading messages…","নীতিমালা লোড হচ্ছে…":"Loading guidelines…","সেটিংস":"Settings","লগআউট":"Log out","লগইন":"Log in","আপনার প্রোফাইল ছবি":"Your profile photo","ন্যায়ের পক্ষে আপনার কণ্ঠ":"Your voice for justice","নিরাপদ প্ল্যাটফর্ম":"A safer platform","অভিযোগ মানেই প্রমাণিত অপরাধ নয়। ব্যক্তিগত তথ্য প্রকাশ করবেন না।":"An allegation is not proof of a crime. Do not share private information.","আপনার কথা বলুন।":"Speak up.","ন্যায়ের পাশে থাকুন।":"Stand with justice.","মতামত, অভিজ্ঞতা, ছবি ও তথ্য দায়িত্বশীলভাবে শেয়ার করুন।":"Share opinions, experiences, photos, and information responsibly.","Supabase সংযোগের তথ্য সেট করা হয়নি। `.env.example` কপি করে `.env.local` তৈরি করুন এবং আপনার Publishable Key বসান।":"Supabase is not configured. Copy `.env.example` to `.env.local` and add your Publishable Key.","Justice-এ যোগ দিন":"Join Justice","নিরাপদ অ্যাকাউন্ট":"Secure account","ইমেইল":"Email","পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)":"Password (at least 6 characters)","অপেক্ষা করুন…":"Please wait…","অ্যাকাউন্ট তৈরি":"Create account","নতুন অ্যাকাউন্ট খুলুন":"Create a new account","আগে অ্যাকাউন্ট আছে? লগইন করুন":"Already have an account? Log in","অ্যাকাউন্ট নিষ্ক্রিয় আছে।":"Your account is inactive.","আবার চালু করুন":"Reactivate","আপনার মতামত বা অভিজ্ঞতা লিখুন…":"Write your opinion or experience…","ছবি / গান / ভিডিও":"Photo / audio / video","উৎস":"Source","নিজের তৈরি":"Original","অন্যান্য / অজানা":"Other / unknown","পাবলিক":"Public","শুধু অনুসারী":"Followers only","শুধু আমি":"Only me","পোস্ট করুন":"Publish post","সর্বশেষ পোস্ট":"Latest posts","সাম্প্রতিক ৫০টি পোস্ট":"Latest 50 posts","সাইন ইন করলে ফিড দেখতে পারবেন":"Sign in to view the feed","ব্যবহারকারী":"User","এই পোস্টের প্রাইভেসি পরিবর্তন করুন":"Change this post’s privacy","পোস্টের প্রাইভেসি পরিবর্তন":"Change post privacy","ঘোষিত উৎস: ":"Declared source: ","AI ও কপিরাইট যাচাই বাকি":"AI and copyright review pending","পরীক্ষাধীন":"Under review","লাইক":"Likes","মন্তব্য":"Comments","পাঠানো হচ্ছে…":"Sending…","মন্তব্য লিখুন":"Write a comment","আপনার মন্তব্য লিখুন…":"Write your comment…","এখনো কোনো পোস্ট নেই। প্রথম পোস্টটি আপনিই করুন।":"No posts yet. Be the first to publish.","আইন ও ধারা":"Laws and sections","বাংলাদেশের আইন, অধ্যায় ও ধারা খুঁজুন।":"Search Bangladesh laws, chapters, and sections.","আইন সূচি":"Law index","আইনের নাম লিখে খুঁজুন…":"Search by law name…","আইনের নাম খুঁজুন":"Search law names","আইন ও ধারা দেখুন ↗":"View law and sections ↗","এই প্রাথমিক সূচিতে মেলেনি। সরকারি আইনভান্ডারে সব আইন ও ধারা খুঁজুন।":"No match in this preliminary index. Search all laws and sections in the official legal database.","সম্পূর্ণ ও হালনাগাদ আইনপাঠ":"Complete and updated legal texts","সব আইন, অধ্যায় ও ধারার পূর্ণ পাঠ এবং সংশোধনী যাচাই করতে আইন মন্ত্রণালয়ের সরকারি ডাটাবেস ব্যবহার করুন।":"Use the Ministry of Law’s official database to check full texts of laws, chapters, sections, and amendments.","সরকারি Laws of Bangladesh খুলুন ↗":"Open official Laws of Bangladesh ↗","বাংলাদেশ কোড দেখুন":"View Bangladesh Code","আইন পরিবর্তিত হতে পারে। এখানে দেখানো তালিকাটি প্রাথমিক সূচি, সম্পূর্ণ আইনভান্ডার নয়। আইনি সিদ্ধান্তের আগে সরকারি ওয়েবসাইটে সর্বশেষ সংশোধিত মূল আইন যাচাই করুন। এটি আইনজীবীর পরামর্শের বিকল্প নয়।":"Laws may change. This is a preliminary index, not a complete legal library. Verify the latest amended law on the official website before making legal decisions. This is not a substitute for legal advice.","দায়িত্বশীলভাবে শেয়ার করুন":"Share responsibly","অপ্রমাণিত অভিযোগকে সত্য হিসেবে উপস্থাপন করবেন না। কারও ঠিকানা, ফোন নম্বর বা ব্যক্তিগত নথি অনুমতি ছাড়া প্রকাশ করবেন না। হুমকি, হয়রানি ও ঘৃণামূলক বক্তব্য গ্রহণযোগ্য নয়।":"Do not present unverified allegations as facts. Do not share anyone’s address, phone number, or private documents without permission. Threats, harassment, and hate speech are not allowed.","একটি কমিউনিটি-ভিত্তিক সামাজিক যোগাযোগমাধ্যম।":"A community-based social network.","নিরাপত্তা আগে":"Safety first","সবার মত প্রকাশের অধিকার":"Everyone’s right to speak","তথ্য যাচাই ও দায়িত্বশীলতা":"Verification and responsibility","কমিউনিটি":"Communities","কমিউনিটি ফিচার পরবর্তী সংস্করণে যুক্ত হবে।":"Community features will be added in a future release.","সার্ভিস অবস্থা":"Service status","ওয়েব অ্যাপ প্রোটোটাইপ":"Web app prototype","মেসেজিং, ভিডিও, লাইভ ও রিপোর্টিং এখনো চালু নয়।":"Messaging, video, live streaming, and reporting are not yet available.","অ্যাকাউন্ট সেটিংস":"Account settings","বন্ধ করুন":"Close","প্রোফাইল ছবি":"Profile photo","আপনার নাম":"Your name","যে নামে পরিচিত হতে চান":"Your preferred display name","ইউজারনেম":"Username","যেমন: milon_islam":"e.g. milon_islam","ইংরেজি অক্ষর, সংখ্যা, আন্ডারস্কোর ও ডট ব্যবহার করুন।":"Use English letters, numbers, underscores, and periods.","নিজের পরিচিতি":"About you","আপনার সম্পর্কে সংক্ষেপে লিখুন":"Write a short introduction","পোস্টের ডিফল্ট গোপনীয়তা":"Default post privacy","নতুন পোস্টের জন্য কারা দেখতে পারবেন তা বেছে নিন।":"Choose who can see your new posts.","পাবলিক: সবাই দেখতে পারবেন":"Public: visible to everyone","ভাষা ও অঞ্চল":"Language and region","ইন্টারফেসের ভাষা":"Interface language","এটি আপনার ভাষার পছন্দ সংরক্ষণ করবে। সম্পূর্ণ ইংরেজি অনুবাদ পর্যায়ক্রমে যুক্ত হবে।":"Your language preference will be saved. The full interface is translated into English.","অঞ্চল / দেশ":"Region / country","বাংলাদেশ":"Bangladesh","ভারত":"India","আন্তর্জাতিক":"International","নোটিফিকেশন":"Notifications","অ্যাপ নোটিফিকেশন":"In-app notifications","ইমেইল নোটিফিকেশন পছন্দ":"Email notification preferences","প্রাইভেসি ও নিরাপত্তা":"Privacy and security","পোস্টের দর্শক নিয়ন্ত্রণ করুন এবং ব্যক্তিগত তথ্য প্রকাশে সতর্ক থাকুন।":"Control your post audience and be careful when sharing personal information.","অ্যাকাউন্ট নিষ্ক্রিয়":"Deactivate account","বাতিল":"Cancel","পরিবর্তন সংরক্ষণ করুন":"Save changes","সংরক্ষণ হচ্ছে…":"Saving…","পাসওয়ার্ড পরিবর্তন":"Change password","নতুন পাসওয়ার্ড":"New password","পাসওয়ার্ড আবার লিখুন":"Confirm password","পাসওয়ার্ড আপডেট":"Update password","অনুগ্রহ করে অপেক্ষা করুন…":"Please wait…"}
function translate(value: string, language: 'bn'|'en') { return language === 'en' ? (translations[value] || value) : value }

  const [session, setSession] = useState<any>(null)
  const [posts, setPosts] = useState<Post[]>([])
  const [content, setContent] = useState('')
  const [lawSearch, setLawSearch] = useState('')
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({})
  const [commentBusyPostId, setCommentBusyPostId] = useState<string | null>(null)
  const [declaredSource, setDeclaredSource] = useState('original')
  const [busy, setBusy] = useState(false)
  const [pageLoading, setPageLoading] = useState(false)
  const [loadingText, setLoadingText] = useState('লোড হচ্ছে…')
  const [authMode, setAuthMode] = useState<'login'|'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [notice, setNoticeRaw] = useState('')
  function setNotice(message: string) { setNoticeRaw(translate(message, preferredLanguage)) }
  const [showSettings, setShowSettings] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [bio, setBio] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [inAppNotifications, setInAppNotifications] = useState(true)
  const [emailNotifications, setEmailNotifications] = useState(false)
  const [isDeactivated, setIsDeactivated] = useState(false)
  const [defaultVisibility, setDefaultVisibility] = useState<'public'|'followers'|'private'>(() => (localStorage.getItem('justice-ulm-visibility') as 'public'|'followers'|'private') || 'public')
  const [preferredLanguage, setPreferredLanguage] = useState<'bn'|'en'>(() => (localStorage.getItem('justice-ulm-language') as 'bn'|'en') || 'bn')
  const [preferredRegion, setPreferredRegion] = useState(() => localStorage.getItem('justice-ulm-region') || 'BD')

  function showOptionLoading(label = 'লোড হচ্ছে…') {
    setLoadingText(translate(label, preferredLanguage))
    setPageLoading(true)
    window.setTimeout(() => setPageLoading(false), 550)
  }

  useEffect(() => { document.documentElement.lang = preferredLanguage }, [preferredLanguage])

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => listener.subscription.unsubscribe()
  }, [])

  async function loadPosts() {
    if (!supabase) return
    const { data, error } = await supabase.from('posts')
      .select('id,user_id,content,media_url,visibility,media_type,content_hash,declared_source,detection_status,created_at,profiles!posts_user_id_fkey(id,display_name,username,avatar_url),likes(user_id),comments(id,body,user_id,created_at,profiles!comments_user_id_fkey(id,display_name,username,avatar_url))')
      .order('created_at', { ascending: false }).limit(50)
    if (error) setNotice(error.message)
    else setPosts((data || []) as unknown as Post[])
  }
  useEffect(() => {
    if (!session || !supabase) return
    const client = supabase
    loadPosts()
    client.from('profiles').select('display_name,username,bio,avatar_url,is_active').eq('id', session.user.id).maybeSingle().then(async ({ data, error }) => {
      if (error) setNotice(error.message)
      if (data) { setDisplayName(data.display_name || ''); setUsername(data.username || ''); setBio(data.bio || ''); setAvatarUrl(data.avatar_url || ''); setIsDeactivated(data.is_active === false) }
      const { data: prefs } = await client.from('user_notification_settings').select('in_app_enabled,email_enabled').eq('user_id', session.user.id).maybeSingle()
      if (prefs) { setInAppNotifications(prefs.in_app_enabled); setEmailNotifications(prefs.email_enabled) }
    })
  }, [session])

  async function saveSettings(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !session) return
    setBusy(true); setNotice('')
    const { error } = await supabase.from('profiles').upsert({ id: session.user.id, display_name: displayName.trim() || null, username: username.trim().replace(/^@/, '') || null, bio: bio.trim() || null, avatar_url: avatarUrl || null, updated_at: new Date().toISOString() })
    if (!error) { const { error: prefError } = await supabase.from('user_notification_settings').upsert({ user_id: session.user.id, in_app_enabled: inAppNotifications, email_enabled: emailNotifications, updated_at: new Date().toISOString() }); if (prefError) setNotice(prefError.message) }
    setBusy(false)
    if (error) setNotice(error.message)
    else { localStorage.setItem('justice-ulm-visibility', defaultVisibility); localStorage.setItem('justice-ulm-language', preferredLanguage); localStorage.setItem('justice-ulm-region', preferredRegion); document.documentElement.lang = preferredLanguage; setNotice('আপনার সেটিংস সংরক্ষণ হয়েছে।'); setShowSettings(false) }
  }

  async function uploadAvatar(file?: File) {
    if (!supabase || !session || !file) return
    if (!file.type.startsWith('image/')) { setNotice('শুধু ছবি আপলোড করা যাবে।'); return }
    if (file.size > 5 * 1024 * 1024) { setNotice('প্রোফাইল ছবির আকার ৫ MB-এর কম হতে হবে।'); return }
    setBusy(true)
    const path = `${session.user.id}/avatar-${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
    const { error } = await supabase.storage.from('post-media').upload(path, file)
    if (error) { setBusy(false); setNotice(error.message); return }
    setAvatarUrl(supabase.storage.from('post-media').getPublicUrl(path).data.publicUrl)
    setBusy(false); setNotice('ছবি আপলোড হয়েছে। সেটিংস সংরক্ষণ করুন।')
  }
  async function changePassword(e: FormEvent) {
    e.preventDefault()
    if (!supabase || newPassword.length < 8 || newPassword !== confirmPassword) { setNotice(newPassword !== confirmPassword ? 'পাসওয়ার্ড দুটি মিলছে না।' : 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।'); return }
    setBusy(true); const { error } = await supabase.auth.updateUser({ password: newPassword }); setBusy(false)
    if (error) setNotice(error.message); else { setNewPassword(''); setConfirmPassword(''); setNotice('পাসওয়ার্ড পরিবর্তন হয়েছে।') }
  }
  async function deactivateAccount() {
    if (!supabase || !session || !window.confirm('অ্যাকাউন্ট সাময়িকভাবে নিষ্ক্রিয় করবেন? পাবলিক পোস্ট ফিড থেকে লুকানো হবে। পরে লগইন করে আবার চালু করতে পারবেন।')) return
    setBusy(true); const { error } = await supabase.from('profiles').update({ is_active: false }).eq('id', session.user.id); setBusy(false)
    if (error) setNotice(error.message); else { setShowSettings(false); await supabase.auth.signOut(); setNotice('অ্যাকাউন্ট সাময়িকভাবে নিষ্ক্রিয় হয়েছে।') }
  }
  async function reactivateAccount() {
    if (!supabase || !session) return
    const { error } = await supabase.from('profiles').update({ is_active: true }).eq('id', session.user.id)
    if (error) setNotice(error.message); else { setIsDeactivated(false); setNotice('অ্যাকাউন্ট আবার চালু হয়েছে।'); loadPosts() }
  }
  async function authenticate(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true); setNotice('')
    const result = authMode === 'signup'
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (result.error) setNotice(result.error.message)
    else if (authMode === 'signup') setNotice('অ্যাকাউন্ট তৈরির অনুরোধ সফল। ইমেইল যাচাই করতে হতে পারে।')
  }

  async function createPost(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !session || !content.trim()) return
    setBusy(true)
    const { error } = await supabase.from('posts').insert({ user_id: session.user.id, content: content.trim(), visibility: defaultVisibility })
    setBusy(false)
    if (error) setNotice(error.message)
    else { setContent(''); setNotice('পোস্ট প্রকাশিত হয়েছে।'); loadPosts() }
  }

  async function toggleLike(post: Post) {
    if (!supabase || !session) return
    const liked = (post.likes || []).some(x => x.user_id === session.user.id)
    const result = liked
      ? await supabase.from('likes').delete().eq('post_id', post.id).eq('user_id', session.user.id)
      : await supabase.from('likes').insert({ post_id: post.id, user_id: session.user.id })
    if (result.error) setNotice(result.error.message); else loadPosts()
  }

  async function submitComment(e: FormEvent, post: Post) {
    e.preventDefault()
    const body = (commentDrafts[post.id] || '').trim()
    if (!supabase || !session || !body || commentBusyPostId) return
    setCommentBusyPostId(post.id)
    setNotice('')
    const { error } = await supabase.from('comments').insert({
      post_id: post.id,
      user_id: session.user.id,
      body,
    })
    setCommentBusyPostId(null)
    if (error) setNotice(error.message)
    else {
      setCommentDrafts(current => ({ ...current, [post.id]: '' }))
      setNotice('আপনার মন্তব্য প্রকাশিত হয়েছে।')
      await loadPosts()
    }
  }

  async function updatePostVisibility(post: Post, visibility: 'public' | 'followers' | 'private') {
    if (!supabase || !session || post.user_id !== session.user.id || post.visibility === visibility) return
    setBusy(true); setNotice('')
    const { data, error } = await supabase.from('posts')
      .update({ visibility, updated_at: new Date().toISOString() })
      .eq('id', post.id)
      .eq('user_id', session.user.id)
      .select('id,visibility')
      .maybeSingle()
    setBusy(false)
    if (error) setNotice(error.message)
    else if (!data) setNotice('প্রাইভেসি পরিবর্তন করা যায়নি। পোস্টের মালিক হিসেবে আবার লগইন করে চেষ্টা করুন।')
    else { setPosts(current => current.map(item => item.id === post.id ? { ...item, visibility } : item)); setNotice('পোস্টের প্রাইভেসি আপডেট হয়েছে।') }
  }

  async function uploadMedia(file?: File) {
    if (!supabase || !session || !file) return
    const allowed = file.type.startsWith('image/') || file.type.startsWith('audio/') || file.type.startsWith('video/')
    if (!allowed) { setNotice('শুধু ছবি, অডিও বা ভিডিও ফাইল আপলোড করা যাবে।'); return }
    if (file.size > 8 * 1024 * 1024) { setNotice('ফাইলের আকার ৮ MB-এর কম হতে হবে।'); return }
    setBusy(true); setNotice('ফাইল পরীক্ষা করা হচ্ছে…')
    try {
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
      const contentHash = Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2, '0')).join('')
      const { data: matches, error: checkError } = await supabase.from('posts').select('id').eq('content_hash', contentHash).limit(1)
      if (checkError) throw checkError
      if (matches && matches.length > 0) { setNotice('সতর্কতা: একই ফাইলের হুবহু কপি Justice ULM-এ আগে পাওয়া গেছে। আপলোড বন্ধ রাখা হয়েছে।'); return }
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const path = session.user.id + '/' + crypto.randomUUID() + '-' + safeName
      const { error: uploadError } = await supabase.storage.from('post-media').upload(path, file)
      if (uploadError) throw uploadError
      const publicUrl = supabase.storage.from('post-media').getPublicUrl(path).data.publicUrl
      const mediaType = file.type.startsWith('image/') ? 'image' : file.type.startsWith('audio/') ? 'audio' : 'video'
      const { error } = await supabase.from('posts').insert({ user_id: session.user.id, content: content.trim(), media_url: publicUrl, media_type: mediaType, content_hash: contentHash, declared_source: declaredSource, detection_status: 'pending', visibility: defaultVisibility })
      if (error) throw error
      setContent(''); setNotice('ফাইল আপলোড হয়েছে। হুবহু কপি পরীক্ষা সম্পন্ন; AI-উৎস ও কপিরাইট যাচাই এখনো নিশ্চিত নয়।'); loadPosts()
    } catch (error) { setNotice(error instanceof Error ? error.message : 'ফাইল পরীক্ষা বা আপলোড করা যায়নি।') }
    finally { setBusy(false) }
  }

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#law-library" onClick={() => showOptionLoading("আইন ও ধারা খুলছে…")} aria-label={translate("আইন ও ধারা", preferredLanguage)} title={translate("আইন ও ধারা", preferredLanguage)}><span className="brand-mark"><Scale size={23}/></span><span>Justice <b>ULM</b><small>Your Voice. Your Rights. Your Justice.</small></span></a>
      <div className="top-actions"><button className="icon-btn" aria-label="Search"><Search size={19}/></button><button className="lang"><Globe2 size={16}/> {translate("বাংলা / EN", preferredLanguage)}</button>
        {session && <button className="outline-btn settings-trigger" onClick={() => { setLoadingText("সেটিংস খুলছে…"); setPageLoading(true); window.setTimeout(() => { setShowSettings(true); setPageLoading(false) }, 350) }}><Settings size={16}/> {translate("সেটিংস", preferredLanguage)}</button>}
        {session ? <button className="outline-btn" onClick={() => supabase?.auth.signOut()}><LogOut size={16}/> {translate("লগআউট", preferredLanguage)}</button> : <a className="outline-btn" href="#account"><LogIn size={16}/> {translate("লগইন", preferredLanguage)}</a>}
      </div>
    </header>
    <main className="layout">
      <aside className="left-panel">
        <div className="welcome"><div className="avatar big">{session && avatarUrl ? <img src={avatarUrl} alt="আপনার প্রোফাইল ছবি"/> : 'J'}</div><h2>{translate("ন্যায়ের পক্ষে আপনার কণ্ঠ", preferredLanguage)}</h2><p>Share responsibly. Speak freely. Respect everyone.</p></div>
        <nav><a className="active" href="#feed" onClick={() => showOptionLoading("নিউজ ফিড লোড হচ্ছে…")}>◉ <span>{translate("নিউজ ফিড", preferredLanguage)}</span></a><a href="#law-library" onClick={() => showOptionLoading("আইন ও ধারা খুলছে…")}>⚖ <span>{translate("আইন ও ধারা", preferredLanguage)}</span></a><a href="#communities" onClick={() => showOptionLoading("কমিউনিটি লোড হচ্ছে…")}>◎ <span>{translate("কমিউনিটি", preferredLanguage)}</span></a><a href="#messages" onClick={() => showOptionLoading("মেসেজ লোড হচ্ছে…")}>✉ <span>{translate("মেসেজ", preferredLanguage)}</span></a><a href="#guidelines" onClick={() => showOptionLoading("নীতিমালা লোড হচ্ছে…")}>⚖ <span>{translate("কমিউনিটি নীতিমালা", preferredLanguage)}</span></a></nav>
        <div className="safety"><ShieldCheck size={18}/><div><b>{translate("নিরাপদ প্ল্যাটফর্ম", preferredLanguage)}</b><p>{translate("অভিযোগ মানেই প্রমাণিত অপরাধ নয়। ব্যক্তিগত তথ্য প্রকাশ করবেন না।", preferredLanguage)}</p></div></div>
      </aside>
      <section className="feed" id="feed">
        <div className="hero"><div><span className="eyebrow">JUSTICE ULM SOCIAL NETWORK</span><h1>{translate("আপনার কথা বলুন।", preferredLanguage)}<br/><em>{translate("ন্যায়ের পাশে থাকুন।", preferredLanguage)}</em></h1><p>{translate("মতামত, অভিজ্ঞতা, ছবি ও তথ্য দায়িত্বশীলভাবে শেয়ার করুন।", preferredLanguage)}</p></div><div className="hero-icon"><Scale size={66}/></div></div>
        {!isSupabaseConfigured && <div className="notice warning">Supabase সংযোগের তথ্য সেট করা হয়নি। `.env.example` কপি করে `.env.local` তৈরি করুন এবং আপনার Publishable Key বসান।</div>}
        {notice && <div className="notice">{notice}</div>}
        {!session && <section className="auth-card" id="account"><div className="section-title"><h2>Justice-এ যোগ দিন</h2><span>{translate("নিরাপদ অ্যাকাউন্ট", preferredLanguage)}</span></div>
          <form onSubmit={authenticate}><input type="email" required placeholder={translate("ইমেইল", preferredLanguage)} value={email} onChange={e=>setEmail(e.target.value)}/><input type="password" required minLength={6} placeholder={translate("পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)", preferredLanguage)} value={password} onChange={e=>setPassword(e.target.value)}/><button className="primary" disabled={!isSupabaseConfigured || busy}>{busy?'অপেক্ষা করুন…':authMode==='login'?'লগইন':'অ্যাকাউন্ট তৈরি'}</button></form>
          <button className="text-btn" onClick={()=>setAuthMode(authMode==='login'?'signup':'login')}>{authMode==='login'?'নতুন অ্যাকাউন্ট খুলুন':'আগে অ্যাকাউন্ট আছে? লগইন করুন'}</button>
        </section>}
        {session && isDeactivated && <div className="notice warning">{translate("অ্যাকাউন্ট নিষ্ক্রিয় আছে।", preferredLanguage)} <button type="button" className="text-btn" onClick={reactivateAccount}>{translate("আবার চালু করুন", preferredLanguage)}</button></div>}
        {session && !isDeactivated && <form className="composer" onSubmit={createPost}><div className="avatar">{avatarUrl ? <img src={avatarUrl} alt="আপনার প্রোফাইল ছবি"/> : (displayName || session.user.email || 'J')[0].toUpperCase()}</div><div className="composer-body"><textarea placeholder={translate("আপনার মতামত বা অভিজ্ঞতা লিখুন…", preferredLanguage)} value={content} onChange={e=>setContent(e.target.value)} /><div className="composer-bottom"><label className="attach"><ImagePlus size={18}/> {translate("ছবি / গান / ভিডিও", preferredLanguage)}<input type="file" accept="image/*,audio/*,video/*" hidden onChange={e=>uploadMedia(e.target.files?.[0])}/></label><label className="visibility-select">{translate("উৎস", preferredLanguage)} <select value={declaredSource} onChange={e=>setDeclaredSource(e.target.value)} aria-label={translate("কনটেন্টের ঘোষিত উৎস", preferredLanguage)}><option value="original">{translate("নিজের তৈরি", preferredLanguage)}</option><option value="facebook">Facebook</option><option value="youtube">YouTube</option><option value="tiktok">TikTok</option><option value="instagram">Instagram</option><option value="other">{translate("অন্যান্য / অজানা", preferredLanguage)}</option></select></label><label className="visibility-select"><LockKeyhole size={14}/><select value={defaultVisibility} onChange={e=>setDefaultVisibility(e.target.value as 'public'|'followers'|'private')} aria-label={translate("পোস্টের গোপনীয়তা", preferredLanguage)}><option value="public">{translate("পাবলিক", preferredLanguage)}</option><option value="followers">{translate("শুধু অনুসারী", preferredLanguage)}</option><option value="private">{translate("শুধু আমি", preferredLanguage)}</option></select></label><button className="primary" disabled={busy || !content.trim()}>{translate("পোস্ট করুন", preferredLanguage)}</button></div></div></form>}
        <div className="section-title feed-title"><h2>{translate("সর্বশেষ পোস্ট", preferredLanguage)}</h2><span>{session?'সাম্প্রতিক ৫০টি পোস্ট':'সাইন ইন করলে ফিড দেখতে পারবেন'}</span></div>
        {session && !isDeactivated && posts.map(post=><article className="post" key={post.id}><div className="post-head"><div className="avatar">{post.profiles?.avatar_url ? <img src={post.profiles.avatar_url} alt={`${post.profiles.display_name || post.profiles.username || 'ব্যবহারকারী'}-এর প্রোফাইল ছবি`} loading="lazy"/> : (post.profiles?.display_name || post.profiles?.username || 'J')[0].toUpperCase()}</div><div><b>{post.profiles?.display_name || post.profiles?.username || 'Justice Member'}</b><small>{new Date(post.created_at).toLocaleString(preferredLanguage === 'en' ? (preferredRegion === 'IN' ? 'en-IN' : 'en-US') : (preferredRegion === 'IN' ? 'bn-IN' : 'bn-BD'))}</small></div>{post.user_id === session.user.id ? <label className="post-privacy-control" title={translate("এই পোস্টের প্রাইভেসি পরিবর্তন করুন", preferredLanguage)}><LockKeyhole size={13}/><select aria-label={translate("পোস্টের প্রাইভেসি পরিবর্তন", preferredLanguage)} value={post.visibility || 'public'} disabled={busy} onChange={e=>updatePostVisibility(post, e.target.value as 'public'|'followers'|'private')}><option value="public">{translate("পাবলিক", preferredLanguage)}</option><option value="followers">{translate("শুধু অনুসারী", preferredLanguage)}</option><option value="private">{translate("শুধু আমি", preferredLanguage)}</option></select></label> : <span className="public-tag">{post.visibility === "private" ? "শুধু আমি" : post.visibility === "followers" ? "শুধু অনুসারী" : "পাবলিক"}</span>}</div><p className="post-content">{post.content}</p>{post.declared_source && <small className="detection-note">{translate("ঘোষিত উৎস: {({original:\"নিজের তৈরি\",facebook:\"Facebook\",youtube:\"YouTube\",tiktok:\"TikTok\",instagram:\"Instagram\",other:\"অন্যান্য / অজানা\"} as Record", preferredLanguage)}<string,string>)[post.declared_source] || "অজানা"} · {post.detection_status === "pending" ? "AI ও কপিরাইট যাচাই বাকি" : "পরীক্ষাধীন"}</small>}{post.media_url && (post.media_type === 'video' ? <video className="post-image" src={post.media_url} controls preload="metadata"/> : post.media_type === 'audio' ? <audio className="post-audio" src={post.media_url} controls preload="metadata"/> : <img className="post-image" src={post.media_url} alt="Post attachment"/>)}<div className="post-actions"><button onClick={()=>toggleLike(post)}><Heart size={17}/> {post.likes?.length || 0} লাইক</button><span><MessageCircle size={17}/> {post.comments?.length || 0} মন্তব্য</span></div><div className="comments-area">{(post.comments || []).map(comment => <div className="comment-item" key={comment.id}><div className="comment-avatar">{comment.profiles?.avatar_url ? <img src={comment.profiles.avatar_url} alt="" loading="lazy"/> : (comment.profiles?.display_name || comment.profiles?.username || 'J')[0].toUpperCase()}</div><div className="comment-body"><b>{comment.profiles?.display_name || comment.profiles?.username || 'Justice Member'}</b><p>{comment.body}</p><small>{new Date(comment.created_at).toLocaleString(preferredLanguage === 'en' ? (preferredRegion === 'IN' ? 'en-IN' : 'en-US') : (preferredRegion === 'IN' ? 'bn-IN' : 'bn-BD'))}</small></div></div>)}<form className="comment-form" onSubmit={e=>submitComment(e,post)}><input aria-label={translate("মন্তব্য লিখুন", preferredLanguage)} placeholder={translate("আপনার মন্তব্য লিখুন…", preferredLanguage)} maxLength={3000} value={commentDrafts[post.id] || ''} onChange={e=>setCommentDrafts(current=>({...current,[post.id]:e.target.value}))} disabled={commentBusyPostId===post.id}/><button className="primary" type="submit" disabled={!commentDrafts[post.id]?.trim() || commentBusyPostId===post.id}>{commentBusyPostId===post.id?'পাঠানো হচ্ছে…':'মন্তব্য'}</button></form></div></article>)}
        {session && !isDeactivated && posts.length===0 && <div className="empty">{translate("এখনো কোনো পোস্ট নেই। প্রথম পোস্টটি আপনিই করুন।", preferredLanguage)}</div>}
        <section className="law-library" id="law-library">
          <div className="law-heading"><div><span className="eyebrow-dark">JUSTICE ULM LEGAL LIBRARY</span><h2><Scale size={22}/> {translate("আইন ও ধারা", preferredLanguage)}</h2><p>{translate("বাংলাদেশের আইন, অধ্যায় ও ধারা খুঁজুন।", preferredLanguage)}</p></div><span className="law-count">{translate("আইন সূচি", preferredLanguage)}</span></div>
          <input className="law-search" type="search" placeholder={translate("আইনের নাম লিখে খুঁজুন…", preferredLanguage)} value={lawSearch} onChange={e=>setLawSearch(e.target.value)} aria-label={translate("আইনের নাম খুঁজুন", preferredLanguage)}/>
          <div className="law-list">
            {[
              ['বাংলাদেশের সংবিধান','সাংবিধানিক আইন','মৌলিক অধিকার, রাষ্ট্র পরিচালনার মূলনীতি ও রাষ্ট্রীয় কাঠামো'],
              ['দণ্ডবিধি, ১৮৬০','ফৌজদারি আইন','অপরাধের সংজ্ঞা ও শাস্তি'],
              ['ফৌজদারি কার্যবিধি, ১৮৯৮','ফৌজদারি কার্যবিধি','তদন্ত, গ্রেপ্তার, বিচার ও জামিনের প্রক্রিয়া'],
              ['দেওয়ানি কার্যবিধি, ১৯০৮','দেওয়ানি আইন','দেওয়ানি মামলা পরিচালনার পদ্ধতি'],
              ['সাক্ষ্য আইন, ১৮৭২','প্রমাণ ও সাক্ষ্য','আদালতে সাক্ষ্য ও প্রমাণ গ্রহণের নিয়ম'],
              ['চুক্তি আইন, ১৮৭২','চুক্তি ও বাণিজ্য','চুক্তির বৈধতা ও দায়বদ্ধতা'],
              ['তামাদি আইন, ১৯০৮','দেওয়ানি আইন','মামলা দায়েরের সময়সীমা'],
              ['সম্পত্তি হস্তান্তর আইন, ১৮৮২','সম্পত্তি আইন','স্থাবর সম্পত্তি হস্তান্তরের বিধান'],
              ['বাংলাদেশ শ্রম আইন, ২০০৬','শ্রম ও কর্মসংস্থান','শ্রমিকের অধিকার ও কর্মক্ষেত্রের বিধান'],
              ['শিশু আইন, ২০১৩','শিশু অধিকার','শিশুর সুরক্ষা ও বিচারব্যবস্থা'],
              ['পারিবারিক সহিংসতা (প্রতিরোধ ও সুরক্ষা) আইন, ২০১০','নারী ও পরিবার','পারিবারিক সহিংসতা প্রতিরোধ ও সুরক্ষা'],
              ['ভোক্তা অধিকার সংরক্ষণ আইন, ২০০৯','ভোক্তা অধিকার','ভোক্তার অধিকার ও প্রতিকার']
            ].filter(([name, category, summary]) => (name + ' ' + category + ' ' + summary).toLowerCase().includes(lawSearch.trim().toLowerCase())).map(([name, category, summary]) => <article className="law-item" key={name}><div><b>{translate(name, preferredLanguage)}</b><small>{translate(category, preferredLanguage)}</small><p>{translate(summary, preferredLanguage)}</p></div><a href="https://bdlaws.minlaw.gov.bd/" target="_blank" rel="noreferrer">{translate("আইন ও ধারা দেখুন ↗", preferredLanguage)}</a></article>)}
            {lawSearch.trim() && ![
              'বাংলাদেশের সংবিধান','দণ্ডবিধি, ১৮৬০','ফৌজদারি কার্যবিধি, ১৮৯৮','দেওয়ানি কার্যবিধি, ১৯০৮','সাক্ষ্য আইন, ১৮৭২','চুক্তি আইন, ১৮৭২','তামাদি আইন, ১৯০৮','সম্পত্তি হস্তান্তর আইন, ১৮৮২','বাংলাদেশ শ্রম আইন, ২০০৬','শিশু আইন, ২০১৩','পারিবারিক সহিংসতা (প্রতিরোধ ও সুরক্ষা) আইন, ২০১০','ভোক্তা অধিকার সংরক্ষণ আইন, ২০০৯'
            ].some(name => name.toLowerCase().includes(lawSearch.trim().toLowerCase())) && <p className="law-empty">{translate("এই প্রাথমিক সূচিতে মেলেনি। সরকারি আইনভান্ডারে সব আইন ও ধারা খুঁজুন।", preferredLanguage)}</p>}
          </div>
          <div className="law-source"><b>{translate("সম্পূর্ণ ও হালনাগাদ আইনপাঠ", preferredLanguage)}</b><p>{translate("সব আইন, অধ্যায় ও ধারার পূর্ণ পাঠ এবং সংশোধনী যাচাই করতে আইন মন্ত্রণালয়ের সরকারি ডাটাবেস ব্যবহার করুন।", preferredLanguage)}</p><a className="primary law-source-link" href="https://bdlaws.minlaw.gov.bd/" target="_blank" rel="noreferrer">{translate("সরকারি Laws of Bangladesh খুলুন ↗", preferredLanguage)}</a><a className="law-secondary-link" href="https://bdcode.gov.bd/" target="_blank" rel="noreferrer">{translate("বাংলাদেশ কোড দেখুন", preferredLanguage)}</a></div>
          <p className="law-disclaimer">{translate("আইন পরিবর্তিত হতে পারে। এখানে দেখানো তালিকাটি প্রাথমিক সূচি, সম্পূর্ণ আইনভান্ডার নয়। আইনি সিদ্ধান্তের আগে সরকারি ওয়েবসাইটে সর্বশেষ সংশোধিত মূল আইন যাচাই করুন। এটি আইনজীবীর পরামর্শের বিকল্প নয়।", preferredLanguage)}</p>
        </section>
        <div className="guidelines" id="guidelines"><ShieldCheck size={20}/><div><b>{translate("দায়িত্বশীলভাবে শেয়ার করুন", preferredLanguage)}</b><p>{translate("অপ্রমাণিত অভিযোগকে সত্য হিসেবে উপস্থাপন করবেন না। কারও ঠিকানা, ফোন নম্বর বা ব্যক্তিগত নথি অনুমতি ছাড়া প্রকাশ করবেন না। হুমকি, হয়রানি ও ঘৃণামূলক বক্তব্য গ্রহণযোগ্য নয়।", preferredLanguage)}</p></div></div>
      </section>
      <aside className="right-panel"><div className="side-card"><h3>Justice ULM</h3><p>{translate("একটি কমিউনিটি-ভিত্তিক সামাজিক যোগাযোগমাধ্যম।", preferredLanguage)}</p><div className="stat"><b>01</b><span>{translate("নিরাপত্তা আগে", preferredLanguage)}</span></div><div className="stat"><b>02</b><span>{translate("সবার মত প্রকাশের অধিকার", preferredLanguage)}</span></div><div className="stat"><b>03</b><span>{translate("তথ্য যাচাই ও দায়িত্বশীলতা", preferredLanguage)}</span></div></div><div className="side-card"><h3>{translate("কমিউনিটি", preferredLanguage)}</h3><p>{translate("কমিউনিটি ফিচার পরবর্তী সংস্করণে যুক্ত হবে।", preferredLanguage)}</p></div><div className="side-card"><h3>{translate("সার্ভিস অবস্থা", preferredLanguage)}</h3><p className="status-line"><i/> {translate("ওয়েব অ্যাপ প্রোটোটাইপ", preferredLanguage)}</p><p className="muted">{translate("মেসেজিং, ভিডিও, লাইভ ও রিপোর্টিং এখনো চালু নয়।", preferredLanguage)}</p></div></aside>
    </main>
    {showSettings && session && <div className="modal-backdrop" onClick={() => setShowSettings(false)}><section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={e => e.stopPropagation()}><div className="settings-heading"><div><span className="eyebrow-dark">JUSTICE ULM ACCOUNT</span><h2 id="settings-title"><Settings size={20}/> {translate("অ্যাকাউন্ট সেটিংস", preferredLanguage)}</h2></div><button className="close-btn" onClick={() => setShowSettings(false)} aria-label={translate("বন্ধ করুন", preferredLanguage)}><X size={20}/></button></div><form onSubmit={saveSettings}><div className="avatar-setting">{avatarUrl ? <img src={avatarUrl} alt="প্রোফাইল ছবি"/> : <UserRound size={26}/>}<label className="avatar-upload">{translate("প্রোফাইল ছবি", preferredLanguage)}<input type="file" accept="image/*" hidden onChange={e=>uploadAvatar(e.target.files?.[0])}/></label></div><label>{translate("আপনার নাম", preferredLanguage)}<input value={displayName} onChange={e=>setDisplayName(e.target.value)} maxLength={80} placeholder={translate("যে নামে পরিচিত হতে চান", preferredLanguage)}/></label><label>{translate("ইউজারনেম", preferredLanguage)}<input value={username} onChange={e=>setUsername(e.target.value.replace(/[^a-zA-Z0-9_.]/g, ''))} maxLength={30} placeholder={translate("যেমন: milon_islam", preferredLanguage)}/><small>{translate("ইংরেজি অক্ষর, সংখ্যা, আন্ডারস্কোর ও ডট ব্যবহার করুন।", preferredLanguage)}</small></label><label>{translate("নিজের পরিচিতি", preferredLanguage)}<textarea value={bio} onChange={e=>setBio(e.target.value)} maxLength={250} placeholder={translate("আপনার সম্পর্কে সংক্ষেপে লিখুন", preferredLanguage)}/></label><div className="settings-note"><LockKeyhole size={17}/><div><b>{translate("পোস্টের ডিফল্ট গোপনীয়তা", preferredLanguage)}</b><p>{translate("নতুন পোস্টের জন্য কারা দেখতে পারবেন তা বেছে নিন।", preferredLanguage)}</p></div></div><select className="settings-visibility" value={defaultVisibility} onChange={e=>setDefaultVisibility(e.target.value as 'public'|'followers'|'private')}><option value="public">{translate("পাবলিক: সবাই দেখতে পারবেন", preferredLanguage)}</option><option value="followers">{translate("শুধু অনুসারী", preferredLanguage)}</option><option value="private">{translate("শুধু আমি", preferredLanguage)}</option></select><div className="settings-subhead">{translate("ভাষা ও অঞ্চল", preferredLanguage)}</div><label>{translate("ইন্টারফেসের ভাষা", preferredLanguage)}<select className="settings-visibility" value={preferredLanguage} onChange={e=>setPreferredLanguage(e.target.value as 'bn'|'en')}><option value="bn">{translate("বাংলা", preferredLanguage)}</option><option value="en">English</option></select><small>{translate("এটি আপনার ভাষার পছন্দ সংরক্ষণ করবে। সম্পূর্ণ ইংরেজি অনুবাদ পর্যায়ক্রমে যুক্ত হবে।", preferredLanguage)}</small></label><label>{translate("অঞ্চল / দেশ", preferredLanguage)}<select className="settings-visibility" value={preferredRegion} onChange={e=>setPreferredRegion(e.target.value)}><option value="BD">{translate("বাংলাদেশ", preferredLanguage)}</option><option value="IN">{translate("ভারত", preferredLanguage)}</option><option value="GLOBAL">{translate("আন্তর্জাতিক", preferredLanguage)}</option></select></label><div className="settings-subhead">{translate("নোটিফিকেশন", preferredLanguage)}</div><label className="toggle-row"><input type="checkbox" checked={inAppNotifications} onChange={e=>setInAppNotifications(e.target.checked)}/> {translate("অ্যাপ নোটিফিকেশন", preferredLanguage)}</label><label className="toggle-row"><input type="checkbox" checked={emailNotifications} onChange={e=>setEmailNotifications(e.target.checked)}/> {translate("ইমেইল নোটিফিকেশন পছন্দ", preferredLanguage)}</label><div className="settings-subhead">{translate("প্রাইভেসি ও নিরাপত্তা", preferredLanguage)}</div><p className="security-copy">{translate("পোস্টের দর্শক নিয়ন্ত্রণ করুন এবং ব্যক্তিগত তথ্য প্রকাশে সতর্ক থাকুন।", preferredLanguage)}</p><button type="button" className="danger-btn" onClick={deactivateAccount} disabled={busy}>{translate("অ্যাকাউন্ট নিষ্ক্রিয়", preferredLanguage)}</button><div className="settings-actions"><button type="button" className="cancel-btn" onClick={() => setShowSettings(false)}>{translate("বাতিল", preferredLanguage)}</button><button className="primary" disabled={busy}>{busy?'সংরক্ষণ হচ্ছে…':'পরিবর্তন সংরক্ষণ করুন'}</button></div></form><form className="password-form" onSubmit={changePassword}><div className="settings-subhead">{translate("পাসওয়ার্ড পরিবর্তন", preferredLanguage)}</div><input type="password" minLength={8} required placeholder={translate("নতুন পাসওয়ার্ড", preferredLanguage)} value={newPassword} onChange={e=>setNewPassword(e.target.value)}/><input type="password" minLength={8} required placeholder={translate("পাসওয়ার্ড আবার লিখুন", preferredLanguage)} value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/><button className="primary" disabled={busy}>{translate("পাসওয়ার্ড আপডেট", preferredLanguage)}</button></form></section></div>}
    {(pageLoading || busy) && <div className="global-loading" role="status" aria-live="polite"><div className="loading-card"><span className="loading-spinner"/><b>{busy ? "অনুগ্রহ করে অপেক্ষা করুন…" : loadingText}</b><small>Justice ULM</small></div></div>}
    <footer>© {new Date().getFullYear()} Justice ULM · Your Voice. Your Rights. Your Justice.</footer>
  </div>
}
