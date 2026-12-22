import { Fragment, lazy, Suspense, useEffect, useRef, useState } from 'react'
import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { Browser } from '@capacitor/browser'
import type { FormEvent, CSSProperties } from 'react'
import { Bell, Eye, Heart, MessageCircle, ImagePlus, LogIn, LogOut, ShieldCheck, Scale, Search, Settings, X, UserRound, LockKeyhole, MoreVertical, Menu, Pencil, Archive, Trash2, Copy, Megaphone, Share2, Tag, Sparkles, RotateCcw, FileText, Paperclip, UploadCloud, Download, Newspaper, UserRoundCog, UsersRound, UserPlus, UserCheck, MessageSquare, LayoutDashboard, MapPin, Bookmark, BookmarkCheck, Lock, Clapperboard, Radio, PhoneCall, CalendarClock } from 'lucide-react'
import { isSupabaseConfigured, supabase, supabaseUrl, supabaseAnonKey } from './lib/supabase'
import { getCachedAdminStatus } from './lib/adminAccess'
import OnlineMembersRail from './OnlineMembersRail'
const SocialHub = lazy(() => import('./SocialHub'))
const Reels = lazy(() => import('./Reels'))
const LiveStreaming = lazy(() => import('./LiveStreaming'))
const CommunicationsHub = lazy(() => import('./CommunicationsHub'))
const PostScheduler = lazy(() => import('./PostScheduler'))
const CommunityModules = lazy(() => import('./CommunityModules'))
const Marketplace = lazy(() => import('./Marketplace'))
const CreatorDashboard = lazy(() => import('./CreatorDashboard'))
import TrackedVideo from './TrackedVideo'
const AdCenter = lazy(() => import('./AdCenter'))
const AdApprovalDashboard = lazy(() => import('./AdApprovalDashboard'))
const SponsoredAdSlot = lazy(() => import('./SponsoredAdSlot'))
const KYCVerification = lazy(() => import('./KYCVerification'))
import ContentEnforcementNotice from './ContentEnforcementNotice'
const SupportCenter = lazy(() => import('./SupportCenter'))
const AccountSettingsCenter = lazy(() => import('./AccountSettingsCenter'))
const ProfileSettingsCenter = lazy(() => import('./ProfileSettingsCenter'))
const ProfileMoreToolsCenter = lazy(() => import('./ProfileMoreToolsCenter'))
const BlockedUsersCenter = lazy(() => import('./BlockedUsersCenter'))
import { CodePostComposer, CodePostCard, LegacyHtmlPostCard, isLegacyHtmlPost, encodeCodePost, decodeCodePost } from './CodePosts'
import ConfirmActionDialog from './ConfirmActionDialog'
const JusticeLegalLibrary = lazy(() => import('./JusticeLegalLibrary'))
import PostViewTracker from './PostViewTracker'
const Memories = lazy(() => import('./Memories'))
const AdminControlPanel = lazy(() => import('./AdminControlPanel'))
const PremiumMembershipCenter = lazy(() => import('./PremiumMembershipCenter'))
const AdminProfileCodeCover = lazy(() => import('./AdminProfileCodeCover'))

const MENU_ITEMS = ["Creator Dashboard","Messages","Groups","Friends","Reels","Live Streaming","Calls & Sessions","Post Scheduler","Marketplace","Pages","Saved","Memories","Birthdays","Events","Ad Center","Ad Approval","Feeds","Settings & privacy","Help & support","Add account","Premium Membership"]
const MENU_ICONS = [LayoutDashboard,MessageSquare,UsersRound,UserRoundCog,Clapperboard,Radio,PhoneCall,CalendarClock,Tag,FileText,Archive,Sparkles,Heart,MapPin,Megaphone,ShieldCheck,Newspaper,Settings,UserRound,LogIn,Sparkles]
const PROFILE_DIVISIONS=['Barishal','Chattogram','Dhaka','Khulna','Mymensingh','Rajshahi','Rangpur','Sylhet']
const PROFILE_DISTRICTS:Record<string,string[]>={Barishal:['Barguna','Barishal','Bhola','Jhalokati','Patuakhali','Pirojpur'],Chattogram:['Bandarban','Brahmanbaria','Chandpur','Chattogram','Cumilla','Cox’s Bazar','Feni','Khagrachhari','Lakshmipur','Noakhali','Rangamati'],Dhaka:['Dhaka','Faridpur','Gazipur','Gopalganj','Kishoreganj','Madaripur','Manikganj','Munshiganj','Narayanganj','Narsingdi','Rajbari','Shariatpur','Tangail'],Khulna:['Bagerhat','Chuadanga','Jashore','Jhenaidah','Khulna','Kushtia','Magura','Meherpur','Narail','Satkhira'],Mymensingh:['Jamalpur','Mymensingh','Netrokona','Sherpur'],Rajshahi:['Bogura','Joypurhat','Naogaon','Natore','Chapainawabganj','Pabna','Rajshahi','Sirajganj'],Rangpur:['Dinajpur','Gaibandha','Kurigram','Lalmonirhat','Nilphamari','Panchagarh','Rangpur','Thakurgaon'],Sylhet:['Habiganj','Moulvibazar','Sunamganj','Sylhet']}
const CURRENT_TERMS_VERSION = '2026-12-22'
function routeSlug(label: string) { return label.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') }
function getRouteSection(): string | null {
  const slug = window.location.hash.replace(/^#\/?/, '').split('?')[0]
  if (slug === 'privacy-policy') return 'Privacy Policy'
  if (slug === 'contact') return 'Contact'
  if (slug === 'terms-of-service') return 'Terms of Service'
  if (slug === 'about') return 'About Us'
  if (slug === 'community-guidelines') return 'Community Guidelines'
  if (slug === 'admin-control') return 'Admin Control'
  return MENU_ITEMS.filter(item => !['Feeds', 'Settings & privacy', 'Help & support', 'Add account'].includes(item)).find(item => routeSlug(item) === slug) || null
}

type FileScan = { file_name: string; mime_type: string; detected_format: string; size_bytes: number; sha256: string; signature_match: boolean | null; video_duration_seconds?: number | null; checked_at: string }
function formatFileScanSummary(scan?: FileScan | null): string | null {
  if (!scan || typeof scan !== 'object') return null
  const raw = scan as FileScan & Record<string, unknown>
  const formatValue = raw.detected_format || raw.format || raw.mime_type
  const format = typeof formatValue === 'string' && !['unknown', 'application/octet-stream'].includes(formatValue.toLowerCase()) ? formatValue : ''
  const rawSize = raw.size_bytes ?? raw.file_size_bytes ?? raw.size
  const size = rawSize === null || rawSize === undefined ? NaN : Number(rawSize)
  const parts: string[] = []
  if (format) parts.push(format)
  if (Number.isFinite(size) && size >= 0) parts.push((size / (1024 * 1024)).toFixed(2) + ' MB')
  const duration = Number(raw.video_duration_seconds)
  if (Number.isFinite(duration) && duration >= 0) parts.push('ভিডিও ' + Math.floor(duration / 60) + ':' + String(Math.floor(duration % 60)).padStart(2, '0'))
  if (raw.signature_match === false) parts.push('ফরম্যাটে অমিল')
  else if (raw.signature_match === true) parts.push('ফরম্যাট মিলেছে')
  return parts.length ? parts.join(' · ') : null
}
async function inspectUploadFile(file: File, sha256: string): Promise<FileScan> {
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  const ascii = (start: number, length: number) => String.fromCharCode(...bytes.slice(start, start + length))
  let detected = 'unknown'
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) detected = 'jpeg'
  else if (bytes[0] === 0x89 && ascii(1, 3) === 'PNG' && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) detected = 'png'
  else if (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a') detected = 'gif'
  else if (ascii(0, 4) === '%PDF') detected = 'pdf'
  else if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') detected = 'webp'
  else if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WAVE') detected = 'wav'
  else if (ascii(0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) detected = 'mp3'
  else if (ascii(0, 4) === 'fLaC') detected = 'flac'
  else if (ascii(0, 4) === 'OggS') detected = 'ogg'
  else if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) detected = 'webm/mkv'
  else if (ascii(4, 4) === 'ftyp') detected = 'mp4/mov'
  else if (bytes[0] === 0x50 && bytes[1] === 0x4b && [0x03,0x05,0x07].includes(bytes[2]) && [0x04,0x06,0x08].includes(bytes[3])) detected = 'zip/office'
  const ext = file.name.split('.').pop()?.toLowerCase() || ''
  const expected: Record<string,string[]> = {jpg:['jpeg'],jpeg:['jpeg'],png:['png'],gif:['gif'],pdf:['pdf'],webp:['webp'],wav:['wav'],mp3:['mp3'],flac:['flac'],ogg:['ogg'],webm:['webm/mkv'],mkv:['webm/mkv'],mp4:['mp4/mov'],mov:['mp4/mov'],zip:['zip/office'],docx:['zip/office'],xlsx:['zip/office'],pptx:['zip/office']}
  const signatureMatch = detected === 'unknown' || !expected[ext] ? null : expected[ext].includes(detected)
  let duration: number | null = null
  if (file.type.startsWith('video/')) {
    duration = await new Promise<number | null>(resolve => {
      const url = URL.createObjectURL(file)
      const video = document.createElement('video')
      video.preload = 'metadata'
      video.onloadedmetadata = () => { const value = Number.isFinite(video.duration) ? video.duration : null; URL.revokeObjectURL(url); resolve(value) }
      video.onerror = () => { URL.revokeObjectURL(url); resolve(null) }
      video.src = url
    })
  }
  return { file_name: file.name, mime_type: file.type || 'unknown', detected_format: detected, size_bytes: file.size, sha256, signature_match: signatureMatch, ...(file.type.startsWith('video/') ? {video_duration_seconds: duration} : {}), checked_at: new Date().toISOString() }
}
type Profile = { id: string; display_name: string | null; username: string | null; avatar_url: string | null; display_name_style?: string | null; profile_theme?: string | null; status_message?: string | null; website_url?: string | null; social_links?: Record<string,string> | null; bio?: string | null; profile_locked?: boolean; country?: string | null; division?: string | null; district?: string | null; upazila?: string | null; union_name?: string | null; village?: string | null; birthday_date?: string | null; birthday_visibility?: string | null }
type Comment = { id: string; user_id: string; body: string; created_at: string; parent_comment_id?: string | null; profiles?: Profile }
type Post = { shared_post_id?: string | null; shared_post?: { id: string; user_id: string; content: string; media_url: string | null; media_type: string | null; created_at: string; profiles?: Profile } | null; view_count?: number; protest_votes?: { yes_count: number; no_count: number; my_vote: 'yes'|'no'|null } | null; id: string; user_id: string; content: string; media_url: string | null; file_scan?: FileScan | null; visibility?: 'public' | 'followers' | 'private'; media_type?: string | null; content_hash?: string | null; declared_source?: string | null; detection_status?: string; is_ai_content?: boolean; tagged_user_ids?: string[]; tagged_profiles?: Profile[]; archived_at?: string | null; trashed_at?: string | null; created_at: string; profiles?: Profile; likes?: { user_id: string; reaction_type?: string; profiles?: { display_name?: string; username?: string; avatar_url?: string } | null }[]; comments?: Comment[] }


const POST_REACTIONS = [{"key":"like","emoji":"👍","label":"ভালো লেগেছে"},{"key":"love","emoji":"❤️","label":"ভালোবাসা"},{"key":"haha","emoji":"😂","label":"হাসি"},{"key":"wow","emoji":"😮","label":"অবাক"},{"key":"sad","emoji":"😢","label":"দুঃখ"},{"key":"angry","emoji":"😡","label":"রাগ"},{"key":"care","emoji":"🤗","label":"যত্ন"},{"key":"pray","emoji":"🙏","label":"প্রার্থনা"},{"key":"clap","emoji":"👏","label":"তালি"},{"key":"fire","emoji":"🔥","label":"দারুণ"},{"key":"celebrate","emoji":"🎉","label":"উদযাপন"},{"key":"heart_eyes","emoji":"😍","label":"মুগ্ধ"},{"key":"smile","emoji":"😊","label":"খুশি"},{"key":"think","emoji":"🤔","label":"ভাবছি"},{"key":"cool","emoji":"😎","label":"কুল"},{"key":"hundred","emoji":"💯","label":"একদম ঠিক"},{"key":"strong","emoji":"💪","label":"শক্তি"},{"key":"handshake","emoji":"🤝","label":"সমর্থন"},{"key":"sleepy","emoji":"😴","label":"ঘুম পাচ্ছে"},{"key":"shocked","emoji":"😱","label":"চমকে গেছি"}] as const

function JusticeLoading({ label = 'Loading' }: { label?: string }) {
  return <div className="global-loading" role="status" aria-live="polite" aria-busy="true"><div className="loading-card"><span className="loading-spinner"/><b>{label}</b><strong className="loading-brand"><span>Justice <b>ULM</b></span></strong></div></div>
}

const translations: Record<string, string> = {"লোড হচ্ছে…":"Loading…","আপনার সেটিংস সংরক্ষণ হয়েছে।":"Your settings have been saved.","শুধু ছবি আপলোড করা যাবে।":"Only image files can be uploaded.","প্রোফাইল ছবির আকার ৫ MB-এর কম হতে হবে।":"Profile image must be smaller than 5 MB.","ছবি আপলোড হয়েছে। সেটিংস সংরক্ষণ করুন।":"Image uploaded. Save your settings.","পাসওয়ার্ড দুটি মিলছে না।":"The passwords do not match.","পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।":"Password must be at least 8 characters.","পাসওয়ার্ড পরিবর্তন হয়েছে।":"Password changed.","অ্যাকাউন্ট সাময়িকভাবে নিষ্ক্রিয় করবেন? পাবলিক পোস্ট ফিড থেকে লুকানো হবে। পরে লগইন করে আবার চালু করতে পারবেন।":"Temporarily deactivate your account? Your public posts will be hidden from the feed. You can reactivate it by logging in again.","অ্যাকাউন্ট সাময়িকভাবে নিষ্ক্রিয় হয়েছে।":"Your account has been temporarily deactivated.","অ্যাকাউন্ট আবার চালু হয়েছে।":"Your account has been reactivated.","অ্যাকাউন্ট তৈরির অনুরোধ সফল। ইমেইল যাচাই করতে হতে পারে।":"Sign-up request successful. You may need to verify your email.","পোস্ট প্রকাশিত হয়েছে।":"Post published.","আপনার মন্তব্য প্রকাশিত হয়েছে।":"Your comment has been published.","প্রাইভেসি পরিবর্তন করা যায়নি। পোস্টের মালিক হিসেবে আবার লগইন করে চেষ্টা করুন।":"Could not change privacy. Please sign in again as the post owner and retry.","পোস্টের প্রাইভেসি আপডেট হয়েছে।":"Post privacy updated.","শুধু ছবি, অডিও বা ভিডিও ফাইল আপলোড করা যাবে।":"Only image, audio, or video files can be uploaded.","ফাইলের আকার ৮ MB-এর কম হতে হবে।":"File must be smaller than 8 MB.","ফাইল পরীক্ষা করা হচ্ছে…":"Checking file…","সতর্কতা: একই ফাইলের হুবহু কপি Justice ULM-এ আগে পাওয়া গেছে। আপলোড বন্ধ রাখা হয়েছে.":"Warning: An exact copy of this file already exists on Justice ULM. Upload blocked.","ফাইল আপলোড হয়েছে। হুবহু কপি পরীক্ষা সম্পন্ন; AI-উৎস ও কপিরাইট যাচাই এখনো নিশ্চিত নয়।":"File uploaded. Exact-duplicate check completed; AI-origin and copyright checks are not yet confirmed.","ফাইল পরীক্ষা বা আপলোড করা যায়নি।":"Could not check or upload the file.","আইন ও ধারা খুলছে…":"Opening laws and sections…","সেটিংস খুলছে…":"Opening settings…","নিউজ ফিড লোড হচ্ছে…":"Loading news feed…","কমিউনিটি লোড হচ্ছে…":"Loading communities…","মেসেজ লোড হচ্ছে…":"Loading messages…","নীতিমালা লোড হচ্ছে…":"Loading guidelines…","সেটিংস":"Settings","লগআউট":"Log out","লগইন":"Log in","আপনার প্রোফাইল ছবি":"Your profile photo","ন্যায়ের পক্ষে আপনার কণ্ঠ":"Your voice for justice","নিরাপদ প্ল্যাটফর্ম":"A safer platform","অভিযোগ মানেই প্রমাণিত অপরাধ নয়। ব্যক্তিগত তথ্য প্রকাশ করবেন না।":"An allegation is not proof of a crime. Do not share private information.","আপনার কথা বলুন।":"Speak up.","ন্যায়ের পাশে থাকুন।":"Stand with justice.","মতামত, অভিজ্ঞতা, ছবি ও তথ্য দায়িত্বশীলভাবে শেয়ার করুন।":"Share opinions, experiences, photos, and information responsibly.","Supabase সংযোগের তথ্য সেট করা হয়নি। `.env.example` কপি করে `.env.local` তৈরি করুন এবং আপনার Publishable Key বসান।":"Supabase is not configured. Copy `.env.example` to `.env.local` and add your Publishable Key.","Justice-এ যোগ দিন":"Join Justice","নিরাপদ অ্যাকাউন্ট":"Secure account","ইমেইল":"Email","পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)":"Password (at least 6 characters)","অপেক্ষা করুন…":"Please wait…","অ্যাকাউন্ট তৈরি":"Create account","নতুন অ্যাকাউন্ট খুলুন":"Create a new account","আগে অ্যাকাউন্ট আছে? লগইন করুন":"Already have an account? Log in","অ্যাকাউন্ট নিষ্ক্রিয় আছে।":"Your account is inactive.","আবার চালু করুন":"Reactivate","আপনার মতামত বা অভিজ্ঞতা লিখুন…":"Write your opinion or experience…","ছবি / গান / ভিডিও":"Photo / audio / video","উৎস":"Source","নিজের তৈরি":"Original","অন্যান্য / অজানা":"Other / unknown","পাবলিক":"Public","শুধু অনুসারী":"Followers only","শুধু আমি":"Only me","পোস্ট করুন":"Publish post","সর্বশেষ পোস্ট":"Latest posts","সাম্প্রতিক ৫০টি পোস্ট":"Latest 50 posts","সাইন ইন করলে ফিড দেখতে পারবেন":"Sign in to view the feed","ব্যবহারকারী":"User","এই পোস্টের প্রাইভেসি পরিবর্তন করুন":"Change this post’s privacy","পোস্টের প্রাইভেসি পরিবর্তন":"Change post privacy","ঘোষিত উৎস: ":"Declared source: ","AI ও কপিরাইট যাচাই বাকি":"AI and copyright review pending","পরীক্ষাধীন":"Under review","লাইক":"Likes","মন্তব্য":"Comments","পাঠানো হচ্ছে…":"Sending…","মন্তব্য লিখুন":"Write a comment","আপনার মন্তব্য লিখুন…":"Write your comment…","এখনো কোনো পোস্ট নেই। প্রথম পোস্টটি আপনিই করুন।":"No posts yet. Be the first to publish.","আইন ও ধারা":"Laws and sections","বাংলাদেশের আইন, অধ্যায় ও ধারা খুঁজুন।":"Search Bangladesh laws, chapters, and sections.","আইন সূচি":"Law index","আইনের নাম লিখে খুঁজুন…":"Search by law name…","আইনের নাম খুঁজুন":"Search law names","আইন ও ধারা দেখুন ↗":"View law and sections ↗","এই প্রাথমিক সূচিতে মেলেনি। সরকারি আইনভান্ডারে সব আইন ও ধারা খুঁজুন।":"No match in this preliminary index. Search all laws and sections in the official legal database.","সম্পূর্ণ ও হালনাগাদ আইনপাঠ":"Complete and updated legal texts","সব আইন, অধ্যায় ও ধারার পূর্ণ পাঠ এবং সংশোধনী যাচাই করতে আইন মন্ত্রণালয়ের সরকারি ডাটাবেস ব্যবহার করুন।":"Use the Ministry of Law’s official database to check full texts of laws, chapters, sections, and amendments.","সরকারি Laws of Bangladesh খুলুন ↗":"Open official Laws of Bangladesh ↗","বাংলাদেশ কোড দেখুন":"View Bangladesh Code","আইন পরিবর্তিত হতে পারে। এখানে দেখানো তালিকাটি প্রাথমিক সূচি, সম্পূর্ণ আইনভান্ডার নয়। আইনি সিদ্ধান্তের আগে সরকারি ওয়েবসাইটে সর্বশেষ সংশোধিত মূল আইন যাচাই করুন। এটি আইনজীবীর পরামর্শের বিকল্প নয়।":"Laws may change. This is a preliminary index, not a complete legal library. Verify the latest amended law on the official website before making legal decisions. This is not a substitute for legal advice.","দায়িত্বশীলভাবে শেয়ার করুন":"Share responsibly","অপ্রমাণিত অভিযোগকে সত্য হিসেবে উপস্থাপন করবেন না। কারও ঠিকানা, ফোন নম্বর বা ব্যক্তিগত নথি অনুমতি ছাড়া প্রকাশ করবেন না। হুমকি, হয়রানি ও ঘৃণামূলক বক্তব্য গ্রহণযোগ্য নয়।":"Do not present unverified allegations as facts. Do not share anyone’s address, phone number, or private documents without permission. Threats, harassment, and hate speech are not allowed.","একটি কমিউনিটি-ভিত্তিক সামাজিক যোগাযোগমাধ্যম।":"A community-based social network.","নিরাপত্তা আগে":"Safety first","সবার মত প্রকাশের অধিকার":"Everyone’s right to speak","তথ্য যাচাই ও দায়িত্বশীলতা":"Verification and responsibility","কমিউনিটি":"Communities","গ্রুপ ও কমিউনিটি ফিচার ব্যবহার করতে মূল মেনু থেকে Groups নির্বাচন করুন।":"Open Groups from the main menu to access community features.","সার্ভিস অবস্থা":"Service status","ওয়েব অ্যাপ চালু আছে":"Web app is online","কিছু ফিচার পরীক্ষাধীন বা ধাপে ধাপে উন্নত করা হচ্ছে।":"Some features are still being tested or improved in stages.","অ্যাকাউন্ট সেটিংস":"Account settings","বন্ধ করুন":"Close","প্রোফাইল ছবি":"Profile photo","আপনার নাম":"Your name","যে নামে পরিচিত হতে চান":"Your preferred display name","ইউজারনেম":"Username","যেমন: milon_islam":"e.g. milon_islam","ইংরেজি অক্ষর, সংখ্যা, আন্ডারস্কোর ও ডট ব্যবহার করুন।":"Use English letters, numbers, underscores, and periods.","নিজের পরিচিতি":"About you","আপনার সম্পর্কে সংক্ষেপে লিখুন":"Write a short introduction","পোস্টের ডিফল্ট গোপনীয়তা":"Default post privacy","নতুন পোস্টের জন্য কারা দেখতে পারবেন তা বেছে নিন।":"Choose who can see your new posts.","পাবলিক: সবাই দেখতে পারবেন":"Public: visible to everyone","ভাষা ও অঞ্চল":"Language and region","ইন্টারফেসের ভাষা":"Interface language","এটি আপনার ভাষার পছন্দ সংরক্ষণ করবে। কিছু অংশে অনুবাদ সম্পন্ন না হওয়া পর্যন্ত বাংলা লেখা দেখা যেতে পারে।":"Your language preference will be saved. Some sections may still appear in Bengali while translations are being completed.","অঞ্চল / দেশ":"Region / country","বাংলাদেশ":"Bangladesh","ভারত":"India","আন্তর্জাতিক":"International","নোটিফিকেশন":"Notifications","অ্যাপ নোটিফিকেশন":"In-app notifications","ইমেইল নোটিফিকেশন পছন্দ":"Email notification preferences","প্রাইভেসি ও নিরাপত্তা":"Privacy and security","পোস্টের দর্শক নিয়ন্ত্রণ করুন এবং ব্যক্তিগত তথ্য প্রকাশে সতর্ক থাকুন।":"Control your post audience and be careful when sharing personal information.","অ্যাকাউন্ট নিষ্ক্রিয়":"Deactivate account","বাতিল":"Cancel","পরিবর্তন সংরক্ষণ করুন":"Save changes","সংরক্ষণ হচ্ছে…":"Saving…","পাসওয়ার্ড পরিবর্তন":"Change password","নতুন পাসওয়ার্ড":"New password","পাসওয়ার্ড আবার লিখুন":"Confirm password","পাসওয়ার্ড আপডেট":"Update password","অনুগ্রহ করে অপেক্ষা করুন…":"Please wait…","কমিউনিটি নীতিমালা":"Community guidelines","ঘোষিত উৎস:":"Declared source:","কনটেন্টের ঘোষিত উৎস":"Declared content source","অজানা":"Unknown","বাংলা / EN":"বাংলা / EN","নিউজ ফিড":"News feed","মেসেজ":"Messages","বাংলাদেশের সংবিধান":"Constitution of Bangladesh","সাংবিধানিক আইন":"Constitutional law","মৌলিক অধিকার, রাষ্ট্র পরিচালনার মূলনীতি ও রাষ্ট্রীয় কাঠামো":"Fundamental rights, principles of state policy, and state structure","দণ্ডবিধি, ১৮৬০":"Penal Code, 1860","ফৌজদারি আইন":"Criminal law","অপরাধের সংজ্ঞা ও শাস্তি":"Definitions of offences and punishments","ফৌজদারি কার্যবিধি, ১৮৯৮":"Code of Criminal Procedure, 1898","তদন্ত, গ্রেপ্তার, বিচার ও জামিনের প্রক্রিয়া":"Procedures for investigation, arrest, trial, and bail","দেওয়ানি কার্যবিধি, ১৯০৮":"Code of Civil Procedure, 1908","দেওয়ানি আইন":"Civil law","দেওয়ানি মামলা পরিচালনার পদ্ধতি":"Procedure for conducting civil cases","সাক্ষ্য আইন, ১৮৭২":"Evidence Act, 1872","প্রমাণ ও সাক্ষ্য":"Evidence and testimony","আদালতে সাক্ষ্য ও প্রমাণ গ্রহণের নিয়ম":"Rules for admitting testimony and evidence in court","চুক্তি আইন, ১৮৭২":"Contract Act, 1872","চুক্তি ও বাণিজ্য":"Contracts and commerce","চুক্তির বৈধতা ও দায়বদ্ধতা":"Validity of contracts and obligations","তামাদি আইন, ১৯০৮":"Limitation Act, 1908","মামলা দায়েরের সময়সীমা":"Time limits for filing cases","সম্পত্তি হস্তান্তর আইন, ১৮৮২":"Transfer of Property Act, 1882","সম্পত্তি আইন":"Property law","স্থাবর সম্পত্তি হস্তান্তরের বিধান":"Provisions for transfer of immovable property","বাংলাদেশ শ্রম আইন, ২০০৬":"Bangladesh Labour Act, 2006","শ্রম ও কর্মসংস্থান":"Labour and employment","শ্রমিকের অধিকার ও কর্মক্ষেত্রের বিধান":"Workers’ rights and workplace provisions","শিশু আইন, ২০১৩":"Children Act, 2013","শিশু অধিকার":"Children’s rights","শিশুর সুরক্ষা ও বিচারব্যবস্থা":"Child protection and juvenile justice","পারিবারিক সহিংসতা (প্রতিরোধ ও সুরক্ষা) আইন, ২০১০":"Domestic Violence (Prevention and Protection) Act, 2010","নারী ও পরিবার":"Women and family","পারিবারিক সহিংসতা প্রতিরোধ ও সুরক্ষা":"Prevention of and protection from domestic violence","ভোক্তা অধিকার সংরক্ষণ আইন, ২০০৯":"Consumers’ Right Protection Act, 2009","ভোক্তা অধিকার":"Consumer rights","ভোক্তার অধিকার ও প্রতিকার":"Consumer rights and remedies","আইন পরিবর্তিত হতে পারে। এখানে দেখানো তালিকাটি প্রাথমিক সূচি, সম্পূর্ণ আইনভান্ডার নয়। আইনি সিদ্ধান্তের আগে সরকারি ওয়েবসাইটে সর্বশেষ সংশোধিত মূল আইন যাচাই করুন। এটি আইনজীবীর পরামর্শের বিকল্প নয়.":"Laws may change. This is a preliminary index, not a complete legal library. Verify the latest amended law on the official website before making legal decisions. This is not a substitute for legal advice.","পোস্টের গোপনীয়তা":"Post privacy","বাংলা":"বাংলা"}
Object.assign(translations, {"ভালো লেগেছে":"Like","ভালোবাসা":"Love","হাসি":"Haha","অবাক":"Wow","দুঃখ":"Sad","রাগ":"Angry","যত্ন":"Care","প্রার্থনা":"Pray","তালি":"Clap","দারুণ":"Awesome","উদযাপন":"Celebrate","মুগ্ধ":"Heart eyes","খুশি":"Smile","ভাবছি":"Thinking","কুল":"Cool","একদম ঠিক":"Exactly","শক্তি":"Strong","সমর্থন":"Support","ঘুম পাচ্ছে":"Sleepy","চমকে গেছি":"Shocked","পর্যালোচনার অপেক্ষায়":"Pending review","অনুমোদিত":"Approved","প্রত্যাখ্যাত":"Rejected","চলমান":"Active","বিরতিতে":"Paused","সম্পন্ন":"Completed","সব বিজ্ঞাপন":"All ads","বিজ্ঞাপনের তালিকা লোড হয়নি: ":"Could not load ads: ","প্রত্যাখ্যানের কারণ লিখুন (ঐচ্ছিক):":"Enter a reason for rejection (optional):","এই বিজ্ঞাপন অনুমোদন করবেন?":"Approve this ad?","এই বিজ্ঞাপন প্রত্যাখ্যান করবেন?":"Reject this ad?","বিজ্ঞাপনটি চালু করবেন?":"Activate this ad?","বিজ্ঞাপনটি বিরতি দেবেন?":"Pause this ad?","পরিবর্তন সংরক্ষণ হয়নি:":"Could not save changes: ","অনুমতি নেই অথবা বিজ্ঞাপনটি পাওয়া যায়নি।":"Permission denied or ad not found.","বিজ্ঞাপনের অবস্থা আপডেট হয়েছে।":"Ad status updated.","বিজ্ঞাপন যাচাই, অনুমোদন ও নিয়ন্ত্রণ":"Review, approve, and manage advertisements","বন্ধ করুন":"Close","অ্যাডমিন অনুমতি নেই":"Admin access denied","এই অ্যাকাউন্টটি Ad Center Admin হিসেবে নিবন্ধিত নয়। নিরাপত্তার কারণে বিজ্ঞাপনের তালিকা দেখানো হয়নি।":"This account is not registered as an Ad Center Admin. The ad list is hidden for security reasons.","মোট ক্যাম্পেইন":"Total campaigns","পর্যালোচনা বাকি":"Pending review","চলমান বিজ্ঞাপন":"Active ads","মোট নির্ধারিত বাজেট":"Total allocated budget","বিজ্ঞাপন ব্যবস্থাপনা":"Ad management","প্রতিটি বিজ্ঞাপনের তথ্য যাচাই করে সিদ্ধান্ত নিন।":"Review each ad's information before making a decision.","রিফ্রেশ":"Refresh","শিরোনাম, বিবরণ, লোকেশন বা Advertiser ID দিয়ে খুঁজুন":"Search by title, description, location, or Advertiser ID","বিজ্ঞাপনের তালিকা লোড হচ্ছে…":"Loading ads…","এই ফিল্টারে কোনো বিজ্ঞাপন নেই":"No ads match this filter","লোকেশন:":"Location:","বাজেট:":"Budget:","দৈনিক":"Daily","সময়:":"Date range:","জমা:":"Submitted:","বিজ্ঞাপনের গন্তব্য দেখুন":"View ad destination","ভিউ":"Views","ক্লিক":"Clicks","রিভিউ নোট:":"Review note:","সর্বশেষ পর্যালোচনা:":"Last reviewed:","অনুমোদন":"Approve","প্রত্যাখ্যান":"Reject","চালু করুন":"Activate","বিরতি দিন":"Pause","আবার চালু করুন":"Reactivate","সংরক্ষণ হচ্ছে…":"Saving…","নোট: অনুমোদন মানে বিজ্ঞাপন প্রচারের অনুমতি। বিজ্ঞাপনের বাস্তব ডেলিভারি, পেমেন্ট ও ভিউ/ক্লিক ট্র্যাকিং আলাদা করে সংযুক্ত করতে হবে।":"Note: Approval permits ad promotion. Actual ad delivery, payments, and view/click tracking must be integrated separately.","বিজ্ঞাপনের তথ্য লোড করা যায়নি: ":"Could not load ad information: ","বিজ্ঞাপনের গন্তব্য ও ছবির লিংক সঠিক http/https URL হতে হবে।":"The ad destination and image links must be valid http/https URLs.","দৈনিক বাজেট কমপক্ষে ৳৫০ এবং মোট বাজেট দৈনিক বাজেটের সমান বা বেশি হতে হবে।":"The daily budget must be at least BDT 50, and the total budget must be equal to or greater than the daily budget.","শেষের তারিখ শুরুর তারিখের আগে হতে পারবে না।":"The end date cannot be earlier than the start date.","বিজ্ঞাপন জমা দেওয়া যায়নি: ":"Could not submit ad: ","বিজ্ঞাপন পর্যালোচনার জন্য জমা হয়েছে।":"Ad submitted for review.","এই বিজ্ঞাপনটি মুছে ফেলবেন?":"Delete this ad?","বিজ্ঞাপন মুছতে সমস্যা হয়েছে: ":"Could not delete ad: ","বিজ্ঞাপনটি মুছে ফেলা হয়েছে।":"Ad deleted.","আপনার বিজ্ঞাপন তৈরি ও পরিচালনা করুন":"Create and manage your ads","বিজ্ঞাপন নীতিমালা:":"Advertising policy:","জমা দেওয়া বিজ্ঞাপন প্রথমে পর্যালোচনা করা হবে। এই সংস্করণে অনলাইন পেমেন্ট, বিজ্ঞাপন চালু করা এবং প্রকৃত ভিউ/ক্লিক গণনা এখনো সংযুক্ত নয়। অনুমোদন না পাওয়া পর্যন্ত বিজ্ঞাপন প্রচার হবে না।":"Submitted ads are reviewed first. Online payments, ad activation, and actual view/click tracking are not yet integrated in this version. Ads will not run until approved.","মোট ভিউ":"Total views","মোট ক্লিক":"Total clicks","আপনার বিজ্ঞাপন":"Your ads","প্রতিটি ক্যাম্পেইনের অবস্থা ও পরিসংখ্যান দেখুন।":"View each campaign's status and statistics.","ফর্ম বন্ধ করুন":"Close form","বিজ্ঞাপন তৈরি করুন":"Create ad","নতুন বিজ্ঞাপন ক্যাম্পেইন":"New ad campaign","বিজ্ঞাপনের শিরোনাম":"Ad title","আপনার পণ্য বা সেবার নাম":"Name of your product or service","বিজ্ঞাপনের বিবরণ":"Ad description","বিজ্ঞাপন সম্পর্কে সংক্ষেপে লিখুন":"Briefly describe your ad","ছবির URL (ঐচ্ছিক)":"Image URL (optional)","গন্তব্য লিংক":"Destination link","বিজ্ঞাপনের স্থান":"Ad placement","টার্গেট লোকেশন":"Target location","দৈনিক বাজেট (BDT)":"Daily budget (BDT)","মোট বাজেট (BDT)":"Total budget (BDT)","শুরুর তারিখ":"Start date","শেষের তারিখ":"End date","বাতিল":"Cancel","জমা হচ্ছে…":"Submitting…","পর্যালোচনার জন্য জমা দিন":"Submit for review","বিজ্ঞাপনের তথ্য লোড হচ্ছে…":"Loading ad information…","এখনো কোনো বিজ্ঞাপন নেই":"No ads yet","প্রথম বিজ্ঞাপন ক্যাম্পেইন তৈরি করতে উপরের বাটনে চাপ দিন।":"Click the button above to create your first ad campaign.","Supabase সংযোগ পাওয়া যায়নি।":"Supabase connection is unavailable.","Admin তথ্য লোড করা যায়নি।":"Could not load admin data.","ব্যবহারকারী":"User","পোস্ট":"Posts","মন্তব্য":"Comments","ফেস যাচাই":"Face verification","আয় ও উত্তোলন":"Earnings and withdrawals","অ্যাক্টিভিটি লগ":"Activity log","ব্যবহারকারী, পোস্ট, মন্তব্য ও ফেস ভেরিফিকেশন পরিচালনা করুন।":"Manage users, posts, comments, and face verification.","ফিডে ফিরে যান":"Return to feed","মোট ব্যবহারকারী":"Total users","ব্যান করা":"Banned","অপেক্ষমাণ ফেস আবেদন":"Pending face verification requests","নাম, ইমেইল, ইউজারনেম বা User ID খুঁজুন":"Search name, email, username, or User ID","পোস্ট বা User ID খুঁজুন":"Search posts or User ID","মন্তব্য বা User ID খুঁজুন":"Search comments or User ID","আবেদন বা User ID খুঁজুন":"Search requests or User ID","Admin তথ্য লোড হচ্ছে…":"Loading admin data…","প্রবেশাধিকার নেই":"Access denied","নাম নেই":"No name","ইমেইল নেই":"No email","username নেই":"No username","তৈরি:":"Created:","শেষ লগইন:":"Last login:","কারণ:":"Reason:","Trash অ্যাকাউন্ট":"Trashed accounts","আপনি":"You","Supabase সংযোগ পাওয়া যায়নি।":"Supabase connection is unavailable.","Memories লোড করা যায়নি।":"Could not load memories.","বছর আগে":"years ago","এই দিনে আপনার শেয়ার করা পুরোনো পোস্টগুলো":"Your past posts from this day","এই দিনে":"On this day","লোড হচ্ছে":"Loading","আপনার স্মৃতিগুলো খোঁজা হচ্ছে…":"Looking for your memories…","আজকের দিনে কোনো স্মৃতি পাওয়া যায়নি":"No memories found for today","আগের কোনো বছরে এই দিনে আপনার পোস্ট থাকলে এখানে দেখা যাবে।":"If you shared a post on this date in a previous year, it will appear here.","শুধু আমি":"Only me","শুধু অনুসারী":"Followers only","পাবলিক":"Public","পুরোনো পোস্টের ছবি":"Image from an old post","সংযুক্ত মিডিয়া খুলুন":"Open attached media","এখানে শুধু আপনার নিজের পোস্ট দেখানো হয়। পোস্টের মূল গোপনীয়তা অপরিবর্তিত থাকে। সর্বোচ্চ সাম্প্রতিক ৫০০টি পোস্ট পরীক্ষা করা হয়।":"Only your own posts are shown here. Original post privacy settings remain unchanged. Up to the 500 most recent posts are checked.","রঙের থিম":"Color theme","লাইট থিম":"Light theme","ডার্ক থিম":"Dark theme","সিস্টেম থিম":"System theme","অ্যাকসেন্ট কালার":"Accent color","চ্যাট ব্যাকগ্রাউন্ড":"Chat background","গ্রেডিয়েন্ট ব্যাকগ্রাউন্ড":"Gradient background","কাস্টম ওয়ালপেপার":"Custom wallpaper","কনট্রাস্ট মোড":"Contrast mode","রঙের তীব্রতা":"Color intensity","মেসেজ অ্যানিমেশন":"Message animation","চ্যাট ওপেন অ্যানিমেশন":"Chat opening animation","বাবল প্রবেশ অ্যানিমেশন":"Bubble entrance animation","রিঅ্যাকশন অ্যানিমেশন":"Reaction animation","ইমোজি অ্যানিমেশন":"Emoji animation","লোডিং অ্যানিমেশন":"Loading animation","পেজ ট্রানজিশন":"Page transition","হোভার ইফেক্ট":"Hover effect","বাটন প্রেস অ্যানিমেশন":"Button press animation","অ্যানিমেশন গতি":"Animation speed","বাংলা ফন্ট":"Bengali font","ইংরেজি ফন্ট":"English font","ফন্ট সাইজ":"Font size","ফন্ট ওজন":"Font weight","লাইন স্পেসিং":"Line spacing","অক্ষরের ব্যবধান":"Letter spacing","মেসেজ টাইম ফন্ট":"Message timestamp font","নাম প্রদর্শনের ফন্ট":"Name display font","ইনপুট ফন্ট":"Input font","ফন্ট স্মুথিং":"Font smoothing","বাবল ডিজাইন":"Bubble design","বাবলের গোলাকার কোণা":"Bubble corner radius","বাবলের ছায়া":"Bubble shadow","নিজের মেসেজের রঙ":"Your message color","অন্যের মেসেজের রঙ":"Other users' message color","বাবলের সর্বোচ্চ প্রস্থ":"Maximum bubble width","কমপ্যাক্ট বাবল":"Compact bubbles","মেসেজ গ্রুপিং":"Message grouping","বাবল বর্ডার":"Bubble border","বাবল ট্রান্সপারেন্সি":"Bubble transparency","ডিফল্ট ব্যাকগ্রাউন্ড":"Default background","নিজস্ব ছবি ব্যাকগ্রাউন্ড":"Custom image background","প্যাটার্ন ব্যাকগ্রাউন্ড":"Pattern background","ব্যাকগ্রাউন্ড ব্লার":"Background blur","ব্যাকগ্রাউন্ড ডিম":"Background dim","ব্যাকগ্রাউন্ড ফিট":"Background fit","ব্যাকগ্রাউন্ড পজিশন":"Background position","ব্যাকগ্রাউন্ড রিপিট":"Background repeat","ব্যাকগ্রাউন্ড অ্যানিমেশন":"Background animation","প্রতি চ্যাটে আলাদা ব্যাকগ্রাউন্ড":"Separate background for each chat","নতুন মেসেজ অ্যালার্ট":"New message alert","ডেস্কটপ নোটিফিকেশন":"Desktop notifications","ইন-অ্যাপ অ্যালার্ট":"In-app alerts","অ্যালার্ট সাউন্ড":"Alert sound","সাউন্ড ভলিউম":"Sound volume","ভাইব্রেশন":"Vibration","মেনশন অ্যালার্ট":"Mention alerts","গ্রুপ অ্যালার্ট":"Group alerts","নোটিফিকেশন প্রিভিউ":"Notification preview","নীরব সময়সূচি":"Quiet hours schedule","অনলাইন স্ট্যাটাস":"Online status","লাস্ট সিন":"Last seen","রিড রিসিপ্ট":"Read receipts","টাইপিং ইন্ডিকেটর":"Typing indicator","প্রোফাইল ছবি দৃশ্যমানতা":"Profile photo visibility","মেসেজ প্রিভিউ গোপন":"Hide message previews","স্ক্রিন লক":"Screen lock","অজানা ব্যক্তির মেসেজ":"Messages from unknown people","ব্লক কন্ট্রোল":"Block controls","রিপোর্ট শর্টকাট":"Report shortcut","এন্টার দিয়ে পাঠানো":"Send with Enter","Shift+Enter নতুন লাইন":"Shift+Enter for a new line","টাইপিং সাজেশন":"Typing suggestions","অটো-ক্যাপিটালাইজেশন":"Auto-capitalization","বানান সহায়তা":"Spell check","লেখার দিক":"Text direction","ড্রাফট অটো সেভ":"Auto-save drafts","ইনপুট বক্স উচ্চতা":"Input box height","কুইক রিপ্লাই":"Quick replies","ইমোজি পিকার":"Emoji picker","রিঅ্যাকশন পিকার":"Reaction picker","প্রিয় ইমোজি":"Favorite emojis","রিঅ্যাকশন কাউন্টার":"Reaction counter","অ্যানিমেটেড ইমোজি":"Animated emojis","ইমোজি সাইজ":"Emoji size","ইমোজি সাজেশন":"Emoji suggestions","কাস্টম রিঅ্যাকশন":"Custom reactions","ডিফল্ট রিঅ্যাকশন":"Default reaction","রিঅ্যাকশন নোটিফিকেশন":"Reaction notifications","ছবি প্রিভিউ":"Image preview","ভিডিও অটো প্লে":"Video autoplay","ভিডিও কোয়ালিটি":"Video quality","অডিও প্লেয়ার":"Audio player","ভয়েস মেসেজ কন্ট্রোল":"Voice message controls","ফাইল প্রিভিউ":"File preview","মিডিয়া ডাউনলোড":"Media downloads","মিডিয়া অটো লোড":"Auto-load media","লিংক প্রিভিউ":"Link preview","গ্যালারি লেআউট":"Gallery layout","রিপ্লাই বাটন":"Reply button","ফরওয়ার্ড বাটন":"Forward button","এডিট মেসেজ":"Edit message","ডিলিট মেসেজ":"Delete message","কপি মেসেজ":"Copy message","সিলেক্ট মেসেজ":"Select message","পিন মেসেজ":"Pin message","স্টার মেসেজ":"Star message","শেয়ার মেসেজ":"Share message","অ্যাকশন মেনু":"Action menu","ইনবক্স লেআউট":"Inbox layout","চ্যাট হেডার":"Chat header","প্রোফাইল অ্যাভাটার":"Profile avatar","অ্যাভাটার সাইজ":"Avatar size","চ্যাট তালিকার ঘনত্ব":"Chat list density","শেষ মেসেজ প্রিভিউ":"Last message preview","সময় প্রদর্শন":"Time display","তারিখ বিভাজক":"Date separator","অপঠিত কাউন্টার":"Unread counter","ফেভারিট চ্যাট":"Favorite chats","মেসেজ সার্চ":"Message search","তারিখ দিয়ে ফিল্টার":"Filter by date","মিডিয়া ফিল্টার":"Media filter","ফাইল ফিল্টার":"File filter","লিংক ফিল্টার":"Link filter","চ্যাট আর্কাইভ":"Archive chats","চ্যাট পিন":"Pin chats","চ্যাট ফোল্ডার":"Chat folders","কাস্টম লেবেল":"Custom labels","সার্চ হিস্ট্রি":"Search history","বড় লেখা":"Larger text","উচ্চ কনট্রাস্ট":"High contrast","কিবোর্ড নেভিগেশন":"Keyboard navigation","স্ক্রিন রিডার লেবেল":"Screen reader labels","কম অ্যানিমেশন":"Reduced motion","ফোকাস হাইলাইট":"Focus highlight","রঙ ছাড়া স্ট্যাটাস":"Status without color","সহজ আইকন":"Simplified icons","বড় টাচ টার্গেট":"Larger touch targets","ক্যাপশন সহায়তা":"Caption support","ইন্টারফেস বাংলা":"Bengali interface","ইন্টারফেস English":"English interface","বাংলা তারিখ":"Bengali dates","ইংরেজি তারিখ":"English dates","১২ ঘণ্টার সময়":"12-hour time","২৪ ঘণ্টার সময়":"24-hour time","বাংলা সংখ্যা":"Bengali numerals","ইংরেজি সংখ্যা":"English numerals","স্বয়ংক্রিয় ভাষা":"Automatic language","প্রতি চ্যাটে ভাষা":"Language per chat","কল নোটিফিকেশন":"Call notifications","ইনকামিং কল সাউন্ড":"Incoming call sound","কল ভাইব্রেশন":"Call vibration","কল স্ক্রিন থিম":"Call screen theme","মাইক্রোফোন স্ট্যাটাস":"Microphone status","ক্যামেরা স্ট্যাটাস":"Camera status","অনলাইন ব্যাজ":"Online badge","ডু নট ডিস্টার্ব":"Do not disturb","কল প্রিভিউ":"Call preview","কল কন্ট্রোল":"Call controls","ডেটা সেভার":"Data saver","ছবি অটো ডাউনলোড":"Auto-download images","ভিডিও অটো ডাউনলোড":"Auto-download videos","ফাইল ডাউনলোড সতর্কতা":"File download warning","ক্যাশ কন্ট্রোল":"Cache controls","স্টোরেজ তথ্য":"Storage information","মিডিয়া অটো ক্লিন":"Auto-clean media","লো ডেটা মোড":"Low data mode","আপলোড কোয়ালিটি":"Upload quality","ডাউনলোড কোয়ালিটি":"Download quality","কুইক সার্চ শর্টকাট":"Quick search shortcut","নতুন চ্যাট শর্টকাট":"New chat shortcut","ইমোজি শর্টকাট":"Emoji shortcut","মেসেজ পাঠানোর শর্টকাট":"Send message shortcut","চ্যাট বন্ধ শর্টকাট":"Close chat shortcut","পরবর্তী চ্যাট শর্টকাট":"Next chat shortcut","আগের চ্যাট শর্টকাট":"Previous chat shortcut","রিপ্লাই শর্টকাট":"Reply shortcut","মেসেজ কপি শর্টকাট":"Copy message shortcut","শর্টকাট সহায়িকা":"Shortcut guide","নিজস্ব চ্যাট নাম":"Custom chat name","প্রিয় চ্যাট রঙ":"Favorite chat color","কাস্টম চ্যাট আইকন":"Custom chat icon","নিজস্ব স্ট্যাটাস":"Custom status","চ্যাট নোট":"Chat notes","কাস্টম সিগনেচার":"Custom signature","প্রোফাইল ব্যাজ":"Profile badge","চ্যাট ওয়ালপেপার প্রিসেট":"Chat wallpaper preset","ব্যক্তিগত প্রিসেট":"Personal preset","সব চ্যাটে প্রয়োগ":"Apply to all chats","সেটিংস সিঙ্ক":"Sync settings","ডিফল্ট সেটিংস":"Default settings","সেটিংস এক্সপোর্ট":"Export settings","সেটিংস ইমপোর্ট":"Import settings","পরিবর্তনের ইতিহাস":"Change history","প্রিভিউ মোড":"Preview mode","পরীক্ষামূলক ফিচার":"Experimental features","নেটওয়ার্ক অবস্থা":"Network status","অ্যাপ ভার্সন তথ্য":"App version information","সব সেটিংস রিসেট":"Reset all settings","মিডিয়া মেসেজ":"Media message","গ্রুপ: ":"Group: ","অজানা":"Unknown","মেসেজ সেটিংস ডিফল্টে ফিরিয়ে আনা হয়েছে।":"Message settings restored to defaults.","বন্ধুত্বের অনুরোধ পাঠানো হয়েছে।":"Friend request sent.","ফাইল ১৫ MB-এর কম হতে হবে।":"File must be smaller than 15 MB.","এই ফাইল ফরম্যাট সমর্থিত নয়।":"This file format is not supported.","এই মেসেজটি মুছে ফেলবেন?":"Delete this message?","গ্রুপ তৈরি হয়েছে।":"Group created.","গ্রুপে যোগ দিয়েছেন।":"You joined the group.","মেসেজ সেটিংস":"Message settings","টি কাস্টমাইজেশন, আপনার পছন্দ আপনার নিয়ন্ত্রণে":"customizations, your preferences are in your control","সেটিংস খুঁজুন / Search settings":"Search settings","বাংলা / English font":"English font","বাংলা":"Bengali","তথ্য লোড হচ্ছে…":"Loading information…","নাম বা ইউজারনেম খুঁজুন":"Search name or username","অনলাইনে":"Online","চ্যাট":"Chat","ফাইল খুলুন":"Open file","সংরক্ষণ":"Save","রিঅ্যাকশন দিন":"Add reaction","সম্পাদনা":"Edit","মুছুন":"Delete","সম্পাদিত":"Edited","মেসেজ লিখুন…":"Write a message…","কথোপকথন খুলুন অথবা Friends থেকে কাউকে Message করুন।":"Open a conversation or message someone from Friends.","গ্রুপে পোস্ট লিখুন…":"Write a post in the group…","গ্রুপের নাম":"Group name","গ্রুপের বিবরণ":"Group description","সব গ্রুপ":"All groups"})
Object.assign(translations, {"পোস্টের গোপনীয়তা আপডেট হয়েছে।":"Post privacy updated.","এই পোস্টটি স্থায়ীভাবে মুছে ফেলবেন?":"Permanently delete this post?","পোস্ট মুছে ফেলা হয়েছে।":"Post deleted.","ওভারভিউ":"Overview","কনটেন্ট":"Content","অ্যানালিটিক্স":"Analytics","অডিয়েন্স":"Audience","আয় ও মনিটাইজেশন":"Earnings & monetization","ফিরে যান":"Go back","আপনার ডেটা লোড হচ্ছে…":"Loading your data…","আপনার ক্রিয়েটর পারফরম্যান্স":"Your creator performance","আপনার পোস্ট, এনগেজমেন্ট ও অডিয়েন্সের সারসংক্ষেপ।":"An overview of your posts, engagement, and audience.","রিপোর্ট ডাউনলোড":"Download report","মোট পোস্ট":"Total posts","মোট লাইক":"Total likes","মোট মন্তব্য":"Total comments","ফলোয়ার":"Followers","সাম্প্রতিক পোস্ট কার্যক্রম":"Recent post activity","প্রতিদিন প্রকাশিত পোস্টের সংখ্যা।":"Number of posts published each day.","সেরা পারফর্ম করা পোস্ট":"Top-performing posts","মিডিয়া পোস্ট":"Media post","এখনো কোনো পোস্ট নেই।":"No posts yet.","কনটেন্ট ম্যানেজার":"Content manager","নিজের পোস্ট খুঁজুন, গোপনীয়তা পরিবর্তন করুন অথবা মুছুন।":"Find your posts, change their privacy, or delete them.","পোস্ট খুঁজুন…":"Search posts…","সব পোস্ট":"All posts","পাবলিক":"Public","শুধু আমি":"Only me","পোস্টের গোপনীয়তা":"Post privacy","মিডিয়া খুলুন":"Open media","পোস্ট মুছুন":"Delete post","কোনো পোস্ট পাওয়া যায়নি।":"No posts found.","পোস্ট ও এনগেজমেন্টের পরিমাপযোগ্য তথ্য।":"Measurable post and engagement data.","শেষ ৭ দিন":"Last 7 days","শেষ ৩০ দিন":"Last 30 days","আপনি যাদের ফলো করেন":"Following","পোস্ট প্রকাশের প্রবণতা":"Post publishing trends","পোস্ট ভিউ, রিচ, ওয়াচ টাইম ও ইমপ্রেশন এখনো সংগ্রহ করা হচ্ছে না। তাই এগুলো এখানে দেখানো হয়নি।":"Post views, reach, watch time, and impressions are not being collected yet, so they are not displayed here.","ফলো করছেন":"Following","সাম্প্রতিক ফলোয়ার":"Recent followers","এখনো কোনো ফলোয়ার পাওয়া যায়নি।":"No followers found yet.","যোগ্যতার হিসাব প্রতিদিনের চলমান শেষ ৩০ দিনের বৈধ পাবলিক ভিডিও ওয়াচ টাইম দিয়ে করা হয়। নিজের ভিডিও দেখা গণনা হয় না।":"Eligibility is calculated using valid public video watch time over the rolling last 30 days. Your own views are not counted.","শেষ ৩০ দিনের ওয়াচ টাইম":"Watch time in the last 30 days","ফলোয়ার অগ্রগতি":"Follower progress","ওয়াচ টাইম অগ্রগতি":"Watch time progress","আপনার মনিটাইজেশন আবেদন পর্যালোচনার অপেক্ষায় আছে।":"Your monetization application is pending review.","আপনার আবেদন অনুমোদিত হয়েছে। পেমেন্ট/আয়ের উৎস সক্রিয়করণ এখনো আলাদাভাবে সম্পন্ন করতে হবে।":"Your application has been approved. Payment and revenue-source activation must still be completed separately.","আগের আবেদনটি অনুমোদিত হয়নি। যোগ্যতার শর্ত পূরণ থাকলে আবার আবেদন করতে পারবেন.":"Your previous application was not approved. You can apply again if you meet the eligibility requirements.","আবেদন জমা হচ্ছে…":"Submitting application…","মনিটাইজেশনের জন্য আবেদন করুন":"Apply for monetization","যোগ্যতা পূরণ করলেই অর্থ প্রদান শুরু হয় না। আবেদন যাচাই, বিজ্ঞাপন/সাবস্ক্রিপশন আয়ের উৎস এবং পেমেন্ট ব্যবস্থা চালু হওয়ার পরই প্রকৃত আয় শুরু হবে। বৈধ ওয়াচ টাইম সার্ভারে গণনা হয়; একই দর্শক-ভিডিও জুটির জন্য দিনে সর্বোচ্চ ১ ঘণ্টা গণনা করা হয়।":"Meeting the eligibility criteria does not automatically start payments. Earnings begin only after application review, activation of advertising or subscription revenue sources, and payment setup. Valid watch time is calculated on the server, with a maximum of one hour per viewer-video pair per day.","পর্যালোচনাধীন":"Pending review","পরিশোধিত":"Paid","বাতিল":"Rejected","Finance তথ্য লোড হয়নি।":"Could not load finance data.","Finance action ব্যর্থ হয়েছে।":"Finance action failed.","Finance action সম্পন্ন হয়েছে।":"Finance action completed.","ক্রিয়েটরদের মোট ক্রেডিট":"Total creator credits","মোট পরিশোধ":"Total paid","Justice ULM-এর বিজ্ঞাপন আয়":"Justice ULM ad revenue","অপেক্ষমাণ উত্তোলন":"Pending withdrawals","ক্রিয়েটর মনিটাইজেশন আবেদন":"Creator monetization applications","ফলোয়ার:":"Followers:","ওয়াচ টাইম:":"Watch time:","ঘণ্টা":"hours","অনুমোদন":"Approve","বাতিলের কারণ লিখুন:":"Enter a reason for rejection:","এখনো কোনো মনিটাইজেশন আবেদন নেই।":"No monetization applications yet.","যাচাইকৃত বিজ্ঞাপন আয় বণ্টন":"Verified ad revenue distribution","বিজ্ঞাপন নেটওয়ার্ক/স্পনসর থেকে বাস্তবে পাওয়া অর্থই লিখুন। অনুমোদিত ক্রিয়েটরদের নির্বাচিত সময়ের বৈধ ওয়াচ-টাইম অনুপাতে ক্রিয়েটর অংশ ভাগ হবে। অবশিষ্ট অংশ Justice ULM-এর প্ল্যাটফর্ম আয়।":"Enter only revenue actually received from ad networks or sponsors. The creator share is distributed among approved creators in proportion to valid watch time during the selected period. The remainder is platform revenue for Justice ULM.","মোট প্রাপ্ত আয় (BDT)":"Total revenue received (BDT)","ক্রিয়েটর পুল (%)":"Creator pool (%)","সময় শুরু":"Period start","সময় শেষ":"Period end","ইউনিক রেফারেন্স":"Unique reference","নোট (ঐচ্ছিক)":"Note (optional)","প্রকৃত আয় বণ্টন করুন":"Distribute actual revenue","বিজ্ঞাপন আয় ব্যাচ":"Ad revenue batches","মোট":"Total","ক্রিয়েটর":"Creator","প্ল্যাটফর্ম":"Platform","থেকে":"to","ক্রিয়েটর ভাগ":"Creator share","এখনো কোনো আয় ব্যাচ রেকর্ড হয়নি।":"No revenue batches recorded yet.","উত্তোলনের আবেদন":"Withdrawal requests","ব্যাংক/মোবাইল পেমেন্টের Transaction ID লিখুন:":"Enter the bank/mobile payment transaction ID:","টাকা পাঠানো হয়েছে":"Payment sent","এখনো কোনো উত্তোলনের আবেদন নেই।":"No withdrawal requests yet.","ব্যাংক":"Bank","বিকাশ":"bKash","নগদ":"Nagad","রকেট":"Rocket","অনুমোদিত, পেমেন্ট বাকি":"Approved, payment pending","ওয়ালেট লোড করা যায়নি।":"Could not load wallet.","অনুরোধ সম্পন্ন হয়নি।":"Request could not be completed.","পেমেন্ট পদ্ধতি সংরক্ষণ হয়েছে।":"Payment method saved.","উত্তোলনের আবেদন জমা হয়েছে।":"Withdrawal request submitted.","আপনার যাচাইকৃত আয় ও উত্তোলনের হিসাব · BDT":"Your verified earnings and withdrawal summary · BDT","ওয়ালেট লোড হচ্ছে…":"Loading wallet…","ওয়ালেট তথ্য পাওয়া যায়নি।":"Wallet information unavailable.","মোট নেট ব্যালেন্স":"Total net balance","উত্তোলনের জন্য সংরক্ষিত":"Reserved for withdrawal","উত্তোলনযোগ্য":"Available to withdraw","মনিটাইজেশন অনুমোদিত না হওয়া পর্যন্ত আয় বণ্টন বা উত্তোলন চালু হবে না।":"Revenue distribution and withdrawals remain unavailable until monetization is approved.","পেমেন্ট পদ্ধতি যোগ করুন":"Add a payment method","পরিমাণ":"Amount","পেমেন্ট পদ্ধতি":"Payment method","অ্যাকাউন্ট নম্বর":"Account number","অ্যাকাউন্টের নাম":"Account holder name","সংরক্ষণ করুন":"Save","উত্তোলন করুন":"Withdraw","উত্তোলনের পরিমাণ":"Withdrawal amount","সর্বনিম্ন উত্তোলন":"Minimum withdrawal","উত্তোলনের ইতিহাস":"Withdrawal history","আয়ের ইতিহাস":"Earnings history","সব পণ্য":"All products","ইলেকট্রনিক্স":"Electronics","মোবাইল ও ট্যাবলেট":"Mobiles & tablets","কম্পিউটার ও ল্যাপটপ":"Computers & laptops","ফ্যাশন ও পোশাক":"Fashion & clothing","জুতা ও ব্যাগ":"Shoes & bags","ঘর ও আসবাবপত্র":"Home & furniture","রান্নাঘর ও গৃহস্থালি":"Kitchen & household","স্বাস্থ্য ও সৌন্দর্য":"Health & beauty","শিশু ও খেলনা":"Kids & toys","বই ও স্টেশনারি":"Books & stationery","খেলাধুলা ও আউটডোর":"Sports & outdoors","গাড়ি ও মোটরসাইকেল":"Cars & motorcycles","কৃষি ও বাগান":"Agriculture & gardening","খাদ্য ও পানীয়":"Food & beverages","হস্তশিল্প":"Handicrafts","সেবা":"Services","অন্যান্য":"Other","ঢাকা":"Dhaka","বাংলাদেশ":"Bangladesh","পণ্যের নাম, সঠিক দাম ও স্টক দিন।":"Enter a product name, a valid price, and stock quantity.","শুধু ছবি আপলোড করা যাবে।":"Only image files can be uploaded.","প্রতিটি ছবি ৫ MB-এর কম হতে হবে।":"Each image must be smaller than 5 MB.","পণ্যের তথ্য আপডেট হয়েছে।":"Product information updated.","আপনার পণ্য Marketplace-এ প্রকাশিত হয়েছে।":"Your product has been published on Marketplace.","পণ্য সংরক্ষণ করা যায়নি।":"Could not save product.","এই পণ্যটি মুছে ফেলবেন?":"Delete this product?","পণ্য মুছে ফেলা হয়েছে।":"Product deleted.","নাম, ফোন নম্বর ও ডেলিভারি ঠিকানা দিন।":"Enter your name, phone number, and delivery address.","স্টকের চেয়ে বেশি অর্ডার করা যাবে না।":"Order quantity cannot exceed available stock.","অর্ডার জমা হয়েছে। বিক্রেতা নিশ্চিত করলে অর্ডারের অবস্থা আপডেট হবে।":"Order submitted. The order status will update when the seller confirms it.","অর্ডারের অবস্থা আপডেট হয়েছে।":"Order status updated.","অপেক্ষমাণ":"Pending","নিশ্চিত":"Confirmed","পাঠানো হয়েছে":"Shipped","ডেলিভারি সম্পন্ন":"Delivered","পণ্য বিক্রি":"Sell product","কেনাকাটা":"Shop","আমার দোকান":"My store","আমার অর্ডার":"My orders","বিক্রির অর্ডার":"Sales orders","আপনার প্রয়োজনীয় সব পণ্য এক জায়গায়":"Everything you need in one place","নতুন ও ব্যবহৃত পণ্য খুঁজুন, অথবা নিজের পণ্য বিক্রি শুরু করুন।":"Find new and used products, or start selling your own.","পণ্যের নাম, ধরন বা এলাকা দিয়ে খুঁজুন":"Search by product name, type, or location","নতুন আগে":"Newest first","দাম কম আগে":"Lowest price first","দাম বেশি আগে":"Highest price first","পণ্য লোড হচ্ছে…":"Loading products…","নতুন":"New","ব্যবহৃত":"Used","রিফারবিশড":"Refurbished","বিক্রেতা:":"Seller:","এখনো কোনো পণ্য পাওয়া যায়নি":"No products found yet","সার্চ পরিবর্তন করুন অথবা প্রথম পণ্যটি তালিকাভুক্ত করুন।":"Change your search or list the first product.","পণ্য বিক্রি শুরু করুন":"Start selling","আপনার তালিকাভুক্ত পণ্য ও স্টক পরিচালনা করুন।":"Manage your listed products and inventory.","নতুন পণ্য":"New product","সক্রিয়":"Active","বিক্রি শেষ":"Sold out","আর্কাইভ":"Archived","সম্পাদনা":"Edit","মুছুন":"Delete","আপনি এখনো কোনো পণ্য যোগ করেননি।":"You have not added any products yet.","পণ্য সম্পাদনা":"Edit product","নতুন পণ্য বিক্রি করুন":"Sell a new product","পণ্যের নাম":"Product name","যেমন: Samsung Galaxy ফোন":"e.g. Samsung Galaxy phone","বিস্তারিত":"Description","পণ্যের অবস্থা, বৈশিষ্ট্য, ওয়ারেন্টি ইত্যাদি লিখুন":"Describe the product condition, features, warranty, etc.","ক্যাটাগরি":"Category","দাম (BDT)":"Price (BDT)","স্টক / পরিমাণ":"Stock / quantity","পণ্যের অবস্থা":"Product condition","এলাকা":"Location","পণ্যের ছবি (সর্বোচ্চ ৫ MB/ছবি)":"Product images (max 5 MB/image)","টি নতুন ছবি নির্বাচিত":"new image(s) selected","আগের ছবি:":"Previous images:","নতুন ছবি যোগ করলে থাকবে":"will remain when you add new images","আপডেট করুন":"Update","প্রকাশ করুন":"Publish","বিক্রেতা বিস্তারিত তথ্য যোগ করেননি।":"The seller has not provided a description.","এখনই অর্ডার করুন":"Order now","অর্ডার নিশ্চিত করুন":"Confirm order","আপনার নাম":"Your name","মোবাইল নম্বর":"Mobile number","ডেলিভারি ঠিকানা":"Delivery address","বাড়ি, রোড, এলাকা, জেলা":"House, road, area, district","অতিরিক্ত নির্দেশনা (ঐচ্ছিক)":"Additional instructions (optional)","পেমেন্ট: ক্যাশ অন ডেলিভারি (COD)। এখন অনলাইন পেমেন্ট চালু নেই।":"Payment: Cash on delivery (COD). Online payments are not available yet.","মোট পণ্যমূল্য":"Total product price","অর্ডার হচ্ছে…":"Placing order…","এখনো কোনো অর্ডার নেই":"No orders yet","পণ্য":"Product","পরিমাণ:":"Quantity:","ক্রেতা":"Buyer","ফোন:":"Phone:","ঠিকানা:":"Address:","অর্ডার বাতিল":"Cancel order","নিশ্চিত করুন":"Confirm","ওয়েবসাইটের ভাষা":"Website language"})
Object.assign(translations, {"KYC তথ্য লোড করা যায়নি: ":"Could not load KYC information: ","অ্যাডমিন তালিকা লোড করা যায়নি: ":"Could not load admin list: ","ক্যামেরা চালু করা যায়নি। ব্রাউজারের Camera permission দিন অথবা নিচের বিকল্পে সেলফি ছবি আপলোড করুন।":"Could not start the camera. Grant camera permission in your browser or upload a selfie using the option below.","ক্যামেরার ছবি প্রস্তুত হয়নি। আবার চেষ্টা করুন।":"Camera image is not ready. Please try again.","ছবি তৈরি করা যায়নি।":"Could not create the image.","সেলফি সংরক্ষণ করা যায়নি।":"Could not save the selfie.","ফেস ভেরিফিকেশন ছবি JPG, PNG বা WEBP হতে হবে এবং ৫ MB-এর মধ্যে রাখতে হবে।":"Face verification image must be JPG, PNG, or WEBP and smaller than 5 MB.","নিরাপদ আপলোড ব্যর্থ হয়েছে: ":"Secure upload failed: ","আবেদন জমা হয়নি: ":"Application was not submitted: ","আপনার ফেস ভেরিফিকেশন আবেদন জমা হয়েছে। অ্যাডমিন পর্যালোচনা করে সিদ্ধান্ত জানাবেন।":"Your face verification request has been submitted. An administrator will review it and notify you of the decision.","সিদ্ধান্ত সংরক্ষণ হয়নি: ":"Could not save the decision: ","পরিচয় যাচাই অনুমোদিত হয়েছে।":"Identity verification approved.","আবেদন বাতিল করা হয়েছে।":"Application rejected.","KYC তথ্য লোড হচ্ছে…":"Loading KYC information…","পরিচয় যাচাই অ্যাডমিন":"Identity Verification Admin","ম্যানুয়াল KYC পর্যালোচনা":"Manual KYC Review","ব্যবহারকারীর জমা দেওয়া ফেস ভেরিফিকেশন ছবি পর্যালোচনা করে অনুমোদন বা বাতিল করুন।":"Review submitted face verification images and approve or reject applications.","নিজের KYC আবেদন / সেলফি ক্যাপচার খুলুন":"Open my KYC application / selfie capture","অ্যাডমিন হিসেবে প্ল্যাটফর্মে প্রবেশ করুন":"Enter the platform as administrator","অপেক্ষমাণ ফেস যাচাই:":"Pending face verification:","এখন কোনো অপেক্ষমাণ আবেদন নেই।":"There are no pending applications.","পর্যালোচনাধীন":"Pending review","জমা:":"Submitted:","ফেস ভেরিফিকেশন ছবি":"Face verification image","আগের নোট:":"Previous note:","ঐচ্ছিক পর্যালোচনা নোট / বাতিলের কারণ":"Optional review note / reason for rejection","লগআউট":"Log out","নিরাপদ অ্যাকাউন্ট যাচাই":"Secure account verification","ফেস ভেরিফিকেশন":"Face verification","Justice ULM-এর কিছু সংরক্ষিত সুবিধা ব্যবহারের আগে পরিচয় যাচাই প্রয়োজন হতে পারে। সাধারণ পোস্ট, ছবি ও ভিডিও প্রকাশের জন্য KYC অনুমোদন বাধ্যতামূলক নয়। শুধু নিজের মুখের পরিষ্কার ছবি দিয়ে আবেদন জমা দিন। NID কার্ড, NID নম্বর বা অন্য কোনো পরিচয়পত্র লাগবে না। আপনার ছবি ব্যক্তিগত স্টোরেজে রাখা হবে এবং শুধু অনুমোদিত যাচাইকারী দেখতে পারবেন।":"Identity verification may be required before using certain protected Justice ULM features. KYC approval is not required to publish regular posts, photos, or videos. Submit a clear photo of your own face only. No NID card, NID number, or other identity document is required. Your photo will be stored privately and visible only to authorized reviewers.","অ্যাডমিন পর্যালোচনায় ফিরে যান":"Return to admin review","আপনার পরিচয় যাচাই সম্পন্ন হয়েছে।":"Your identity has been verified.","প্ল্যাটফর্মে প্রবেশ করুন":"Enter the platform","আপনার আবেদন পর্যালোচনাধীন। অ্যাডমিন অনুমোদন না দেওয়া পর্যন্ত সামাজিক ফিচার বন্ধ থাকবে।":"Your application is under review. Social features will remain unavailable until an administrator approves it.","আগের আবেদনটি অনুমোদিত হয়নি।":"Your previous application was not approved.","পরিষ্কার মুখের ছবি দিয়ে আবার আবেদন করুন।":"Submit a new application with a clear face photo.","আপনার মুখের ছবি দিয়ে ফেস ভেরিফিকেশন করুন":"Verify your identity using a face photo","ক্যামেরার দিকে সরাসরি তাকান। মুখ পরিষ্কারভাবে দেখা যেতে হবে। মাস্ক বা সানগ্লাস খুলে ছবি তুলুন। NID বা অন্য কোনো নথি দেবেন না।":"Look directly at the camera. Your face must be clearly visible. Remove your mask or sunglasses before taking the photo. Do not submit an NID or other document.","সেলফি ছবি প্রস্তুত:":"Selfie ready:","ছবি তুলুন":"Take photo","ক্যামেরা বন্ধ করুন":"Turn off camera","ক্যামেরা চালু করে সেলফি তুলুন":"Start camera and take a selfie","ক্যামেরা কাজ না করলে মুখের ছবি আপলোড করুন":"If the camera does not work, upload a face photo","আমি নিশ্চিত করছি যে ছবিটি আমার নিজের মুখের ছবি এবং ফেস ভেরিফিকেশনের জন্য এটি ব্যবহারে সম্মতি দিচ্ছি।":"I confirm that this is a photo of my own face and consent to its use for face verification.","নিরাপদে জমা হচ্ছে…":"Submitting securely…","ফেস ভেরিফিকেশন আবেদন জমা দিন":"Submit face verification request","গোপনীয়তা ও সীমাবদ্ধতা":"Privacy and limitations","এটি অ্যাডমিনের ম্যানুয়াল ফেস-ছবি পর্যালোচনা। এটি স্বয়ংক্রিয় Face ID, লাইভনেস ডিটেকশন বা সরকারি ডাটাবেস যাচাই নয়। কোনো NID বা ফিঙ্গারপ্রিন্ট তথ্য সংগ্রহ করা হয় না।":"This is a manual face-photo review by an administrator. It is not automated Face ID, liveness detection, or government database verification. No NID or fingerprint data is collected.","অ্যাডমিন অনুমতি":"Admin permission","ওয়ালেট লোড করা যায়নি।":"Could not load wallet.","অনুরোধ সম্পন্ন হয়নি।":"Request could not be completed.","পেমেন্ট পদ্ধতি সংরক্ষণ হয়েছে।":"Payment method saved.","উত্তোলনের আবেদন জমা হয়েছে।":"Withdrawal request submitted.","আপনার যাচাইকৃত আয় ও উত্তোলনের হিসাব · BDT":"Your verified earnings and withdrawal summary · BDT","ওয়ালেট লোড হচ্ছে…":"Loading wallet…","ওয়ালেট তথ্য পাওয়া যায়নি।":"Wallet information unavailable.","মোট নেট ব্যালেন্স":"Total net balance","উত্তোলনের জন্য সংরক্ষিত":"Reserved for withdrawal","উত্তোলনযোগ্য":"Available to withdraw","মনিটাইজেশন অনুমোদিত না হওয়া পর্যন্ত আয় বণ্টন বা উত্তোলন চালু হবে না।":"Revenue distribution and withdrawals are unavailable until monetization is approved.","পেমেন্ট পদ্ধতি যোগ করুন":"Add a payment method","অ্যাকাউন্টধারীর নাম":"Account holder name","ব্যাংক অ্যাকাউন্ট নম্বর":"Bank account number","মোবাইল অ্যাকাউন্ট নম্বর":"Mobile account number","ব্যাংকের নাম":"Bank name","শাখার নাম":"Branch name","Routing number (ঐচ্ছিক)":"Routing number (optional)","সংরক্ষণ হচ্ছে…":"Saving…","পেমেন্ট পদ্ধতি সংরক্ষণ":"Save payment method","পেমেন্ট তথ্য নিরাপদে সংরক্ষিত হবে। যোগ করার আগে KYC অনুমোদিত থাকতে হবে।":"Payment information will be stored securely. KYC approval is required before adding a payment method.","টাকা উত্তোলনের আবেদন":"Withdrawal request","পদ্ধতি নির্বাচন করুন":"Select a method","পরিমাণ (সর্বনিম্ন ৳৫০০)":"Amount (minimum BDT 500)","উত্তোলনের আবেদন করুন":"Request withdrawal","আবেদন Admin যাচাই করবেন। অনুমোদন ও প্রকৃত টাকা পাঠানোর পরেই ব্যালেন্স থেকে কর্তন হবে।":"An administrator will review the request. The balance will be deducted only after approval and actual payment.","সংরক্ষিত পেমেন্ট পদ্ধতি":"Saved payment methods","এখনো কোনো পদ্ধতি যোগ করা হয়নি।":"No payment methods have been added yet.","উত্তোলনের ইতিহাস":"Withdrawal history","এখনো কোনো উত্তোলনের আবেদন নেই।":"No withdrawal requests yet.","সাম্প্রতিক ওয়ালেট লেনদেন":"Recent wallet transactions","যাচাইকৃত বিজ্ঞাপন আয় যোগ হলে এখানে দেখা যাবে।":"Verified ad revenue will appear here once added.","Supabase সংযোগ পাওয়া যায়নি।":"Supabase connection unavailable.","Admin তথ্য লোড করা যায়নি।":"Could not load admin information.","কাজটি সম্পন্ন করা যায়নি।":"The action could not be completed.","কাজটি সম্পন্ন হয়েছে।":"The action has been completed.","টি সম্পন্ন হয়েছে":"completed","টি ব্যর্থ হয়েছে":"failed","নিশ্চিত করতে DELETE লিখুন:":"Type DELETE to confirm:","অ্যাকাউন্টটি Trash-এ পাঠাবেন? পরে Restore করা যাবে।":"Move this account to Trash? It can be restored later.","কত ঘণ্টার জন্য ব্যান করবেন?":"How many hours should this account be banned?","ব্যানের কারণ লিখুন:":"Enter a reason for the ban:","নীতিমালা লঙ্ঘন":"Policy violation","কোনো ব্যবহারকারী পাওয়া যায়নি।":"No users found.","কোনো পোস্ট পাওয়া যায়নি।":"No posts found.","কোনো মন্তব্য পাওয়া যায়নি।":"No comments found.","আবেদন নির্বাচন":"Select application","সেলফি ছবি পাওয়া যায়নি।":"No selfie image found.","পর্যালোচনা নোট (ঐচ্ছিক)":"Review note (optional)","কোনো আবেদন পাওয়া যায়নি।":"No applications found.","এখনো কোনো Admin action log নেই।":"No admin activity logs yet.","এই ভেরিফিকেশন আবেদনটি":"this verification application","এই Activity Log রেকর্ডটি":"this activity log record","এই ব্যবহারকারী ও তার সব সংশ্লিষ্ট তথ্য":"this user and all associated data","এই পোস্টটি":"this post","এই মন্তব্যটি":"this comment","স্থায়ীভাবে মুছে ফেলবেন? এই কাজ ফিরিয়ে আনা যাবে না।":"Permanently delete? This action cannot be undone.","সবগুলো সিলেক্ট করুন":"Select all","নির্বাচিত:":"Selected:","নাম নেই":"No name","ইমেইল নেই":"No email","username নেই":"No username","তৈরি:":"Created:","শেষ লগইন:":"Last login:","কারণ:":"Reason:","ফিডে ফিরে যান":"Return to feed","ব্যবহারকারী, পোস্ট, মন্তব্য ও ফেস ভেরিফিকেশন পরিচালনা করুন।":"Manage users, posts, comments, and face verification.","মোট ব্যবহারকারী":"Total users","অপেক্ষমাণ ফেস আবেদন":"Pending face verification requests","নাম, ইমেইল, ইউজারনেম বা User ID খুঁজুন":"Search name, email, username, or User ID","পোস্ট বা User ID খুঁজুন":"Search posts or User ID","মন্তব্য বা User ID খুঁজুন":"Search comments or User ID","আবেদন বা User ID খুঁজুন":"Search applications or User ID","প্রবেশাধিকার নেই":"Access denied","মিডিয়া পোস্ট":"Media post","মিডিয়া খুলুন":"Open media"})
Object.assign(translations, {"ফরম্যাটে অমিল":"Format mismatch","ফরম্যাট মিলেছে":"Format matched","এই ব্যবহারকারীর প্রোফাইল পাওয়া যায়নি।":"User profile not found.","প্রোফাইল লোড করা যায়নি।":"Could not load profile.","অ্যাপ বিভাগ":"App section","প্রোফাইল সেটিংস":"Profile settings","নাম, ইউজারনেম, বায়ো ও ছবি":"Name, username, bio, and photo","নিরাপত্তা সেটিংস":"Security settings","পাসওয়ার্ড ও অ্যাকাউন্ট নিরাপত্তা":"Password and account security","প্রাইভেসি সেটিংস":"Privacy settings","পোস্টের গোপনীয়তা":"Post privacy","ভাষা":"Language","১০টি ওয়েবসাইট ভাষা নির্বাচন":"Choose the website language","অঞ্চল":"Region","দেশ ও অঞ্চল":"Country and region","KYC যাচাই":"KYC verification","পরিচয় যাচাই":"Identity verification","নোটিফিকেশন সেটিংস":"Notification settings","অ্যাপ ও ইমেইল নোটিফিকেশন":"App and email notifications","বাংলাদেশের আইন":"Bangladesh laws","কমপক্ষে ২টি অক্ষর লিখুন।":"Enter at least 2 characters.","সার্চ করতে লগইন করুন।":"Log in to search.","পোস্ট · ":"Post · ","ব্যবহারকারী":"User","গ্রুপ · ":"Group · ","কমিউনিটি":"Community","মন্তব্য · পোস্টে যেতে চাপ দিন":"Comment · click to open post","কোনো মিল পাওয়া যায়নি। অন্য বানান বা শব্দ দিয়ে চেষ্টা করুন।":"No matches found. Try a different spelling or keyword.","কিছু তথ্য সার্চ করা যায়নি: ":"Some information could not be searched: ","সার্চ সম্পন্ন করা যায়নি।":"Search could not be completed.","২টি অক্ষর লিখলেই সাজেশন আসবে।":"Enter at least 2 characters to see suggestions.","এই প্যানেল ব্যবহারের অনুমতি নেই।":"You are not authorized to use this panel.","সেশন যাচাই করা যায়নি।":"Could not verify the session.","ইমেইল যাচাই হয়েছে। নতুন পাসওয়ার্ড দিন।":"Email verified. Enter a new password.","লগইন সফল হয়েছে। স্বাগতম!":"Login successful. Welcome!","অ্যাকাউন্টের অবস্থা যাচাই করা যায়নি। আবার চেষ্টা করুন: ":"Could not verify account status. Please try again: ","আপনার অ্যাকাউন্ট বর্তমানে পোস্ট প্রকাশের জন্য সক্রিয় নয়।":"Your account is currently not active for publishing posts.","KYC অবস্থা যাচাই করা যায়নি। আবার চেষ্টা করুন: ":"Could not verify KYC status. Please try again: ","আপনার KYC আবেদন পর্যালোচনাধীন। অনুমোদন না হওয়া পর্যন্ত পোস্ট ও ফাইল আপলোড করা যাবে না।":"Your KYC application is under review. You cannot publish posts or upload files until it is approved.","পোস্ট প্রকাশ বা ফাইল আপলোড করার আগে পরিচয় যাচাই (KYC) সম্পন্ন করুন।":"Complete identity verification (KYC) before publishing posts or uploading files.","প্রাথমিক তথ্য লোড করা যায়নি।":"Could not load initial data.","আপনার জন্য একটি ইউনিক ইউজারনেম সাজেস্ট করা হয়েছে।":"A unique username has been suggested for you.","ইউজারনেম ৩-৩০ অক্ষরের হতে হবে। শুধু ইংরেজি অক্ষর, সংখ্যা, আন্ডারস্কোর ও ডট ব্যবহার করুন।":"Username must be 3–30 characters and may contain only English letters, numbers, underscores, and periods.","এই ইউজারনেমটি অন্য অ্যাকাউন্ট ব্যবহার করছে। নতুন একটি ইউজারনেম সাজেস্ট করুন।":"This username is already in use. Choose another username.","প্রোফাইল সংরক্ষিত হয়েছে, তবে নোটিফিকেশন সেটিংস সংরক্ষণ হয়নি: ":"Profile saved, but notification settings could not be saved: ","পাসওয়ার্ড রিসেট লিংক পেতে আগে আপনার ইমেইল ঠিকানা লিখুন।":"Enter your email address first to receive a password reset link.","যদি এই ইমেইলে অ্যাকাউন্ট থাকে, তাহলে পাসওয়ার্ড রিসেটের লিংক পাঠানো হয়েছে। আপনার ইনবক্স ও স্প্যাম ফোল্ডার দেখুন।":"If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder.","আপনার সেটিংস সংরক্ষণ হয়েছে।":"Your settings have been saved.","শুধু ছবি আপলোড করা যাবে।":"Only image files can be uploaded.","প্রোফাইল ছবির আকার ৫ MB-এর কম হতে হবে।":"Profile image must be smaller than 5 MB.","ছবি আপলোড হয়েছে। সেটিংস সংরক্ষণ করুন।":"Image uploaded. Save your settings.","নতুন অ্যাকাউন্ট খুলুন":"Create a new account","আগে অ্যাকাউন্ট আছে? লগইন করুন":"Already have an account? Log in","অ্যাকাউন্ট নিষ্ক্রিয় আছে।":"Your account is inactive.","আপনার মতামত বা অভিজ্ঞতা লিখুন…":"Write your opinion or experience…","ছবি / গান / ভিডিও":"Photo / audio / video","নিজের তৈরি":"Original","অন্যান্য / অজানা":"Other / unknown","সাইন ইন করলে ফিড দেখতে পারবেন":"Sign in to view the feed","এই পোস্টের প্রাইভেসি পরিবর্তন করুন":"Change this post's privacy","পোস্টের প্রাইভেসি পরিবর্তন":"Change post privacy","AI ও কপিরাইট যাচাই বাকি":"AI and copyright review pending","পরীক্ষাধীন":"Under review","পাঠানো হচ্ছে…":"Sending…","মন্তব্য লিখুন":"Write a comment","আপনার মন্তব্য লিখুন…":"Write your comment…","সাম্প্রতিক ৫০টি পোস্ট":"Latest 50 posts","আইন সূচি":"Law index","আইনের নাম লিখে খুঁজুন…":"Search by law name…","আইনের নাম খুঁজুন":"Search law names","বাংলাদেশ কোড দেখুন":"View Bangladesh Code","নিরাপত্তা আগে":"Safety first","সবার মত প্রকাশের অধিকার":"Everyone's right to freedom of expression","তথ্য যাচাই ও দায়িত্বশীলতা":"Fact-checking and responsibility","সার্ভিস অবস্থা":"Service status","ওয়েব অ্যাপ প্রোটোটাইপ":"Web app prototype","অ্যাকাউন্ট সেটিংস":"Account settings","যে নামে পরিচিত হতে চান":"Your preferred display name","ইউজারনেম":"Username","নিজের পরিচিতি":"About you","আপনার সম্পর্কে সংক্ষেপে লিখুন":"Write a short introduction","পোস্টের ডিফল্ট গোপনীয়তা":"Default post privacy","নতুন পোস্টের জন্য কারা দেখতে পারবেন তা বেছে নিন।":"Choose who can see your new posts.","পাবলিক: সবাই দেখতে পারবেন":"Public: visible to everyone","ইন্টারফেসের ভাষা":"Interface language","অঞ্চল / দেশ":"Region / country","অ্যাপ নোটিফিকেশন":"In-app notifications","ইমেইল নোটিফিকেশন পছন্দ":"Email notification preferences","পোস্টের দর্শক নিয়ন্ত্রণ করুন এবং ব্যক্তিগত তথ্য প্রকাশে সতর্ক থাকুন।":"Control your post audience and be careful when sharing personal information.","অ্যাকাউন্ট নিষ্ক্রিয়":"Deactivate account","পরিবর্তন সংরক্ষণ করুন":"Save changes","পাসওয়ার্ড পরিবর্তন":"Change password","নতুন পাসওয়ার্ড":"New password","পাসওয়ার্ড আবার লিখুন":"Confirm password","পাসওয়ার্ড আপডেট":"Update password","কমিউনিটি নীতিমালা":"Community guidelines","কনটেন্টের ঘোষিত উৎস":"Declared content source","বাংলাদেশের আইন, অধ্যায় ও ধারা খুঁজুন।":"Search Bangladesh laws, chapters, and sections.","আইন ও ধারা":"Laws and sections","আইন ও ধারা খুলছে…":"Opening laws and sections…","নিউজ ফিড লোড হচ্ছে…":"Loading news feed…","কমিউনিটি লোড হচ্ছে…":"Loading communities…","মেসেজ লোড হচ্ছে…":"Loading messages…","নীতিমালা লোড হচ্ছে…":"Loading guidelines…","সেটিংস খুলছে…":"Opening settings…","মতামত, অভিজ্ঞতা, ছবি ও তথ্য দায়িত্বশীলভাবে শেয়ার করুন।":"Share opinions, experiences, photos, and information responsibly.","অভিযোগ মানেই প্রমাণিত অপরাধ নয়। ব্যক্তিগত তথ্য প্রকাশ করবেন না।":"An allegation is not proof of a crime. Do not share private information.","আইন পরিবর্তিত হতে পারে। এখানে দেখানো তালিকাটি প্রাথমিক সূচি, সম্পূর্ণ আইনভান্ডার নয়। আইনি সিদ্ধান্তের আগে সরকারি ওয়েবসাইটে সর্বশেষ সংশোধিত মূল আইন যাচাই করুন। এটি আইনজীবীর পরামর্শের বিকল্প নয়।":"Laws may change. This is a preliminary index, not a complete legal library. Verify the latest amended law on the official website before making legal decisions. This is not a substitute for legal advice."})
Object.assign(translations, {"ভিডিও ":"Video ","বিরতি":"Paused","বিজ্ঞাপন মুছুন":"Delete ad","Admin অনুমতি":"Admin permission","টি ফেস ভেরিফিকেশন আবেদন":" face verification application(s)","টি আবেদন ":" applications "," করবেন?":"?","(আপনি)":"(You)"," · শেষ লগইন: ":" · Last login: ","বিক্রেতা":"Seller","১ বছর আগে":"1 year ago"," বছর আগে":" years ago"," · সম্পাদিত":" · Edited","ইমোজি":"Emoji","ছবি বা ফাইল যুক্ত করুন":"Attach a photo or file","বাংলা / EN":"English","বাংলা":"Bengali"})
Object.assign(translations, {"আপনার প্রোফাইল ছবি":"Your profile photo","এখানে আপনার স্ট্যাটাস লিখুন...":"Write a status update…","এখানে আপনার স্ট্যাটাস লিখুন…":"Write a status update…","ফাইল যোগ":"Add file","Source":"Source","Original":"Original","দর্শক":"Audience","Public":"Public","Publish post":"Publish post","Latest posts":"Latest posts","Latest 50 posts":"Latest 50 posts","All content":"All content","Archive":"Archive","Trash":"Trash","🌐 পাবলিক":"🌐 Public","👥 ফলোয়ার":"👥 Followers","রিঅ্যাকশন":"Reaction","0 রিঅ্যাকশন":"0 reactions","1 রিঅ্যাকশন":"1 reaction","আপনার মন্তব্য লিখুন…":"Write a comment…","আপনার মন্তব্য লিখুন...":"Write a comment…","রিপ্লাই":"Reply","রিপ্লাই দিন":"Reply","প্রোফাইল ছবি":"Profile photo","এর প্রোফাইল ছবি":"’s profile photo","প্রোফাইল সেটিংস":"Profile settings","লগ আউট":"Log out","লগআউট":"Log out","ওয়েবসাইটের ভাষা":"Website language","ওয়েবসাইটের ভাষা":"Website language","Website language":"Website language","Menu":"Menu","প্রতিক্রিয়া":"Reaction","প্রতিক্রিয়া":"Reaction","লাইক":"Like","ভালো লেগেছে":"Like","ভালোবাসা":"Love","হাসি":"Haha","অবাক":"Wow","দুঃখ":"Sad","রাগ":"Angry","যত্ন":"Care","প্রার্থনা":"Pray","তালি":"Clap","দারুণ":"Awesome","উদযাপন":"Celebrate","মুগ্ধ":"Heart eyes","খুশি":"Smile","ভাবছি":"Thinking","কুল":"Cool","একদম ঠিক":"Exactly","শক্তি":"Strong","সমর্থন":"Support","ঘুম পাচ্ছে":"Sleepy","চমকে গেছি":"Shocked","ফলোয়ার":"Followers","অনুসারী":"Followers","অনুসরণকারী":"Followers","সর্বজনীন":"Public","পোস্টসমূহ":"Posts","পোস্টের লেখা":"Post text","কমেন্ট":"Comments","মন্তব্য লিখুন":"Write a comment","কমেন্ট লিখুন":"Write a comment","প্রকাশ করুন":"Publish","প্রকাশিত":"Published","প্রকাশিত হয়েছে":"Published","পোস্ট করুন":"Publish post","নতুন পোস্ট":"New post","পোস্টের গোপনীয়তা":"Post privacy","পোস্টের গোপনীয়তা":"Post privacy","সর্বশেষ":"Latest","সাম্প্রতিক":"Recent","সব কনটেন্ট":"All content","সব পোস্ট":"All posts","সংরক্ষিত":"Saved","মুছে ফেলুন":"Delete","মুছুন":"Delete","সম্পাদনা":"Edit","সম্পাদিত":"Edited","ফিরে যান":"Go back","রিফ্রেশ":"Refresh","লোড হচ্ছে":"Loading","লোড হচ্ছে…":"Loading…","তথ্য লোড হচ্ছে…":"Loading information…","কোনো পোস্ট নেই":"No posts","কোনো মন্তব্য নেই":"No comments","এখনো কোনো পোস্ট নেই":"No posts yet","ব্যবহারকারীর":"User’s","নাম নেই":"No name","ফাইল যোগ করুন":"Add file","ফাইল যুক্ত করুন":"Attach file","উৎস":"Source","নিজের তৈরি":"Original","অন্যান্য / অজানা":"Other / unknown","পাবলিক: সবাই দেখতে পারবেন":"Public: visible to everyone","শুধু অনুসারী":"Followers only","শুধু আমি":"Only me","দর্শক নির্বাচন করুন":"Select audience","প্রতিক্রিয়া দিন":"React","রিপ্লাই প্রকাশিত হয়েছে।":"Reply published.","রিপ্লাই প্রকাশিত হয়েছে।":"Reply published.","আপনার মন্তব্য প্রকাশিত হয়েছে।":"Your comment has been published.","মন্তব্য প্রকাশিত হয়েছে।":"Comment published.","অ্যাকাউন্ট সেটিংস":"Account settings","সেটিংস":"Settings","সেটিংস ও গোপনীয়তা":"Settings & privacy","সেটিংস ও প্রাইভেসি":"Settings & privacy","বন্ধ করুন":"Close","বাতিল":"Cancelled","সংরক্ষণ করুন":"Save","পরিবর্তন সংরক্ষণ করুন":"Save changes","সংরক্ষণ হচ্ছে…":"Saving…","অ্যাডমিন কন্ট্রোল":"Admin Control","প্রশাসক":"Administrator","প্রবেশাধিকার নেই":"Access denied","অনুমতি নেই":"Permission denied","নিরাপত্তা":"Security","প্রাইভেসি":"Privacy","ভাষা":"Language","ইংরেজি":"English","বাংলা ফন্ট":"Bengali font","ইংরেজি ফন্ট":"English font","বাংলা":"Bengali","মেসেজ":"Message","মেসেজিং":"Messaging","মেসেজ সেটিংস":"Message settings","চ্যাট":"Chat","গ্রুপ":"Group","গ্রুপসমূহ":"Groups","বন্ধু":"Friend","বন্ধুরা":"Friends","বন্ধুত্বের অনুরোধ":"Friend request","অনুরোধ":"Request","পাঠান":"Send","পাঠানো হচ্ছে…":"Sending…","পাঠানো হয়েছে":"Sent","নতুন মেসেজ":"New message","মেসেজ লিখুন":"Write a message","এখানে লিখুন":"Type here","অনুসন্ধান":"Search","খুঁজুন":"Search","নাম দিয়ে খুঁজুন":"Search by name","কোনো ফলাফল পাওয়া যায়নি":"No results found","কোনো ফলাফল পাওয়া যায়নি":"No results found","আবার চেষ্টা করুন":"Try again","নিশ্চিত করুন":"Confirm","নিশ্চিত":"Confirmed","অপেক্ষমাণ":"Pending","অনুমোদিত":"Approved","প্রত্যাখ্যাত":"Rejected","সক্রিয়":"Active","সক্রিয়":"Active","নিষ্ক্রিয়":"Inactive","চালু করুন":"Activate","রিপোর্ট":"Report","শেয়ার":"Share","শেয়ার":"Share","শেয়ার করুন":"Share","শেয়ার করুন":"Share","পছন্দ":"Like","পছন্দসমূহ":"Likes","ভিউ":"Views","দেখুন":"View","বিস্তারিত":"Details","গতকাল":"Yesterday","বছর আগে":"years ago","দিন আগে":"days ago","মাস আগে":"months ago","বিক্রেতা":"Seller","ক্রেতা":"Buyer","পণ্য":"Product","পণ্যসমূহ":"Products","স্টক":"Stock","অর্ডার":"Order","অর্ডারসমূহ":"Orders","বাতিল করুন":"Cancel","ফোন নম্বর":"Phone number","মোবাইল নম্বর":"Mobile number","ডেলিভারি":"Delivery","কেনাকাটা":"Shopping","আমার দোকান":"My shop","বিক্রির অর্ডার":"Sales orders","নতুন পণ্য":"New product","পণ্য বিক্রি":"Sell product","বিজ্ঞাপন":"Advertisement","বিজ্ঞাপন তৈরি করুন":"Create ad","পর্যালোচনা":"Review","পর্যালোচনাধীন":"Under review","পর্যালোচনার অপেক্ষায়":"Pending review","পর্যালোচনার অপেক্ষায়":"Pending review","আয়":"Earnings","আয়":"Earnings","উত্তোলন":"Withdrawal","আবেদন":"Application","আবেদনসমূহ":"Applications","ফেস যাচাই":"Face verification","পরিচয় যাচাই":"Identity verification","নিরাপদ আপলোড":"Secure upload","সিদ্ধান্ত":"Decision","সফল":"Successful","ব্যর্থ":"Failed","সমস্যা":"Issue","ত্রুটি":"Error","সতর্কতা":"Warning","কারণ":"Reason","পরবর্তী":"Next","পূর্ববর্তী":"Previous","আরও দেখুন":"See more","কম দেখুন":"See less","সবগুলো":"All","এই দিনে":"On this day","স্মৃতি":"Memory","স্মৃতিগুলো":"Memories","রিলস":"Reels","ইভেন্ট":"Events","জন্মদিন":"Birthdays","পৃষ্ঠা":"Page","পেজ":"Page","ফিড":"Feed","নিউজ ফিড":"News Feed","ড্যাশবোর্ড":"Dashboard","প্রোফাইল":"Profile","মেনু":"Menu","বার্তা":"Message","সাহায্য":"Help","সহায়তা":"Support","অ্যাকাউন্ট":"Account","যোগ করুন":"Add","সর্বোচ্চ":"Maximum","সর্বনিম্ন":"Minimum","আবশ্যক":"Required","সবাই":"Everyone","শুধুমাত্র":"Only","সার্বজনীন":"Public","ব্যক্তিগত":"Private","গোপনীয়":"Private","গোপনীয়":"Private","ফলো":"Follow","অনফলো":"Unfollow","অনুসরণ করুন":"Follow","অনুসরণ":"Follow","সদস্যরা":"Members","প্রশাসনিক":"Admin","অ্যাডমিন":"Admin","নিয়ন্ত্রণ":"Control","নিয়ন্ত্রণ":"Control","কন্ট্রোল":"Control","কেন্দ্র":"Center","অ্যাডমিন প্যানেল":"Admin Panel","অ্যাডমিন কন্ট্রোল প্যানেল":"Admin Control Panel","আপনার স্ট্যাটাস লিখুন":"Write a status update","স্ট্যাটাস লিখুন":"Write a status update","ফাইল যুক্ত":"Attach file","রিঅ্যাকশনসমূহ":"Reactions"});
Object.assign(translations, Object.fromEntries([
["রঙের থিম","Color theme"],["লাইট থিম","Light theme"],["ডার্ক থিম","Dark theme"],["সিস্টেম থিম","System theme"],["অ্যাকসেন্ট কালার","Accent color"],["চ্যাট ব্যাকগ্রাউন্ড","Chat background"],["গ্রেডিয়েন্ট ব্যাকগ্রাউন্ড","Gradient background"],["কাস্টম ওয়ালপেপার","Custom wallpaper"],["কনট্রাস্ট মোড","Contrast mode"],["রঙের তীব্রতা","Color intensity"],["মেসেজ অ্যানিমেশন","Message animation"],["চ্যাট ওপেন অ্যানিমেশন","Chat open animation"],["বাবল প্রবেশ অ্যানিমেশন","Bubble entrance animation"],["রিঅ্যাকশন অ্যানিমেশন","Reaction animation"],["ইমোজি অ্যানিমেশন","Emoji animation"],["লোডিং অ্যানিমেশন","Loading animation"],["পেজ ট্রানজিশন","Page transition"],["হোভার ইফেক্ট","Hover effect"],["বাটন প্রেস অ্যানিমেশন","Button press animation"],["অ্যানিমেশন গতি","Animation speed"],["ফন্ট সাইজ","Font size"],["ফন্ট ওজন","Font weight"],["লাইন স্পেসিং","Line spacing"],["অক্ষরের ব্যবধান","Letter spacing"],["মেসেজ টাইম ফন্ট","Message timestamp font"],["নাম প্রদর্শনের ফন্ট","Name display font"],["ইনপুট ফন্ট","Input font"],["ফন্ট স্মুথিং","Font smoothing"],["বাবল ডিজাইন","Bubble design"],["বাবলের গোলাকার কোণা","Bubble corner radius"],["বাবলের ছায়া","Bubble shadow"],["নিজের মেসেজের রঙ","Your message color"],["অন্যের মেসেজের রঙ","Other users’ message color"],["বাবলের সর্বোচ্চ প্রস্থ","Maximum bubble width"],["কমপ্যাক্ট বাবল","Compact bubbles"],["মেসেজ গ্রুপিং","Message grouping"],["বাবল বর্ডার","Bubble border"],["বাবল ট্রান্সপারেন্সি","Bubble transparency"],["ডিফল্ট ব্যাকগ্রাউন্ড","Default background"],["নিজস্ব ছবি ব্যাকগ্রাউন্ড","Custom image background"],["প্যাটার্ন ব্যাকগ্রাউন্ড","Pattern background"],["ব্যাকগ্রাউন্ড ব্লার","Background blur"],["ব্যাকগ্রাউন্ড ডিম","Dim background"],["ব্যাকগ্রাউন্ড ফিট","Background fit"],["ব্যাকগ্রাউন্ড পজিশন","Background position"],["ব্যাকগ্রাউন্ড রিপিট","Background repeat"],["ব্যাকগ্রাউন্ড অ্যানিমেশন","Background animation"],["প্রতি চ্যাটে আলাদা ব্যাকগ্রাউন্ড","Separate background per chat"],["নতুন মেসেজ অ্যালার্ট","New message alert"],["ডেস্কটপ নোটিফিকেশন","Desktop notifications"],["ইন-অ্যাপ অ্যালার্ট","In-app alerts"],["অ্যালার্ট সাউন্ড","Alert sound"],["সাউন্ড ভলিউম","Sound volume"],["ভাইব্রেশন","Vibration"],["মেনশন অ্যালার্ট","Mention alerts"],["গ্রুপ অ্যালার্ট","Group alerts"],["নোটিফিকেশন প্রিভিউ","Notification preview"],["নীরব সময়সূচি","Quiet hours"],["অনলাইন স্ট্যাটাস","Online status"],["লাস্ট সিন","Last seen"],["রিড রিসিপ্ট","Read receipts"],["টাইপিং ইন্ডিকেটর","Typing indicator"],["প্রোফাইল ছবি দৃশ্যমানতা","Profile photo visibility"],["মেসেজ প্রিভিউ গোপন","Hide message previews"],["স্ক্রিন লক","Screen lock"],["অজানা ব্যক্তির মেসেজ","Messages from unknown people"],["ব্লক কন্ট্রোল","Block controls"],["রিপোর্ট শর্টকাট","Report shortcut"],["এন্টার দিয়ে পাঠানো","Send with Enter"],["Shift+Enter নতুন লাইন","New line with Shift+Enter"],["টাইপিং সাজেশন","Typing suggestions"],["অটো-ক্যাপিটালাইজেশন","Auto-capitalization"],["বানান সহায়তা","Spell check"],["লেখার দিক","Text direction"],["ড্রাফট অটো সেভ","Auto-save drafts"],["ইনপুট বক্স উচ্চতা","Input box height"],["কুইক রিপ্লাই","Quick replies"],["ইমোজি পিকার","Emoji picker"],["রিঅ্যাকশন পিকার","Reaction picker"],["প্রিয় ইমোজি","Favorite emojis"],["রিঅ্যাকশন কাউন্টার","Reaction counter"],["অ্যানিমেটেড ইমোজি","Animated emojis"],["ইমোজি সাইজ","Emoji size"],["ইমোজি সাজেশন","Emoji suggestions"],["কাস্টম রিঅ্যাকশন","Custom reactions"],["ডিফল্ট রিঅ্যাকশন","Default reaction"],["রিঅ্যাকশন নোটিফিকেশন","Reaction notifications"],["ছবি প্রিভিউ","Image preview"],["ভিডিও অটো প্লে","Video autoplay"],["ভিডিও কোয়ালিটি","Video quality"],["অডিও প্লেয়ার","Audio player"],["ভয়েস মেসেজ কন্ট্রোল","Voice message controls"],["ফাইল প্রিভিউ","File preview"],["মিডিয়া ডাউনলোড","Media downloads"],["মিডিয়া অটো লোড","Auto-load media"],["লিংক প্রিভিউ","Link preview"],["গ্যালারি লেআউট","Gallery layout"],["রিপ্লাই বাটন","Reply button"],["ফরওয়ার্ড বাটন","Forward button"],["এডিট মেসেজ","Edit message"],["ডিলিট মেসেজ","Delete message"],["কপি মেসেজ","Copy message"],["সিলেক্ট মেসেজ","Select message"],["পিন মেসেজ","Pin message"],["স্টার মেসেজ","Star message"],["শেয়ার মেসেজ","Share message"],["অ্যাকশন মেনু","Action menu"],["ইনবক্স লেআউট","Inbox layout"],["চ্যাট হেডার","Chat header"],["প্রোফাইল অ্যাভাটার","Profile avatar"],["অ্যাভাটার সাইজ","Avatar size"],["চ্যাট তালিকার ঘনত্ব","Chat list density"],["শেষ মেসেজ প্রিভিউ","Last message preview"],["সময় প্রদর্শন","Time display"],["তারিখ বিভাজক","Date separator"],["অপঠিত কাউন্টার","Unread counter"],["ফেভারিট চ্যাট","Favorite chats"],["মেসেজ সার্চ","Message search"],["তারিখ দিয়ে ফিল্টার","Filter by date"],["মিডিয়া ফিল্টার","Media filter"],["ফাইল ফিল্টার","File filter"],["লিংক ফিল্টার","Link filter"],["চ্যাট আর্কাইভ","Archive chat"],["চ্যাট পিন","Pin chat"],["চ্যাট ফোল্ডার","Chat folders"],["কাস্টম লেবেল","Custom labels"],["সার্চ হিস্ট্রি","Search history"],["বড় লেখা","Larger text"],["উচ্চ কনট্রাস্ট","High contrast"],["কিবোর্ড নেভিগেশন","Keyboard navigation"],["স্ক্রিন রিডার লেবেল","Screen reader labels"],["কম অ্যানিমেশন","Reduced motion"],["ফোকাস হাইলাইট","Focus highlight"],["রঙ ছাড়া স্ট্যাটাস","Status without color"],["সহজ আইকন","Simplified icons"],["বড় টাচ টার্গেট","Larger touch targets"],["ক্যাপশন সহায়তা","Caption support"],["কল নোটিফিকেশন","Call notifications"],["ইনকামিং কল সাউন্ড","Incoming call sound"],["কল ভাইব্রেশন","Call vibration"],["কল স্ক্রিন থিম","Call screen theme"],["মাইক্রোফোন স্ট্যাটাস","Microphone status"],["ক্যামেরা স্ট্যাটাস","Camera status"],["অনলাইন ব্যাজ","Online badge"],["ডু নট ডিস্টার্ব","Do not disturb"],["কল প্রিভিউ","Call preview"],["কল কন্ট্রোল","Call controls"],["ডেটা সেভার","Data saver"],["ছবি অটো ডাউনলোড","Auto-download images"],["ভিডিও অটো ডাউনলোড","Auto-download videos"],["ফাইল ডাউনলোড সতর্কতা","File download warning"],["ক্যাশ কন্ট্রোল","Cache controls"],["স্টোরেজ তথ্য","Storage information"],["মিডিয়া অটো ক্লিন","Auto-clean media"],["লো ডেটা মোড","Low data mode"],["আপলোড কোয়ালিটি","Upload quality"],["ডাউনলোড কোয়ালিটি","Download quality"],["কুইক সার্চ শর্টকাট","Quick search shortcut"],["নতুন চ্যাট শর্টকাট","New chat shortcut"],["ইমোজি শর্টকাট","Emoji shortcut"],["মেসেজ পাঠানোর শর্টকাট","Send message shortcut"],["চ্যাট বন্ধ শর্টকাট","Close chat shortcut"],["পরবর্তী চ্যাট শর্টকাট","Next chat shortcut"],["আগের চ্যাট শর্টকাট","Previous chat shortcut"],["রিপ্লাই শর্টকাট","Reply shortcut"],["মেসেজ কপি শর্টকাট","Copy message shortcut"],["শর্টকাট সহায়িকা","Shortcut guide"],["নিজস্ব চ্যাট নাম","Custom chat name"],["প্রিয় চ্যাট রঙ","Favorite chat color"],["কাস্টম চ্যাট আইকন","Custom chat icon"],["নিজস্ব স্ট্যাটাস","Custom status"],["চ্যাট নোট","Chat notes"],["কাস্টম সিগনেচার","Custom signature"],["প্রোফাইল ব্যাজ","Profile badge"],["চ্যাট ওয়ালপেপার প্রিসেট","Chat wallpaper preset"],["ব্যক্তিগত প্রিসেট","Personal preset"],["সব চ্যাটে প্রয়োগ","Apply to all chats"],["সেটিংস সিঙ্ক","Sync settings"],["ডিফল্ট সেটিংস","Default settings"],["সেটিংস এক্সপোর্ট","Export settings"],["সেটিংস ইমপোর্ট","Import settings"],["পরিবর্তনের ইতিহাস","Change history"],["প্রিভিউ মোড","Preview mode"],["পরীক্ষামূলক ফিচার","Experimental features"],["নেটওয়ার্ক অবস্থা","Network status"],["অ্যাপ ভার্সন তথ্য","App version information"],["সব সেটিংস রিসেট","Reset all settings"],
["আপনার প্রয়োজনীয় সব পণ্য এক জায়গায়","Everything you need in one place"],["নতুন ও ব্যবহৃত পণ্য খুঁজুন, অথবা নিজের পণ্য বিক্রি শুরু করুন।","Find new and used products, or start selling your own."],["পণ্যের নাম, ধরন বা এলাকা দিয়ে খুঁজুন","Search by product name, category, or location"],["নতুন আগে","Newest first"],["দাম কম আগে","Lowest price first"],["দাম বেশি আগে","Highest price first"],["আমার দোকান","My shop"],["আপনার তালিকাভুক্ত পণ্য ও স্টক পরিচালনা করুন।","Manage your listed products and inventory."],["মোট পণ্য","Total products"],["সক্রিয় পণ্য","Active products"],["বিক্রি শেষ","Sold out"],["পণ্যের নাম","Product name"],["পণ্যের অবস্থা","Product condition"],["বিস্তারিত","Description"],["এলাকা","Location"],["নতুন পণ্য বিক্রি করুন","List a new product"],["পণ্য সম্পাদনা","Edit product"],["অর্ডার নিশ্চিত করুন","Confirm order"],["ডেলিভারি ঠিকানা","Delivery address"],["আপনার নাম","Your name"],["মোবাইল নম্বর","Mobile number"],["অতিরিক্ত নির্দেশনা (ঐচ্ছিক)","Additional instructions (optional)"],["অপেক্ষমাণ ফেস যাচাই","Pending face verifications"],["ফিডে ফিরে যান","Return to feed"],["ব্যবহারকারী, পোস্ট, মন্তব্য ও ফেস ভেরিফিকেশন পরিচালনা করুন।","Manage users, posts, comments, and face verification."],["প্রবেশাধিকার নেই","Access denied"],["এখন কোনো অপেক্ষমাণ আবেদন নেই।","There are no pending applications."],["আপনার ফেস ভেরিফিকেশন আবেদন জমা হয়েছে।","Your face verification application has been submitted."],["ফেস ভেরিফিকেশন","Face verification"],["পরিচয় যাচাই অ্যাডমিন","Identity verification admin"],["নিরাপদ অ্যাকাউন্ট যাচাই","Secure account verification"],["ম্যানুয়াল KYC পর্যালোচনা","Manual KYC review"],["বিজ্ঞাপন যাচাই, অনুমোদন ও নিয়ন্ত্রণ","Review, approve, and manage ads"],["আপনার বিজ্ঞাপন তৈরি ও পরিচালনা করুন","Create and manage your ads"],["বিজ্ঞাপন ব্যবস্থাপনা","Ad management"],["প্রতিটি বিজ্ঞাপনের তথ্য যাচাই করে সিদ্ধান্ত নিন।","Review each ad and make a decision."],["রিফ্রেশ","Refresh"],["প্রত্যাখ্যানের কারণ লিখুন (ঐচ্ছিক):","Enter a rejection reason (optional):"],["সিদ্ধান্ত সংরক্ষণ হয়নি: ","Could not save decision: "],["তথ্য লোড হচ্ছে…","Loading information…"],["আপনার স্মৃতিগুলো খোঁজা হচ্ছে…","Looking for your memories…"],["এই দিনে আপনার শেয়ার করা পুরোনো পোস্টগুলো","Posts you shared on this day in previous years"],["আজকের দিনে কোনো স্মৃতি পাওয়া যায়নি","No memories found for this day"],["এখানে শুধু আপনার নিজের পোস্ট দেখানো হয়।","Only your own posts are shown here."],["লগইন সফল হয়েছে। স্বাগতম!","Login successful. Welcome!"],["আপনার প্রোফাইল ছবি","Your profile photo"],["এখানে আপনার স্ট্যাটাস লিখুন...","Write a status update…"],["এখানে আপনার স্ট্যাটাস লিখুন…","Write a status update…"],["আপনার মন্তব্য লিখুন…","Write a comment…"],["ফাইল যোগ","Add file"],["দর্শক","Audience"],["🌐 পাবলিক","🌐 Public"],["👥 ফলোয়ার","👥 Followers"],["Milon Islam-এর প্রোফাইল ছবি","Milon Islam’s profile photo"]
]));
Object.assign(translations, {
  "Report করতে লগইন করুন।":"Log in to report this post.",
  "রিপোর্ট জমা হয়েছে। Admin পর্যালোচনা করবেন।":"Your report has been submitted. An administrator will review it.",
  "রিপোর্ট জমা হয়েছে।":"Your report has been submitted.",
  "এই পোস্টটি আপনি আগেই রিপোর্ট করেছেন।":"You have already reported this post.",
  "২৪ ঘণ্টায় সর্বোচ্চ ২০টি রিপোর্ট জমা দেওয়া যাবে।":"You can submit up to 20 reports in 24 hours.",
  "পোস্ট বা রিপোর্টের কারণ সঠিক নয়।":"The post or report reason is invalid.",
  "পোস্টটি পাওয়া যায়নি বা আর রিপোর্ট করা যাবে না।":"The post could not be found or can no longer be reported.",
  "নিজের পোস্ট রিপোর্ট করা যাবে না।":"You cannot report your own post."
})
Object.assign(translations, {
  "Back to settings":"সেটিংসে ফিরে যান",
  "Profile settings":"প্রোফাইল সেটিংস",
  "Account settings":"অ্যাকাউন্ট সেটিংস",
  "Profile":"প্রোফাইল",
  "Privacy":"গোপনীয়তা",
  "Notifications":"নোটিফিকেশন",
  "Appearance":"চেহারা",
  "Security":"নিরাপত্তা",
  "Account active":"অ্যাকাউন্ট সক্রিয়",
  "Account settings and profile":"অ্যাকাউন্ট সেটিংস ও প্রোফাইল",
  "Manage your profile, location, privacy, notifications, appearance and account security from one place.":"এক জায়গা থেকে প্রোফাইল, অবস্থান, গোপনীয়তা, নোটিফিকেশন, চেহারা ও অ্যাকাউন্ট নিরাপত্তা নিয়ন্ত্রণ করুন।",
  "Profile information":"প্রোফাইল তথ্য",
  "This information helps people recognize and connect with you.":"এই তথ্য অন্যদের আপনাকে চিনতে ও যোগাযোগ করতে সাহায্য করে।",
  "Profile photo · JPG, PNG, WEBP · Max 5 MB":"প্রোফাইল ছবি · JPG, PNG, WEBP · সর্বোচ্চ ৫ MB",
  "Change photo":"ছবি পরিবর্তন করুন",
  "Display name":"প্রদর্শিত নাম",
  "Username":"ইউজারনেম",
  "About you":"আপনার পরিচিতি",
  "Location":"অবস্থান",
  "Country":"দেশ",
  "Division":"বিভাগ",
  "District":"জেলা",
  "Upazila / Thana":"উপজেলা / থানা",
  "Union / Ward":"ইউনিয়ন / ওয়ার্ড",
  "Village / Area":"গ্রাম / এলাকা",
  "Privacy preferences":"গোপনীয়তার পছন্দ",
  "Choose the default audience for your future posts.":"ভবিষ্যতের পোস্ট কারা দেখতে পারবেন তা বেছে নিন।",
  "Default post audience":"পোস্টের ডিফল্ট দর্শক",
  "Public · Everyone":"সবার জন্য উন্মুক্ত",
  "Followers only":"শুধু অনুসরণকারীরা",
  "Only me":"শুধু আমি",
  "Lock my profile":"আমার প্রোফাইল লক করুন",
  "Only you and accepted friends can view your profile, posts and friend-only documents.":"শুধু আপনি ও অনুমোদিত বন্ধুরা আপনার প্রোফাইল, পোস্ট এবং বন্ধুদের জন্য রাখা নথি দেখতে পারবেন।",
  "Region":"অঞ্চল",
  "Privacy reminder":"গোপনীয়তার সতর্কতা",
  "Never publish private documents, personal addresses or sensitive information without permission.":"অনুমতি ছাড়া ব্যক্তিগত নথি, ঠিকানা বা সংবেদনশীল তথ্য প্রকাশ করবেন না।",
  "Choose how you want to receive account updates.":"অ্যাকাউন্টের আপডেট কীভাবে পেতে চান তা বেছে নিন।",
  "In-app notifications":"অ্যাপের নোটিফিকেশন",
  "Receive alerts inside Justice ULM.":"Justice ULM-এর ভেতরে নোটিফিকেশন পান।",
  "Email notifications":"ইমেইল নোটিফিকেশন",
  "Receive selected account updates by email.":"নির্বাচিত অ্যাকাউন্ট আপডেট ইমেইলে পান।",
  "Adjust how Justice ULM looks on this device.":"এই ডিভাইসে Justice ULM-এর চেহারা পরিবর্তন করুন।",
  "Theme":"থিম",
  "Use device settings":"ডিভাইসের সেটিংস অনুসরণ করুন",
  "Light mode":"লাইট মোড",
  "Dark mode":"ডার্ক মোড",
  "Choose Bengali or English from the globe control in the top bar. Member-created posts, comments and messages remain in their original language.":"উপরের গ্লোব চিহ্ন থেকে বাংলা বা English নির্বাচন করুন। ব্যবহারকারীর পোস্ট, মন্তব্য ও বার্তা মূল ভাষাতেই থাকবে।",
  "Security & account":"নিরাপত্তা ও অ্যাকাউন্ট",
  "Manage your password and account status.":"পাসওয়ার্ড ও অ্যাকাউন্টের অবস্থা পরিচালনা করুন।",
  "Hide password controls":"পাসওয়ার্ড নিয়ন্ত্রণ লুকান",
  "Change password":"পাসওয়ার্ড পরিবর্তন",
  "New password":"নতুন পাসওয়ার্ড",
  "Confirm new password":"নতুন পাসওয়ার্ড নিশ্চিত করুন",
  "At least 8 characters":"কমপক্ষে ৮টি অক্ষর",
  "Enter your new password again":"নতুন পাসওয়ার্ড আবার লিখুন",
  "Update password":"পাসওয়ার্ড আপডেট করুন",
  "Send password reset email":"পাসওয়ার্ড রিসেট ইমেইল পাঠান",
  "Signed in as":"লগইন করা আছে",
  "Email unavailable":"ইমেইল পাওয়া যায়নি",
  "Temporarily deactivate account":"সাময়িকভাবে অ্যাকাউন্ট নিষ্ক্রিয় করুন",
  "Request permanent account deletion":"স্থায়ীভাবে অ্যাকাউন্ট মুছে ফেলার অনুরোধ",
  "Deactivation may hide your public posts. You can reactivate by signing in again.":"অ্যাকাউন্ট নিষ্ক্রিয় করলে আপনার পাবলিক পোস্ট আড়াল হতে পারে। আবার লগইন করে অ্যাকাউন্ট চালু করতে পারবেন।",
  "Save all changes":"সব পরিবর্তন সংরক্ষণ করুন",
  "Saving changes…":"পরিবর্তন সংরক্ষণ হচ্ছে…",
  "Creator workspace":"ক্রিয়েটর ওয়ার্কস্পেস",
  "Content quality":"কনটেন্টের মান",
  "Publishing workflow":"প্রকাশনার প্রক্রিয়া",
  "Community moderation":"কমিউনিটি মডারেশন",
  "Discovery controls":"কনটেন্ট খুঁজে পাওয়ার নিয়ন্ত্রণ",
  "Collaboration tools":"একসঙ্গে কাজের টুল",
  "Live session tools":"লাইভ সেশনের টুল",
  "Events & scheduling":"ইভেন্ট ও সময়সূচি",
  "Search experience":"সার্চ অভিজ্ঞতা",
  "Reading experience":"পড়ার অভিজ্ঞতা",
  "Media playback":"মিডিয়া প্লেব্যাক",
  "Storage management":"স্টোরেজ ব্যবস্থাপনা",
  "Personal data tools":"ব্যক্তিগত ডেটা টুল",
  "Device experience":"ডিভাইস অভিজ্ঞতা",
  "Accessibility advanced":"উন্নত অ্যাক্সেসিবিলিটি",
  "Notification delivery":"নোটিফিকেশন সরবরাহ",
  "Account recovery tools":"অ্যাকাউন্ট পুনরুদ্ধার টুল",
  "Creator analytics":"ক্রিয়েটর অ্যানালিটিক্স",
  "Brand & identity":"ব্র্যান্ড ও পরিচিতি",
  "Safety preferences":"নিরাপত্তার পছন্দ",
  "Automation preferences":"অটোমেশন পছন্দ",
  "Legal & transparency":"আইন ও স্বচ্ছতা",
  "Search settings…":"সেটিংস খুঁজুন…",
  "Save setting":"সেটিংস সংরক্ষণ করুন",
  "Loading…":"লোড হচ্ছে…",
  "Enabled":"চালু",
  "Disabled":"বন্ধ"
})

Object.assign(translations, {
  "Message Settings":"মেসেজ সেটিংস","Reset":"রিসেট","Chat theme":"চ্যাট থিম","Font family":"ফন্ট","Animation style":"অ্যানিমেশন স্টাইল",
  "Smooth":"মসৃণ","Bounce":"বাউন্স","Fade":"ফেড","Off":"বন্ধ","Message bubble":"মেসেজ বুদবুদ","Rounded":"গোলাকার","Sharp":"কোণাকৃতি","Glass":"গ্লাস","Classic":"ক্লাসিক",
  "Chat background":"চ্যাটের পটভূমি","Plain":"সাধারণ","Gradient":"গ্রেডিয়েন্ট","Soft pattern":"হালকা প্যাটার্ন","Dark":"ডার্ক","Accent color":"অ্যাকসেন্ট রং","Message sound":"মেসেজের শব্দ","Vibration only":"শুধু ভাইব্রেশন",
  "Auto":"স্বয়ংক্রিয়","options available · Automatically saved on this device":"বিকল্প রয়েছে · এই ডিভাইসে স্বয়ংক্রিয়ভাবে সংরক্ষিত","Done":"সম্পন্ন","Message":"বার্তা","Remove":"সরান","Request sent":"অনুরোধ পাঠানো হয়েছে",
  "Accept":"গ্রহণ করুন","Decline":"প্রত্যাখ্যান","Add friend":"বন্ধু যোগ করুন","Friends":"বন্ধুরা","Messages":"বার্তা","Groups":"গ্রুপ",
  "Create Reel":"রিল তৈরি করুন","Create a Reel":"রিল তৈরি করুন","Upload a Reel":"রিল আপলোড করুন","Reels Studio":"রিলস স্টুডিও","Reel Comments":"রিলের মন্তব্য","Write a comment":"মন্তব্য লিখুন",
  "Video file (MP4 / WebM)":"ভিডিও ফাইল (MP4 / WebM)","Caption":"ক্যাপশন","Audio title (optional)":"অডিওর শিরোনাম (ঐচ্ছিক)","Visibility":"দৃশ্যমানতা","Public":"সবার জন্য উন্মুক্ত","Followers":"অনুসরণকারীরা","Only me":"শুধু আমি",
  "Live Streaming":"লাইভ স্ট্রিমিং","Close ✕":"বন্ধ করুন ✕","End Live":"লাইভ শেষ করুন","Live Chat":"লাইভ চ্যাট","Send":"পাঠান","Start a live video":"লাইভ ভিডিও শুরু করুন","Stream title":"স্ট্রিমের শিরোনাম","Description":"বিবরণ","Live now":"এখন লাইভ","↻ Refresh":"↻ রিফ্রেশ","Join live →":"লাইভে যোগ দিন →",
  "Calls & Live Sessions":"কল ও লাইভ সেশন","Voice, video, live chat এবং scheduled sessions":"ভয়েস, ভিডিও, লাইভ চ্যাট ও নির্ধারিত সেশন","Search":"অনুসন্ধান","Voice Call":"ভয়েস কল","Video Call":"ভিডিও কল","Refresh":"রিফ্রেশ","Open Chat":"চ্যাট খুলুন","Open Live Streaming":"লাইভ স্ট্রিমিং খুলুন",
  "Schedule Live Session":"লাইভ সেশন নির্ধারণ","Title":"শিরোনাম","Date & Time":"তারিখ ও সময়","Schedule Session":"সেশন নির্ধারণ","Upcoming Sessions":"আসন্ন সেশন","Start Live":"লাইভ শুরু করুন","Register":"নিবন্ধন করুন",
  "Marketplace":"মার্কেটপ্লেস","BUY • SELL • DISCOVER":"কিনুন • বিক্রি করুন • খুঁজুন","Back":"ফিরে যান","Loading…":"লোড হচ্ছে…","All Pages":"সব পেজ","Publish as Page":"পেজ হিসেবে প্রকাশ","Page posts":"পেজের পোস্ট","Open":"খুলুন","Page admin/editor":"পেজ অ্যাডমিন/সম্পাদক",
  "Create a Page":"পেজ তৈরি করুন","Community":"কমিউনিটি","Business":"ব্যবসা","Public Figure":"জনপরিচিত ব্যক্তি","Education":"শিক্ষা","News & Media":"সংবাদ ও মিডিয়া","Non-profit":"অলাভজনক",
  "No saved posts yet":"এখনো কোনো সংরক্ষিত পোস্ট নেই","My Birthday":"আমার জন্মদিন","Date of birth":"জন্মতারিখ","Who can see it?":"কারা দেখতে পারবেন?","Save Birthday":"জন্মদিন সংরক্ষণ করুন",
  "RSVP":"উপস্থিতি নিশ্চিতকরণ","Going":"যাব","Interested":"আগ্রহী","Not going":"যাব না","Create Event":"ইভেন্ট তৈরি করুন","Starts":"শুরু","Ends (optional)":"শেষ (ঐচ্ছিক)",
  "Creator Dashboard":"ক্রিয়েটর ড্যাশবোর্ড","Earning & Monetization":"আয় ও মনিটাইজেশন","My Tickets":"আমার টিকিট","Copyright Appeals":"কপিরাইট আপিল","Admin Desk":"অ্যাডমিন ডেস্ক",
  "Copyright Reference Library":"কপিরাইট রেফারেন্স লাইব্রেরি","Other":"অন্যান্য","Video":"ভিডিও","Audio":"অডিও","Image":"ছবি","File":"ফাইল","Reference সংরক্ষণ":"রেফারেন্স সংরক্ষণ","Support tickets":"সাপোর্ট টিকিট",
  "In progress":"চলমান","Waiting user":"ব্যবহারকারীর অপেক্ষায়","Resolved":"সমাধান হয়েছে","Closed":"বন্ধ","Appeals":"আপিল",
  "Admin Operations Center":"অ্যাডমিন অপারেশন সেন্টার","Member care · Content moderation · Policy enforcement · Platform integrity":"সদস্য সহায়তা · কনটেন্ট মডারেশন · নীতিমালা প্রয়োগ · প্ল্যাটফর্মের অখণ্ডতা",
  "Fair enforcement & copyright review":"ন্যায্য নীতিমালা প্রয়োগ ও কপিরাইট পর্যালোচনা","Trash":"ট্র্যাশ","Inactive":"নিষ্ক্রিয়","Restore":"পুনরুদ্ধার","Trash account":"অ্যাকাউন্ট ট্র্যাশে পাঠান","Unban":"নিষেধাজ্ঞা তুলে নিন","Ban":"নিষিদ্ধ করুন","Permanent delete":"স্থায়ীভাবে মুছে ফেলুন",
  "Content Detection & Copyright Review":"কনটেন্ট শনাক্তকরণ ও কপিরাইট পর্যালোচনা","Reference platform:":"রেফারেন্স প্ল্যাটফর্ম:","Clear / No violation":"পরিষ্কার / লঙ্ঘন নেই","Issue warning":"সতর্কবার্তা দিন","Remove content":"কনটেন্ট সরান","Copyright Strike (Evidence required)":"কপিরাইট স্ট্রাইক (প্রমাণ প্রয়োজন)",
  "User Reports · Policy Review":"ব্যবহারকারীর রিপোর্ট · নীতিমালা পর্যালোচনা","Open media ↗":"মিডিয়া খুলুন ↗","Dismiss report":"রিপোর্ট বাতিল করুন","Remove reported post":"রিপোর্ট করা পোস্ট সরান",
  "Selected Approve":"নির্বাচিত অনুমোদন","Selected Reject":"নির্বাচিত প্রত্যাখ্যান","Selected Delete":"নির্বাচিত মুছে ফেলা","Clear selection":"নির্বাচন বাতিল","Approve":"অনুমোদন করুন","Reject":"প্রত্যাখ্যান করুন","Delete application":"আবেদন মুছুন","Delete log":"লগ মুছুন",
  "Feature Management":"ফিচার ব্যবস্থাপনা","Permission Role:":"অনুমতির ভূমিকা:","Recent Feature Audit Log":"সাম্প্রতিক ফিচার অডিট লগ",
  "Save setting":"সেটিংস সংরক্ষণ করুন","Cancel":"বাতিল","Privacy":"গোপনীয়তা","Page":"পেজ",
  "On":"চালু",
  "Language":"ভাষা",
  "English":"ইংরেজি",
  "Live Streams":"লাইভ স্ট্রিমগুলো",
  "Post Scheduler":"পোস্ট শিডিউলার",
  "Publish date & time":"প্রকাশের তারিখ ও সময়",
  "Ad Center":"বিজ্ঞাপন কেন্দ্র",
  "News Feed":"নিউজ ফিড",
  "Requests":"অনুরোধ",
  "My friends":"আমার বন্ধুরা",
  "Suggestions":"পরামর্শ",
  "Find people":"মানুষ খুঁজুন",
  "Friend requests":"বন্ধুত্বের অনুরোধ",
  "Accept or decline invitations sent to you.":"আপনাকে পাঠানো আমন্ত্রণ গ্রহণ বা প্রত্যাখ্যান করুন।",
  "Wants to connect with you":"আপনার সঙ্গে যুক্ত হতে চান",
  "Sent requests":"পাঠানো অনুরোধ",
  "Waiting for a response":"উত্তরের অপেক্ষায়",
  "Cancel request":"অনুরোধ বাতিল করুন",
  "No pending friend requests.":"কোনো অপেক্ষমাণ বন্ধুত্বের অনুরোধ নেই।",
  "Your accepted connections.":"আপনার গ্রহণ করা সংযোগগুলো।",
  "Your friends list is empty. Explore suggestions to connect with people.":"আপনার বন্ধু তালিকা খালি। মানুষের সঙ্গে যুক্ত হতে পরামর্শগুলো দেখুন।",
  "Suggested friends":"বন্ধুত্বের পরামর্শ",
  "Discover members with shared location details and interests.":"একই অবস্থান ও আগ্রহের সদস্যদের খুঁজুন।",
  "No suggestions are available yet.":"এখনো কোনো পরামর্শ পাওয়া যায়নি।",
  "Saved profiles":"সংরক্ষিত প্রোফাইল",
  "Profiles you have bookmarked from anywhere in Justice ULM.":"Justice ULM-এর যেকোনো জায়গা থেকে বুকমার্ক করা প্রোফাইল।",
  "Unsave":"সংরক্ষণ বাতিল",
  "View profile":"প্রোফাইল দেখুন",
  "You have not saved any profiles yet.":"আপনি এখনো কোনো প্রোফাইল সংরক্ষণ করেননি।",
  "Find people by location":"অবস্থান দিয়ে মানুষ খুঁজুন",
  "Search members by country, division, district, upazila, union or village.":"দেশ, বিভাগ, জেলা, উপজেলা, ইউনিয়ন বা গ্রাম দিয়ে সদস্য খুঁজুন।",
  "All countries":"সব দেশ",
  "All divisions":"সব বিভাগ",
  "All districts":"সব জেলা",
  "Union":"ইউনিয়ন",
  "Village":"গ্রাম",
  "Clear filters":"ফিল্টার মুছুন",
  "No members match these search filters yet.":"এই সার্চ ফিল্টারে এখনো কোনো সদস্য পাওয়া যায়নি।",
  "Seen":"দেখা হয়েছে",
  "Post":"পোস্ট",
  "Create a group":"গ্রুপ তৈরি করুন",
  "Create group":"গ্রুপ তৈরি করুন",
  "Discover groups":"গ্রুপ খুঁজুন",
  "Join":"যোগ দিন",
  "Invite only":"শুধু আমন্ত্রিত সদস্য",
  "Search by name, username or location":"নাম, ইউজারনেম বা অবস্থান দিয়ে খুঁজুন",
  "Enter village name":"গ্রামের নাম লিখুন",
  "Close settings":"সেটিংস বন্ধ করুন",
  "Write something about your Reel…":"আপনার রিল সম্পর্কে কিছু লিখুন…",
  "Original audio":"মূল অডিও",
  "Reels feed":"রিল ফিড",
  "Toggle sound":"শব্দ চালু বা বন্ধ করুন",
  "Username লিখুন":"ইউজারনেম লিখুন",
  "CSV":"CSV ফাইল",
  "Stories":"স্টোরি",
  "Sidebar":"সাইডবার",
  "Global":"বিশ্বব্যাপী",
  "Reference rights evidence ↗":"অধিকার প্রমাণ দেখুন ↗",
  "Deactivate":"নিষ্ক্রিয় করুন",
  "64-character SHA-256 hash":"৬৪ অক্ষরের SHA-256 হ্যাশ",
  "Ticket status":"টিকিটের অবস্থা",
  "Copyright প্রমাণের URL (Verified Reference match ছাড়া Strike হবে না)":"যাচাইকৃত রেফারেন্স না মিললে কপিরাইট স্ট্রাইক দেওয়া যাবে না",
  "স্বত্বাধিকারী / Rights holder":"স্বত্বাধিকারী",
  "মূল কনটেন্টের HTTPS URL":"মূল কনটেন্টের HTTPS ঠিকানা",
  "অধিকার/মালিকানার প্রমাণ HTTPS URL":"অধিকার বা মালিকানার প্রমাণের HTTPS ঠিকানা",
  "Legal library sections":"আইনি লাইব্রেরির বিভাগসমূহ",
  "Enter or select":"লিখুন অথবা নির্বাচন করুন",
  "● Connected":"● সংযুক্ত",
  "প্রতি অ্যাকাউন্টে একটি view count":"প্রতি অ্যাকাউন্টে একটি ভিউ গণনা",
  "এখনো কোনো Reel নেই":"এখনো কোনো রিল নেই",
  "প্রথম Reel তৈরি করুন":"প্রথম রিল তৈরি করুন",
  "সর্বোচ্চ ২৫ MB":"সর্বোচ্চ ২৫ এমবি"
})

const reverseTranslations: Record<string, string> = Object.fromEntries(Object.entries(translations).map(([bn, en]) => [en, bn]))
function translate(value: string, language: 'bn'|'en') {
  const allPairs = [...Object.entries(translations), ...Object.entries(reverseTranslations)]
  const pairs = allPairs
    .filter(([source, target]) => language === 'bn'
      ? /[\u0980-\u09FF]/.test(target) && /[A-Za-z]/.test(source) && source !== target
      : /[\u0980-\u09FF]/.test(source) && /[A-Za-z]/.test(target) && source !== target)
    .sort((a, b) => b[0].length - a[0].length)
  let result = value
  for (const [source, target] of pairs) {
    if (source && result.includes(source)) result = result.split(source).join(target)
  }
  return result
}


function PublicInfoPage({ page }: { page: 'Privacy Policy' | 'Contact' | 'Terms of Service' | 'About Us' | 'Community Guidelines' }) {
  const isPrivacy = page === 'Privacy Policy'
  const isContact = page === 'Contact'
  const isTerms = page === 'Terms of Service'
  const isAbout = page === 'About Us'
  const isGuidelines = page === 'Community Guidelines'
  const email = 'mdmilonislamashik@gmail.com'
  const updated = '20 December 2026'
  const sectionStyle: CSSProperties = { width: 'min(100%, 900px)', margin: '0 auto', padding: 'clamp(22px,5vw,52px)', borderRadius: 22, background: '#fff', color: '#172033', border: '1px solid #e2e8f0', boxShadow: '0 16px 48px rgba(15,23,42,.08)', lineHeight: 1.75 }
  const headingStyle: CSSProperties = { color: '#102b46', margin: '26px 0 8px', fontSize: 19 }
  return <main style={{ minHeight: '100vh', padding: 'clamp(14px,3vw,32px)', background: '#f3f6fb', color: '#172033' }}>
    <div style={{ width: 'min(100%, 900px)', margin: '0 auto 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
      <a href="/" style={{ color: '#123b5d', fontWeight: 900, textDecoration: 'none', letterSpacing: '.03em' }}>JUSTICE ULM</a>
      <nav aria-label="Public pages" style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 14 }}>
        <a href="/about/" style={{ color: '#175a80' }}>About</a><a href="/contact/" style={{ color: '#175a80' }}>Contact</a><a href="/terms/" style={{ color: '#175a80' }}>Terms</a><a href="/community-guidelines/" style={{ color: '#175a80' }}>Guidelines</a><a href="/privacy/" style={{ color: '#175a80' }}>Privacy</a>
      </nav>
    </div>
    <article style={sectionStyle}>
      <span style={{ color: '#0f766e', fontSize: 11, fontWeight: 900, letterSpacing: '.14em' }}>JUSTICE ULM · {isPrivacy ? 'PRIVACY' : isContact ? 'SUPPORT' : isTerms ? 'TERMS' : isAbout ? 'ABOUT' : 'COMMUNITY'}</span>
      <h1 style={{ fontSize: 'clamp(28px,5vw,38px)', lineHeight: 1.2, margin: '8px 0 4px', color: '#102b46' }}>{isPrivacy ? 'Privacy Policy' : isContact ? 'Contact Justice ULM' : page}</h1>
      <p style={{ color: '#64748b', fontSize: 13 }}>Last updated: {updated}</p>
      {isAbout ? <>
        <p>Justice ULM is a social and community platform designed to help people create profiles, share posts and media, communicate, discover communities, and participate in online discussions.</p>
        <h2 style={headingStyle}>Our purpose</h2>
        <p>Our goal is to provide a space for expression, community participation, and responsible sharing. The platform includes social features such as feeds, profiles, discussions, messaging, and creator-oriented tools as they become available.</p>
        <h2 style={headingStyle}>Responsible participation</h2>
        <p>Members are expected to respect other people, share content they have the right to use, protect personal information, and follow our Community Guidelines and Terms of Service.</p>
        <h2 style={headingStyle}>Contact</h2>
        <p>For general questions or feedback, email <a href={'mailto:' + email}>{email}</a>.</p>
      </> : isTerms ? <>
        <p>These Terms of Service apply when you access or use Justice ULM. By using the service, you agree to follow these terms and applicable laws. If you do not agree, do not use the service.</p>
        <h2 style={headingStyle}>Accounts and security</h2>
        <p>You are responsible for providing accurate account information, keeping your sign-in credentials confidential, and activity performed through your account. Notify us if you believe your account has been compromised. Do not share passwords or verification codes.</p>
        <h2 style={headingStyle}>User content and permissions</h2>
        <p>You retain responsibility for content you submit. You must own it or have all permissions required to upload, publish, display, and share it. By submitting content, you allow Justice ULM to host, store, process, and display it as needed to operate the features you choose. This limited operational permission does not transfer ownership of your content to the platform.</p>
        <h2 style={headingStyle}>Prohibited conduct</h2>
        <p>You must not use the service for fraud, spam, harassment, threats, hate, unlawful activity, privacy violations, intellectual-property infringement, malware distribution, artificial engagement, or attempts to disrupt, probe, or bypass platform security.</p>
        <h2 style={headingStyle}>Moderation and enforcement</h2>
        <p>We may review reported content and take reasonable action where permitted by law and platform capabilities, including restricting content or access, suspending accounts, or referring serious matters to appropriate authorities. Reports are allegations and may require review.</p>
        <h2 style={headingStyle}>Third-party services and advertisements</h2>
        <p>Some features may rely on third-party services. Their terms and policies may apply. Advertisements may be displayed where enabled. The presence of an advertisement does not mean Justice ULM endorses the advertiser or its claims.</p>
        <h2 style={headingStyle}>Availability and changes</h2>
        <p>Features may change, be unavailable, or be discontinued. We aim to maintain the service but do not guarantee uninterrupted or error-free availability. We may update these terms and publish the latest version on this page.</p>
        <h2 style={headingStyle}>Disclaimer and liability</h2>
        <p>To the extent permitted by applicable law, the service is provided on an “as available” basis. Nothing in these terms excludes rights or liabilities that cannot lawfully be excluded.</p>
        <h2 style={headingStyle}>Contact</h2>
        <p>Questions about these terms can be sent to <a href={'mailto:' + email}>{email}</a>.</p>
      </> : isGuidelines ? <>
        <p>These Community Guidelines help keep Justice ULM useful, respectful, and safer for everyone. They apply to posts, comments, profiles, messages, groups, media, and other community interactions.</p>
        <h2 style={headingStyle}>Be respectful</h2>
        <p>Do not harass, bully, threaten, intimidate, or target people with hateful or abusive conduct. Respect disagreement and avoid personal attacks.</p>
        <h2 style={headingStyle}>Share lawful and authentic content</h2>
        <p>Do not publish scams, impersonation, misleading schemes, spam, manipulated engagement, or content that violates another person's copyright, privacy, or other rights. Clearly identify content that could otherwise mislead viewers.</p>
        <h2 style={headingStyle}>Protect privacy</h2>
        <p>Do not expose another person's private information, credentials, intimate material, or documents without lawful authority and consent. Never post passwords, verification codes, or financial account details.</p>
        <h2 style={headingStyle}>No harmful or illegal activity</h2>
        <p>Do not use Justice ULM to promote violence, exploitation, illegal goods or services, malware, or other dangerous or unlawful activity.</p>
        <h2 style={headingStyle}>Report concerns</h2>
        <p>Use available reporting tools to flag content you believe violates these guidelines. Provide accurate information and do not submit knowingly false or abusive reports.</p>
        <h2 style={headingStyle}>Enforcement</h2>
        <p>Violations may lead to content removal, feature restrictions, account suspension, or other appropriate action, depending on severity and applicable law.</p>
        <h2 style={headingStyle}>Contact</h2>
        <p>For safety concerns or questions, email <a href={'mailto:' + email}>{email}</a>.</p>
      </> : isPrivacy ? <>
        <p>Justice ULM respects your privacy. This policy explains, in general terms, how information may be handled when you visit or use the Justice ULM website and its social and community features.</p>
        <h2 style={headingStyle}>Information you provide</h2>
        <p>Depending on the features you use, you may provide account details such as your name, email address, profile information, posts, comments, messages, photos, videos, documents, and information submitted for account verification or support.</p>
        <h2 style={headingStyle}>Information collected when you use the service</h2>
        <p>The service and its hosting or infrastructure providers may process technical information needed to operate and secure the website, such as device and browser information, log data, approximate network information, usage events, and diagnostic information.</p>
        <h2 style={headingStyle}>How information is used</h2>
        <p>Information may be used to create and manage accounts, display content and profiles, provide messaging and community features, maintain security, prevent abuse and fraud, respond to support requests, improve the service, and meet applicable legal obligations.</p>
        <h2 style={headingStyle}>Content visibility and sharing</h2>
        <p>Content visibility depends on the privacy settings and feature you choose. Public posts and profile details may be visible to other visitors. Do not publish sensitive personal information or documents unless you intend to share them. Information may also be processed by service providers where needed to deliver a feature.</p>
        <h2 style={headingStyle}>Storage and service providers</h2>
        <p>Justice ULM uses third-party infrastructure and service providers to operate the website, which may process or store information on the platform's behalf. Their processing is subject to their own terms and privacy practices. Access to information should be limited to operational, security, and support needs.</p>
        <h2 style={headingStyle}>Cookies, local storage and similar technologies</h2>
        <p>The website may use browser storage and similar technologies to maintain sessions, remember preferences, support security, and improve functionality. You can manage cookies and site data through your browser settings; some features may not work correctly if these are disabled.</p>
        <h2 style={headingStyle}>Advertising</h2>
        <p>Justice ULM may display advertisements from direct advertisers. If Google AdSense or Google Ad Manager is integrated and enabled in the future, Google and its partners may use cookies or similar technologies to serve, measure, and personalize ads as permitted by their policies and your choices. Advertising features will be subject to the applicable provider disclosures and consent requirements.</p>
        <h2 style={headingStyle}>Your choices and requests</h2>
        <p>You may review or update certain account information through available account settings. To ask a privacy question or request help concerning your information, contact us at <a href={'mailto:' + email}>{email}</a>. We may need to verify your identity before acting on a request.</p>
        <h2 style={headingStyle}>Children's privacy</h2>
        <p>Justice ULM is not intended to knowingly collect personal information from children in violation of applicable law. If you believe a child has provided personal information improperly, contact us so the matter can be reviewed.</p>
        <h2 style={headingStyle}>Changes to this policy</h2>
        <p>This policy may be updated as the service changes. The latest version will be published on this page with its updated date.</p>
        <h2 style={headingStyle}>Contact</h2>
        <p>For privacy questions, email <a href={'mailto:' + email}>{email}</a>.</p>
      </> : <>
        <p>For questions, account assistance, privacy requests, reporting a website issue, or business enquiries, contact the Justice ULM team by email.</p>
        <h2 style={headingStyle}>Email support</h2>
        <p><a href={'mailto:' + email} style={{ fontWeight: 800 }}>{email}</a></p>
        <p>When contacting us, describe the issue clearly. Do not send passwords, one-time verification codes, payment card details, or other secret credentials by email.</p>
        <h2 style={headingStyle}>Website</h2>
        <p><a href="https://justice-ulm.vercel.app/">https://justice-ulm.vercel.app/</a></p>
        <h2 style={headingStyle}>Privacy</h2>
        <p>Read our <a href="/privacy/">Privacy Policy</a> to learn how information may be handled when using Justice ULM.</p>
      </>}
      <div style={{ marginTop: 32, paddingTop: 18, borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', fontSize: 13, color: '#64748b' }}>
        <span>© {new Date().getFullYear()} Justice ULM</span><a href="/" style={{ color: '#175a80' }}>Return to Justice ULM</a>
      </div>
    </article>
  </main>
}

export default function App() {
  useEffect(() => {
    const handleGlobalTap = (event: MouseEvent) => {
      if (!event.isTrusted) return
      const target = event.target
      if (target instanceof Element && target.closest('[data-no-haptic="true"]')) return
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(12)
      }
    }
    document.addEventListener('click', handleGlobalTap, true)
    return () => document.removeEventListener('click', handleGlobalTap, true)
  }, [])
  // One delegated voice-typing control serves every editable text field, including
  // fields rendered later by modals, chat panels and lazy-loaded modules.
  useEffect(() => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'justice-global-voice-typing'
    button.textContent = '🎙'
    button.setAttribute('aria-label', 'Start voice typing')
    button.title = 'ভয়েস টাইপিং শুরু করুন'
    Object.assign(button.style, {
      position: 'fixed', right: '16px', top: 'auto', bottom: '24px',
      zIndex: '10050', width: '48px', height: '48px', border: '0',
      borderRadius: '50%', background: 'linear-gradient(145deg,#0f9f8f,#08756f)',
      color: '#fff', fontSize: '22px', boxShadow: '0 5px 18px rgba(0,0,0,.28)',
      cursor: 'pointer', display: 'none', alignItems: 'center', justifyContent: 'center'
    })
    document.body.appendChild(button)

    const SpeechRecognitionCtor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    let recognition: any = null
    let activeTarget: HTMLElement | null = null
    let listening = false
    let originalButtonLabel = '🎙'

    const isEditableText = (element: Element | null): element is HTMLElement => {
      if (!element || !(element instanceof HTMLElement)) return false
      if (element instanceof HTMLTextAreaElement) return !element.disabled && !element.readOnly
      if (element instanceof HTMLInputElement) {
        const excluded = ['password','hidden','file','submit','button','reset','checkbox','radio','range','color','date','time','datetime-local','month','week','image','number']
        return !element.disabled && !element.readOnly && !excluded.includes(element.type)
      }
      return element.isContentEditable || element.getAttribute('role') === 'textbox'
    }

    const positionButton = () => {
      if (!activeTarget || !document.contains(activeTarget)) return
      const viewport = window.visualViewport
      if (viewport) {
        button.style.top = Math.max(8, viewport.offsetTop + viewport.height - 62) + 'px'
        button.style.bottom = 'auto'
      }
    }
    const showFor = (target: HTMLElement) => {
      activeTarget = target
      button.style.display = 'flex'
      positionButton()
    }
    const stopRecognition = () => {
      if (recognition && listening) recognition.stop()
    }
    const appendTranscript = (transcript: string) => {
      const target = activeTarget
      if (!target || !document.contains(target) || !transcript.trim()) return
      target.focus()
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
        let start = target.value.length
        let end = start
        try { start = target.selectionStart ?? start; end = target.selectionEnd ?? start } catch { /* Some input types do not expose a text selection. */ }
        const before = target.value.slice(0, start)
        const after = target.value.slice(end)
        const spacer = before && !/\\s$/.test(before) ? ' ' : ''
        const value = before + spacer + transcript.trim() + after
        const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(target), 'value')?.set
        setter?.call(target, value)
        const cursor = (before + spacer + transcript.trim()).length
        try { target.setSelectionRange(cursor, cursor) } catch { /* Selection APIs are unavailable for some input types. */ }
        target.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: transcript }))
      } else {
        const selection = window.getSelection()
        if (selection && selection.rangeCount) {
          const range = selection.getRangeAt(0)
          range.deleteContents()
          const textNode = document.createTextNode((range.startOffset > 0 ? ' ' : '') + transcript.trim())
          range.insertNode(textNode)
          range.setStartAfter(textNode)
          range.collapse(true)
          selection.removeAllRanges()
          selection.addRange(range)
        } else {
          target.append(document.createTextNode(transcript.trim()))
        }
        target.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: transcript }))
      }
    }

    button.addEventListener('click', () => {
      if (!activeTarget || !document.contains(activeTarget)) return
      if (!SpeechRecognitionCtor) {
        window.alert('এই ব্রাউজারে ভয়েস টাইপিং সমর্থিত নয়। Android Chrome বা সমর্থিত Chrome browser ব্যবহার করুন।')
        return
      }
      if (listening) {
        stopRecognition()
        return
      }
      try {
        recognition = new SpeechRecognitionCtor()
        recognition.continuous = true
        recognition.interimResults = true
        const language = localStorage.getItem('justice-ulm-site-language') || 'bn'
        recognition.lang = language === 'bn' ? 'bn-BD' : 'en-US'
        recognition.onresult = (event: any) => {
          let finalText = ''
          for (let i = event.resultIndex; i < event.results.length; i++) {
            if (event.results[i].isFinal) finalText += event.results[i][0].transcript
          }
          if (finalText) appendTranscript(finalText)
        }
        recognition.onerror = (event: any) => {
          if (event.error !== 'no-speech' && event.error !== 'aborted') {
            window.alert(event.error === 'not-allowed'
              ? 'ভয়েস টাইপিংয়ের জন্য মাইক্রোফোন অনুমতি দিন।'
              : 'ভয়েস টাইপিং চালু করা যায়নি। আবার চেষ্টা করুন।')
          }
        }
        recognition.onend = () => {
          listening = false
          button.textContent = originalButtonLabel
          button.setAttribute('aria-label', 'Start voice typing')
          button.title = 'ভয়েস টাইপিং শুরু করুন'
        }
        recognition.start()
        listening = true
        originalButtonLabel = button.textContent || '🎙'
        button.textContent = '■'
        button.setAttribute('aria-label', 'Stop voice typing')
        button.title = 'ভয়েস টাইপিং বন্ধ করুন'
      } catch {
        listening = false
        window.alert('মাইক্রোফোন চালু করা যায়নি। HTTPS সংযোগ ও মাইক্রোফোন অনুমতি পরীক্ষা করুন।')
      }
    })

    const handleFocus = (event: FocusEvent) => {
      const target = event.target as Element | null
      if (isEditableText(target)) showFor(target)
      else if (target && target !== button && !button.contains(target)) button.style.display = 'none'
    }
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null
      if (target && !button.contains(target) && !isEditableText(target)) {
        button.style.display = 'none'
        stopRecognition()
      }
    }
    document.addEventListener('focusin', handleFocus, true)
    document.addEventListener('pointerdown', handlePointerDown, true)
    window.visualViewport?.addEventListener('resize', positionButton)
    window.visualViewport?.addEventListener('scroll', positionButton)
    window.addEventListener('resize', positionButton)
    return () => {
      stopRecognition()
      document.removeEventListener('focusin', handleFocus, true)
      document.removeEventListener('pointerdown', handlePointerDown, true)
      window.visualViewport?.removeEventListener('resize', positionButton)
      window.visualViewport?.removeEventListener('scroll', positionButton)
      window.removeEventListener('resize', positionButton)
      button.remove()
    }
  }, [])
  const [session, setSession] = useState<any>(null)
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false)
  const [kycStatus, setKycStatus] = useState<string | null>(null)
  const [posts, setPosts] = useState<Post[]>([])
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([])
  const [followedUserIds, setFollowedUserIds] = useState<string[]>([])
  const [followBusyIds, setFollowBusyIds] = useState<string[]>([])
  const [reactionPickerPostId, setReactionPickerPostId] = useState<string | null>(null)
  const [protestPanelPostId, setProtestPanelPostId] = useState<string | null>(null)
  const [commentPanelPostId, setCommentPanelPostId] = useState<string | null>(null)
  const [shareMenuPostId, setShareMenuPostId] = useState<string | null>(null)
  const [reactionDetailsPostId, setReactionDetailsPostId] = useState<string | null>(null)
  const [reactionDetailsFilter, setReactionDetailsFilter] = useState<string | null>(null)
  const [postCollection, setPostCollection] = useState<'feed'|'archive'|'trash'>('feed')
  const [content, setContent] = useState('')
  const [codeProject, setCodeProject] = useState<{title:string;language:string;code:string}|null>(null)
  const [lawSearch, setLawSearch] = useState('')
  const [lawLibraryOpen, setLawLibraryOpen] = useState(false)
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({})
  const [commentBusyPostId, setCommentBusyPostId] = useState<string | null>(null)
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({})
  const [replyBusyId, setReplyBusyId] = useState<string | null>(null)
  const [replyingToCommentId, setReplyingToCommentId] = useState<string | null>(null)
  const [privacyEditorPostId, setPrivacyEditorPostId] = useState<string | null>(null)
  const [reportPostTarget, setReportPostTarget] = useState<Post | null>(null)
  const [reportUserTarget, setReportUserTarget] = useState<{id:string;username?:string|null;display_name?:string|null}|null>(null)
  const [reportUserReason, setReportUserReason] = useState('harassment')
  const [reportUserDetails, setReportUserDetails] = useState('')
  const [reportReason, setReportReason] = useState('spam')
  const [reportDetails, setReportDetails] = useState('')
  const [privacyDraft, setPrivacyDraft] = useState<'public'|'followers'|'private'>('public')
  const [declaredSource, setDeclaredSource] = useState('original')
  const [editDialog, setEditDialog] = useState<{post: Post; value: string; codeMode: boolean} | null>(null)
  const [shareBusyPostId, setShareBusyPostId] = useState<string | null>(null)
  const [selectedAttachment, setSelectedAttachment] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [homeNavigating, setHomeNavigating] = useState(false)
  const reactionPressTimer = useRef<number | null>(null)
  const reactionLongPressTriggered = useRef(false)
  const reactionInFlightPostIds = useRef<Set<string>>(new Set())
  const [authInitialized, setAuthInitialized] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)
  const [showIntroCover, setShowIntroCover] = useState(true)
  const [introCoverLeaving, setIntroCoverLeaving] = useState(false)
  useEffect(() => {
    if (!authInitialized || initialLoading) return
    const leaveTimer = window.setTimeout(() => setIntroCoverLeaving(true), 850)
    const removeTimer = window.setTimeout(() => setShowIntroCover(false), 1450)
    return () => { window.clearTimeout(leaveTimer); window.clearTimeout(removeTimer) }
  }, [authInitialized, initialLoading])
  useEffect(() => {
    const previous = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    const resetHomeScroll = () => {
      if (!getRouteSection() && !window.location.hash && !window.location.pathname.endsWith('/profile')) window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
    }
    resetHomeScroll()
    const frame = window.requestAnimationFrame(resetHomeScroll)
    window.addEventListener('pageshow', resetHomeScroll)
    return () => { window.cancelAnimationFrame(frame); window.removeEventListener('pageshow', resetHomeScroll); window.history.scrollRestoration = previous }
  }, [])
  useEffect(() => { if (!homeNavigating) return; const timer = window.setTimeout(() => setHomeNavigating(false), 380); return () => window.clearTimeout(timer) }, [homeNavigating])
  const [authMode, setAuthMode] = useState<'login'|'signup'>('login')
  const [termsConsentChecked, setTermsConsentChecked] = useState(false)
  const [termsAcceptBusy, setTermsAcceptBusy] = useState(false)
  const needsTermsAcceptance = Boolean(session?.user?.id && (session.user.user_metadata?.terms_version !== CURRENT_TERMS_VERSION || !session.user.user_metadata?.terms_accepted_at))
  useEffect(() => { setTermsConsentChecked(false) }, [session?.user?.id])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmDialog,setConfirmDialog] = useState<{title:string;description:string;confirmLabel?:string;requireText?:string;onConfirm:()=>void|Promise<void>}|null>(null)
  const [notice, setNoticeRaw] = useState('')
  function setNotice(message: string) { setNoticeRaw(translate(message, preferredLanguage)) }
  const [showSettings, setShowSettings] = useState(false)
  const [showMainMenu, setShowMainMenu] = useState(false)
  const [showGlobalSearch, setShowGlobalSearch] = useState(false)
  const [globalSearchQuery, setGlobalSearchQuery] = useState('')
  const [globalSearchResults, setGlobalSearchResults] = useState<any[]>([])
  const [globalSearchLoading, setGlobalSearchLoading] = useState(false)
  const [globalSearchError, setGlobalSearchError] = useState('')
  const [showProfileSettings, setShowProfileSettings] = useState(false)
  const [showProfileManagementCenter, setShowProfileManagementCenter] = useState(false)
  const [showProfileMoreTools, setShowProfileMoreTools] = useState(false)
  const [showBlockedUsersCenter, setShowBlockedUsersCenter] = useState(false)
  const [activeProfileSettingsTab, setActiveProfileSettingsTab] = useState<'Profile'|'Privacy'|'Notifications'|'Appearance'|'Security'>('Profile')
  const [viewedProfile, setViewedProfile] = useState<(Profile & { bio?: string | null; profile_locked?: boolean }) | null>(null)
  const [activeProfileTab, setActiveProfileTab] = useState<'Posts'|'About'|'Photos'|'Videos'|'Friends'|'Documents'>('Posts')
  const [profilePostSearch, setProfilePostSearch] = useState('')
  const [profileFollowerCount, setProfileFollowerCount] = useState(0)
  const [profileFollowingCount, setProfileFollowingCount] = useState(0)
  const [profileFriendRequest, setProfileFriendRequest] = useState<{id:string;status:'pending'|'accepted'|'declined';direction:'incoming'|'outgoing'|'accepted'}|null>(null)
  const [profileFriendBusy, setProfileFriendBusy] = useState(false)
  const [profileIsBlocked, setProfileIsBlocked] = useState(false)
  const [profileActionBusy, setProfileActionBusy] = useState(false)
  const [viewedProfilePosts, setViewedProfilePosts] = useState<Post[]>([])
  const [viewedProfileToolEntries, setViewedProfileToolEntries] = useState<any[]>([])
  useEffect(() => {
    let active = true
    const loadProfileToolEntries = async () => {
      if (!viewedProfile?.id || !supabase) { if (active) setViewedProfileToolEntries([]); return }
      const { data, error } = await supabase.from('profile_tool_entries')
        .select('id,tool_key,title,summary,details,link_url,start_date,end_date,audience,created_at')
        .eq('owner_id', viewedProfile.id)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false })
      if (active) setViewedProfileToolEntries(error ? [] : (data || []))
    }
    void loadProfileToolEntries()
    return () => { active = false }
  }, [viewedProfile?.id])

  const [viewedProfileCanSeeContent, setViewedProfileCanSeeContent] = useState(true)
  const [profileLoading, setProfileLoading] = useState(false)
  const [activeSocialSection, setActiveSocialSection] = useState<string | null>(() => getRouteSection())
  const [activePrimaryNav, setActivePrimaryNav] = useState(() => getRouteSection() || ('News Feed'))
  useEffect(() => {
    if (initialLoading || activeSocialSection || viewedProfile) return
    const frame = window.requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior }))
    return () => window.cancelAnimationFrame(frame)
  }, [initialLoading, activeSocialSection, viewedProfile])
  const [unreadMessageCount, setUnreadMessageCount] = useState(0)
  const [socialNotifications, setSocialNotifications] = useState<any[]>([])
  const [socialNotificationActors, setSocialNotificationActors] = useState<Record<string, any>>({})
  const [notificationFilter, setNotificationFilter] = useState<'all'|'unread'|'read'>('all')
  const [unreadSocialNotificationCount, setUnreadSocialNotificationCount] = useState(0)
  const [showSocialNotifications, setShowSocialNotifications] = useState(false)
  const [showNotificationsPage, setShowNotificationsPage] = useState(false)
  const [notificationSearch, setNotificationSearch] = useState('')
  const [notificationTypeFilter, setNotificationTypeFilter] = useState('all')
  const [showHelpSupport, setShowHelpSupport] = useState(false)
  const [showAddAccount, setShowAddAccount] = useState(false)
  const [showKycPanel, setShowKycPanel] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [bio, setBio] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showSecuritySettings, setShowSecuritySettings] = useState(false)
  const [inAppNotifications, setInAppNotifications] = useState(true)
  const [emailNotifications, setEmailNotifications] = useState(false)
  const [isDeactivated, setIsDeactivated] = useState(false)
  const [defaultVisibility, setDefaultVisibility] = useState<'public'|'followers'|'private'>(() => (localStorage.getItem('justice-ulm-visibility') as 'public'|'followers'|'private') || 'public')
  const [preferredLanguage, setPreferredLanguage] = useState<'bn'|'en'>(() => localStorage.getItem('justice-ulm-site-language') === 'bn' ? 'bn' : 'en')
  const [colorMode, setColorMode] = useState<'light'|'dark'|'system'>(() => (localStorage.getItem('justice-ulm-color-mode') as 'light'|'dark'|'system') || 'system')
  useEffect(() => {
    const root = document.documentElement
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => { root.dataset.theme = colorMode === 'system' ? (media.matches ? 'dark' : 'light') : colorMode }
    apply()
    localStorage.setItem('justice-ulm-color-mode', colorMode)
    media.addEventListener?.('change', apply)
    return () => media.removeEventListener?.('change', apply)
  }, [colorMode])
  const [preferredRegion, setPreferredRegion] = useState(() => localStorage.getItem('justice-ulm-region') || 'BD')
  const [profileCountry,setProfileCountry]=useState('Bangladesh')
  const [profileDivision,setProfileDivision]=useState('')
  const [profileDistrict,setProfileDistrict]=useState('')
  const [profileUpazila,setProfileUpazila]=useState('')
  const [profileUnion,setProfileUnion]=useState('')
  const [profileVillage,setProfileVillage]=useState('')
  const [profileLocked,setProfileLocked]=useState(false)
  const [viewedProfileSaved,setViewedProfileSaved]=useState(false)
  const [profileDocuments,setProfileDocuments]=useState<any[]>([])
  const [viewedProfileFriends,setViewedProfileFriends]=useState<Profile[]>([])
  const [profileDocumentAudience,setProfileDocumentAudience]=useState<'public'|'friends'|'private'>('private')
  const [profileDocumentBusy,setProfileDocumentBusy]=useState(false)

  useEffect(() => {
    const handleLanguageChange = (event: Event) => {
      const next = (event as CustomEvent<string>).detail
      if (next === 'en' || next === 'bn') {
        localStorage.setItem('justice-ulm-site-language', next)
        setPreferredLanguage(next)
      }
    }
    window.addEventListener('justice-language-change', handleLanguageChange)
    return () => window.removeEventListener('justice-language-change', handleLanguageChange)
  }, [])

  useEffect(() => {
    document.documentElement.lang = preferredLanguage
    document.documentElement.dir = 'ltr'
    localStorage.setItem('justice-ulm-site-language', preferredLanguage)
    const excluded = 'input,textarea,.auth-gate,.auth-gate-card,.auth-card,.auth-brand-panel,.settings-auth-card,.post-content,.comment-body,.user-generated,.profile-name,.chat-messages p,.chat-reply-preview,.chat-reply-bar,.group-post p,[contenteditable="true"],script,style'
    const translateTree = (root: Node) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement
          if (!parent || parent.closest(excluded)) return NodeFilter.FILTER_REJECT
          return NodeFilter.FILTER_ACCEPT
        }
      })
      const nodes: Text[] = []
      while (walker.nextNode()) nodes.push(walker.currentNode as Text)
      for (const node of nodes) {
        const original = node.nodeValue || ''
        const trimmed = original.trim()
        if (!trimmed) continue
        const translated = translate(trimmed, preferredLanguage)
        if (translated && translated !== trimmed) {
          const start = original.indexOf(trimmed)
          node.nodeValue = original.slice(0, start) + translated + original.slice(start + trimmed.length)
        }
      }
      const elements = root instanceof Element ? [root, ...Array.from(root.querySelectorAll('*'))] : []
      for (const element of elements) {
        if (element.closest(excluded)) continue
        for (const attr of ['placeholder', 'aria-label', 'aria-description', 'title', 'alt']) {
          const value = element.getAttribute(attr)
          if (value && (attr !== 'alt' || /(প্রোফাইল ছবি|ফেস ভেরিফিকেশন ছবি|পুরোনো পোস্টের ছবি)/.test(value))) { const translated = translate(value, preferredLanguage); if (translated !== value) element.setAttribute(attr, translated) }
        }
      }
    }
    translateTree(document.body)
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'childList') record.addedNodes.forEach(node => translateTree(node))
        else if (record.type === 'attributes' && record.target instanceof Element) { const attr = record.attributeName; const value = attr ? record.target.getAttribute(attr) : null; if (attr && value && !record.target.closest(excluded) && (attr !== 'alt' || /(প্রোফাইল ছবি|ফেস ভেরিফিকেশন ছবি|পুরোনো পোস্টের ছবি)/.test(value))) { const translated = translate(value, preferredLanguage); if (translated !== value) record.target.setAttribute(attr, translated) } }
        else if (record.type === 'characterData' && record.target.parentElement && !record.target.parentElement.closest(excluded)) {
          const node = record.target as Text
          const value = (node.nodeValue || '').trim()
          if (value) { const translated = translate(value, preferredLanguage); if (translated !== value) node.nodeValue = translated }
        }
      }
    })
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'aria-label', 'aria-description', 'title', 'alt'] })
    return () => observer.disconnect()
  }, [preferredLanguage])

  useEffect(() => {
    const syncRoute = () => setActiveSocialSection(getRouteSection())
    window.addEventListener('hashchange', syncRoute)
    window.addEventListener('popstate', syncRoute)
    return () => { window.removeEventListener('hashchange', syncRoute); window.removeEventListener('popstate', syncRoute) }
  }, [])

  async function openUserProfile(userId: string) {
    if (!supabase || !userId) return
    setProfileLoading(true)
    setActiveProfileTab('Posts')
    setProfilePostSearch('')
    setViewedProfile(null)
    setViewedProfilePosts([])
    setViewedProfileCanSeeContent(true)
    setProfileDocuments([])
    setViewedProfileFriends([])
    setProfileFollowerCount(0)
    setProfileFollowingCount(0)
    try {
      const { data: profile, error: profileError } = await supabase.from('profiles').select('id,display_name,display_name_style,profile_theme,status_message,website_url,social_links,username,avatar_url,bio,profile_locked,is_active,admin_deleted_at,admin_banned_until,country,division,district,upazila,union_name,village,birthday_date,birthday_visibility,created_at').eq('id', userId).maybeSingle()
      if (profileError) throw profileError
      if (!profile) { setNotice('This user profile could not be found.'); return }
      const profileBanned = profile.admin_banned_until && new Date(profile.admin_banned_until).getTime() > Date.now()
      if (profile.is_active === false || profile.admin_deleted_at || profileBanned) {
        setViewedProfile(null)
        setNotice('This account is currently unavailable.')
        return
      }
      setViewedProfile(profile as Profile & { bio?: string | null; profile_locked?: boolean })
      setProfileIsBlocked(false)
      if (session?.user?.id && userId !== session.user.id) {
        const { data: blockRow, error: blockError } = await supabase.from('user_blocks').select('id').eq('blocker_id',session.user.id).eq('blocked_user_id',userId).maybeSingle()
        if (blockError) throw blockError
        if (blockRow) {
          setProfileIsBlocked(true)
          setViewedProfileCanSeeContent(false)
          setViewedProfile({ ...profile, bio: null, avatar_url: null, country: null, division: null, district: null, upazila: null, union_name: null, village: null, birthday_date: null })
          return
        }
      }
      const [{ count: followerCount, error: followerCountError }, { count: followingCount, error: followingCountError }, { data: myFollowRow, error: myFollowError }] = await Promise.all([
        supabase.from('follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', userId),
        supabase.from('follows').select('following_id', { count: 'exact', head: true }).eq('follower_id', userId),
        session?.user?.id && userId !== session.user.id
          ? supabase.from('follows').select('following_id').eq('follower_id', session.user.id).eq('following_id', userId).maybeSingle()
          : Promise.resolve({ data: null, error: null })
      ])
      if (followerCountError) throw followerCountError
      if (followingCountError) throw followingCountError
      if (myFollowError) throw myFollowError
      setProfileFollowerCount(followerCount || 0)
      setProfileFollowingCount(followingCount || 0)
      setFollowedUserIds(current => userId === session?.user?.id ? current : (myFollowRow ? [...new Set([...current, userId])] : current.filter(id => id !== userId)))
      const isOwner = userId === session?.user?.id
      setProfileFriendRequest(null)
      if (!isOwner && session?.user?.id) {
        const { data: relationship, error: relationshipError } = await supabase.from('friend_requests').select('id,sender_id,recipient_id,status')
          .or('and(sender_id.eq.' + session.user.id + ',recipient_id.eq.' + userId + '),and(sender_id.eq.' + userId + ',recipient_id.eq.' + session.user.id + ')')
          .in('status', ['pending','accepted']).order('created_at', { ascending: false }).limit(1).maybeSingle()
        if (relationshipError) throw relationshipError
        if (relationship?.status === 'accepted') setProfileFriendRequest({ id: relationship.id, status: 'accepted', direction: 'accepted' })
        else if (relationship?.status === 'pending') setProfileFriendRequest({ id: relationship.id, status: 'pending', direction: relationship.sender_id === session.user.id ? 'outgoing' : 'incoming' })
      }
      let isAcceptedFriend = false
      if (!isOwner) {
        const { data: friendship, error: friendshipError } = await supabase.from('friend_requests').select('id').eq('status', 'accepted').or('and(sender_id.eq.' + session?.user?.id + ',recipient_id.eq.' + userId + '),and(sender_id.eq.' + userId + ',recipient_id.eq.' + session?.user?.id + ')').limit(1).maybeSingle()
        if (friendshipError) throw friendshipError
        isAcceptedFriend = !!friendship
      }
      const canSeeLockedContent = isOwner || isAcceptedFriend
      setViewedProfileCanSeeContent(!profile.profile_locked || canSeeLockedContent)
      if (profile.profile_locked && !canSeeLockedContent) {
        setViewedProfile({ ...profile, bio: null, avatar_url: null, country: null, division: null, district: null, upazila: null, union_name: null, village: null, birthday_date: null })
        return
      }
      if (userId !== session?.user?.id) {
        const { data: savedRow, error: savedError } = await supabase.from('saved_profiles').select('saved_profile_id').eq('user_id', session?.user?.id || '').eq('saved_profile_id', userId).maybeSingle()
        if (savedError) throw savedError
        setViewedProfileSaved(!!savedRow)
      } else setViewedProfileSaved(false)
      let query = supabase.from('posts').select('id,user_id,content,media_url,media_type,visibility,created_at').eq('user_id', userId).is('archived_at', null).is('trashed_at', null).order('created_at', { ascending: false }).limit(1000)
      const { data: profilePosts, error: postsError } = await query
      if (postsError) throw postsError
      const resolvedProfilePosts = await resolveDrivePostMedia((profilePosts || []) as Post[])
      setViewedProfilePosts(resolvedProfilePosts)
      const { data: docs, error: docsError } = await supabase.from('profile_documents').select('id,owner_id,file_name,storage_path,mime_type,size_bytes,audience,created_at').eq('owner_id', userId).order('created_at', { ascending: false })
      if (docsError) throw docsError
      const docsWithLinks = await Promise.all((docs || []).map(async (doc: any) => {
        const { data: signed, error: signedError } = await supabase!.storage.from('profile-documents').createSignedUrl(doc.storage_path, 600)
        return { ...doc, signedUrl: signedError ? null : signed?.signedUrl || null }
      }))
      setProfileDocuments(docsWithLinks)
      const { data: friendRows, error: friendRowsError } = await supabase.from('friend_requests').select('sender_id,recipient_id').eq('status', 'accepted').or('sender_id.eq.' + userId + ',recipient_id.eq.' + userId)
      if (friendRowsError) throw friendRowsError
      const friendIds = [...new Set((friendRows || []).map((row: any) => row.sender_id === userId ? row.recipient_id : row.sender_id))]
      if (friendIds.length) {
        const { data: friendProfiles, error: friendProfilesError } = await supabase.from('profiles').select('id,display_name,username,avatar_url').in('id', friendIds)
        if (friendProfilesError) throw friendProfilesError
        setViewedProfileFriends((friendProfiles || []) as Profile[])
      } else setViewedProfileFriends([])
    } catch (error: any) {
      setNotice(error?.message || 'প্রোফাইল লোড করা যায়নি।')
      setViewedProfile(null)
    } finally { setProfileLoading(false) }
  }
  async function toggleProfileBlock() {
    if (!supabase || !session?.user?.id || !viewedProfile || viewedProfile.id === session.user.id || profileActionBusy) return
    const shouldBlock = !profileIsBlocked
    if (!window.confirm(shouldBlock ? 'এই ব্যবহারকারীকে Block করবেন? আপনার প্রোফাইল ভিউতে তার তথ্য লুকানো হবে।' : 'এই ব্যবহারকারীকে Unblock করবেন?')) return
    setProfileActionBusy(true)
    try {
      if (shouldBlock) {
        const { error } = await supabase.from('user_blocks').insert({blocker_id:session.user.id,blocked_user_id:viewedProfile.id})
        if (error && error.code !== '23505') throw error
        setProfileIsBlocked(true)
        setViewedProfileCanSeeContent(false)
        setViewedProfile(current => current ? ({...current,bio:null,avatar_url:null,country:null,division:null,district:null,upazila:null,union_name:null,village:null,birthday_date:null}) : current)
        setViewedProfilePosts([])
        setViewedProfileFriends([])
        setNotice('ব্যবহারকারীকে Block করা হয়েছে।')
      } else {
        const { error } = await supabase.from('user_blocks').delete().eq('blocker_id',session.user.id).eq('blocked_user_id',viewedProfile.id)
        if (error) throw error
        setProfileIsBlocked(false)
        setNotice('ব্যবহারকারীকে Unblock করা হয়েছে। প্রোফাইল রিফ্রেশ করুন।')
      }
    } catch (error:any) { setNotice(error?.message || 'Block সেটিংস পরিবর্তন করা যায়নি।') }
    finally { setProfileActionBusy(false) }
  }

  async function reportViewedProfile() {
    if (!supabase || !session?.user?.id || !viewedProfile || viewedProfile.id === session.user.id || profileActionBusy) return
    const reasons = ['spam','harassment','hate','violence','nudity','copyright','misinformation','other'] as const
    const labels = ['Spam','Harassment or bullying','Hate speech','Violence or threats','Nudity or sexual content','Copyright violation','Misinformation','Other']
    const choice = window.prompt('প্রোফাইল রিপোর্টের কারণ লিখুন/নম্বর দিন:\\n' + labels.map((label,index)=>String(index+1)+'. '+label).join('\\n') + '\\n\\n১ থেকে ৮ এর মধ্যে একটি নম্বর দিন।')
    if (!choice) return
    const index = Number(choice.trim()) - 1
    if (!Number.isInteger(index) || index < 0 || index >= reasons.length) { setNotice('সঠিক রিপোর্ট কারণ নির্বাচন করুন।'); return }
    const details = window.prompt('অতিরিক্ত তথ্য (ঐচ্ছিক, সর্বোচ্চ ৩০০০ অক্ষর):') || ''
    setProfileActionBusy(true)
    try {
      const { error } = await supabase.from('content_reports').insert({reporter_id:session.user.id,reported_user_id:viewedProfile.id,post_id:null,reason:reasons[index],details:details.slice(0,3000)||null,status:'pending'})
      if (error) throw error
      setNotice('রিপোর্ট জমা হয়েছে। Admin review-এর জন্য পাঠানো হয়েছে।')
    } catch(error:any) { setNotice(error?.message || 'রিপোর্ট জমা দেওয়া যায়নি।') }
    finally { setProfileActionBusy(false) }
  }

  async function sendProfileFriendRequest() {
    if (!supabase || !session || !viewedProfile || viewedProfile.id === session.user.id || profileFriendBusy) return
    setProfileFriendBusy(true)
    try {
      const { data: existing, error: lookupError } = await supabase.from('friend_requests').select('id,status,sender_id,recipient_id')
        .or('and(sender_id.eq.' + session.user.id + ',recipient_id.eq.' + viewedProfile.id + '),and(sender_id.eq.' + viewedProfile.id + ',recipient_id.eq.' + session.user.id + ')')
        .order('created_at', {ascending:false}).limit(1).maybeSingle()
      if (lookupError) throw lookupError
      if (existing?.status === 'accepted') { setProfileFriendRequest({id:existing.id,status:'accepted',direction:'accepted'}); return }
      if (existing?.status === 'pending') { setProfileFriendRequest({id:existing.id,status:'pending',direction:existing.sender_id===session.user.id?'outgoing':'incoming'}); return }
      if (existing?.status === 'declined') {
        const { error: removeDeclinedError } = await supabase.from('friend_requests').delete().eq('id',existing.id)
        if (removeDeclinedError) throw removeDeclinedError
      }
      const { data, error } = await supabase.from('friend_requests').insert({sender_id:session.user.id,recipient_id:viewedProfile.id,status:'pending'}).select('id').single()
      if (error) throw error
      setProfileFriendRequest({id:data.id,status:'pending',direction:'outgoing'})
      setNotice('Friend request পাঠানো হয়েছে।')
    } catch (error:any) { setNotice(error?.message || 'Friend request পাঠানো যায়নি।') }
    finally { setProfileFriendBusy(false) }
  }

  async function respondProfileFriendRequest(action:'accepted'|'declined'|'cancel') {
    if (!supabase || !session || !profileFriendRequest || profileFriendBusy) return
    setProfileFriendBusy(true)
    try {
      if (action === 'cancel') {
        if (profileFriendRequest.direction !== 'outgoing') return
        const { error } = await supabase.from('friend_requests').delete().eq('id',profileFriendRequest.id).eq('sender_id',session.user.id)
        if (error) throw error
        setProfileFriendRequest(null)
        setNotice('Friend request বাতিল করা হয়েছে।')
      } else {
        if (profileFriendRequest.direction !== 'incoming') return
        const { data, error } = await supabase.from('friend_requests').update({status:action,updated_at:new Date().toISOString()}).eq('id',profileFriendRequest.id).eq('recipient_id',session.user.id).eq('status','pending').select('id').maybeSingle()
        if (error) throw error
        if (!data) throw new Error('Request আর pending নেই। প্রোফাইল রিফ্রেশ করুন।')
        if (action === 'accepted') {
          setProfileFriendRequest({...profileFriendRequest,status:'accepted',direction:'accepted'})
          setViewedProfileFriends(current => viewedProfile ? [...current.filter(x=>x.id!==viewedProfile.id),viewedProfile] : current)
          setNotice('Friend request গ্রহণ করা হয়েছে।')
        } else { setProfileFriendRequest(null); setNotice('Friend request প্রত্যাখ্যান করা হয়েছে।') }
      }
    } catch (error:any) { setNotice(error?.message || 'Friend request আপডেট করা যায়নি।') }
    finally { setProfileFriendBusy(false) }
  }

  async function removeProfileFriend() {
    if (!supabase || !session || !viewedProfile || !profileFriendRequest || profileFriendRequest.direction !== 'accepted' || profileFriendBusy) return
    const client = supabase
    const friendRequestId = profileFriendRequest.id
    const friendId = viewedProfile.id
    setConfirmDialog({title:'Friend list থেকে সরাবেন?',description:'এই ব্যবহারকারী আপনার Friend list থেকে সরানো হবে। পরে আবার Friend request পাঠানো যাবে।',confirmLabel:'Friend সরান',onConfirm:async()=>{
      setConfirmDialog(null)
      setProfileFriendBusy(true)
      try {
        const { error } = await client.from('friend_requests').delete().eq('id',friendRequestId)
        if (error) throw error
        setProfileFriendRequest(null)
        setViewedProfileFriends(current=>current.filter(friend=>friend.id!==friendId))
        setNotice('Friend list থেকে সরানো হয়েছে।')
      } catch(error:any) { setNotice(error?.message || 'Friend সরানো যায়নি।') }
      finally { setProfileFriendBusy(false) }
    }})
  }

  async function trashProfilePost(post: Post) {
    if (!supabase || !session || !viewedProfile || viewedProfile.id !== session.user.id || post.user_id !== session.user.id || busy) return
    const client = supabase
    const ownerId = session.user.id
    setConfirmDialog({title:'পোস্ট Trash-এ পাঠাবেন?',description:'পোস্টটি আপনার প্রোফাইল থেকে সরিয়ে Trash-এ রাখা হবে। সেখান থেকে পরে Restore করা যাবে।',confirmLabel:'Trash-এ পাঠান',onConfirm:async()=>{
      setBusy(true)
      try {
        const { data, error } = await client.from('posts').update({trashed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',post.id).eq('user_id',ownerId).select('id').maybeSingle()
        if (error) throw error
        if (!data) throw new Error('পোস্টটি সরানো যায়নি।')
        setViewedProfilePosts(current=>current.filter(item=>item.id!==post.id))
        setConfirmDialog(null)
        closePostActionMenus()
        setNotice('পোস্টটি Trash-এ পাঠানো হয়েছে।')
      } catch(error:any) { setNotice(error?.message || 'পোস্ট Trash-এ পাঠানো যায়নি।') }
      finally { setBusy(false) }
    }})
  }

  async function uploadProfileDocument(file?: File) {
    if (!supabase || !session || !viewedProfile || viewedProfile.id !== session.user.id || !file) return
    const client = supabase
    const ext = file.name.split('.').pop()?.toLowerCase() || ''
    const blocked = ['exe','dll','msi','bat','cmd','sh','ps1','js','mjs','cjs','jar','apk','dmg','iso','hta','reg','lnk','url','php','svg']
    if (blocked.includes(ext)) { setNotice('নিরাপত্তার কারণে এই ধরনের ফাইল আপলোড করা যাবে না।'); return }
    if (file.size <= 0 || file.size > 25 * 1024 * 1024) { setNotice('ডকুমেন্টের আকার সর্বোচ্চ ২৫ MB হতে পারবে।'); return }
    setProfileDocumentBusy(true)
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-120)
    const path = session.user.id + '/' + crypto.randomUUID() + '-' + safeName
    try {
      const { error: uploadError } = await client.storage.from('profile-documents').upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false })
      if (uploadError) throw uploadError
      const { error: rowError } = await client.from('profile_documents').insert({ owner_id: session.user.id, file_name: file.name, storage_path: path, mime_type: file.type || 'application/octet-stream', size_bytes: file.size, audience: profileDocumentAudience })
      if (rowError) { await client.storage.from('profile-documents').remove([path]); throw rowError }
      setNotice('ডকুমেন্ট নিরাপদে আপলোড হয়েছে।')
      await openUserProfile(session.user.id)
    } catch (error: any) { setNotice(error?.message || 'ডকুমেন্ট আপলোড করা যায়নি।') }
    finally { setProfileDocumentBusy(false) }
  }

  async function deleteProfileDocument(doc: any) {
    const client = supabase
    if (!client || !session || doc.owner_id !== session.user.id) return
    const ownerId = session.user.id
    setConfirmDialog({title:'প্রোফাইল ডকুমেন্ট মুছবেন?',description:'নির্বাচিত ব্যক্তিগত ডকুমেন্ট ও তার Storage object মুছে যাবে। এই কাজ ফিরিয়ে আনা যাবে না। নিশ্চিত করতে DELETE লিখুন।',confirmLabel:'ডকুমেন্ট মুছুন',requireText:'DELETE',onConfirm:async()=>{
      setConfirmDialog(null)
      setProfileDocumentBusy(true)
      const { error } = await client.from('profile_documents').delete().eq('id', doc.id).eq('owner_id', ownerId)
      if (!error) { await client.storage.from('profile-documents').remove([doc.storage_path]); setProfileDocuments(current => current.filter(item => item.id !== doc.id)); setNotice('ডকুমেন্ট মুছে ফেলা হয়েছে।') }
      else setNotice('ডকুমেন্ট মুছতে সমস্যা হয়েছে: ' + error.message)
      setProfileDocumentBusy(false)
    }})
  }

  async function shareViewedProfile() {
    if (!viewedProfile) return
    const profileName = viewedProfile.display_name || viewedProfile.username || 'Justice ULM member'
    const shareText = profileName + (viewedProfile.username ? ' (@' + viewedProfile.username + ')' : '') + ' on Justice ULM'
    try {
      if (navigator.share) await navigator.share({ title: profileName + ' · Justice ULM', text: shareText, url: window.location.href })
      else {
        await navigator.clipboard.writeText(shareText + '\\n' + window.location.href)
        setNotice('প্রোফাইলের তথ্য ও লিংক কপি হয়েছে।')
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
      setNotice('প্রোফাইল শেয়ার করা যায়নি। আবার চেষ্টা করুন।')
    }
  }

  async function copyViewedProfile() {
    if (!viewedProfile) return
    const profileName = viewedProfile.display_name || viewedProfile.username || 'Justice ULM member'
    const profileText = profileName + (viewedProfile.username ? ' · @' + viewedProfile.username : '') + '\\n' + window.location.href
    try {
      await navigator.clipboard.writeText(profileText)
      setNotice('প্রোফাইলের তথ্য কপি হয়েছে।')
    } catch {
      setNotice('কপি করা যায়নি। ব্রাউজারের Clipboard permission পরীক্ষা করুন।')
    }
  }

  async function toggleViewedProfileSaved() {
    if (!supabase || !session || !viewedProfile || viewedProfile.id === session.user.id) return
    if (viewedProfileSaved) {
      const { error } = await supabase.from('saved_profiles').delete().eq('user_id', session.user.id).eq('saved_profile_id', viewedProfile.id)
      if (error) setNotice('প্রোফাইল সেভ থেকে সরানো যায়নি: ' + error.message)
      else { setViewedProfileSaved(false); setNotice('প্রোফাইল Saved Profiles থেকে সরানো হয়েছে।') }
    } else {
      const { error } = await supabase.from('saved_profiles').insert({ user_id: session.user.id, saved_profile_id: viewedProfile.id })
      if (error) setNotice('প্রোফাইল সেভ করা যায়নি: ' + error.message)
      else { setViewedProfileSaved(true); setNotice('প্রোফাইল Saved Profiles-এ সেভ হয়েছে।') }
    }
  }
  const searchableSettings = [...MENU_ITEMS.filter(label => label !== 'Admin Control').map(label => ({ label, detail: 'অ্যাপ বিভাগ' })), { label: 'প্রোফাইল সেটিংস', detail: 'নাম, ইউজারনেম, বায়ো ও ছবি' }, { label: 'নিরাপত্তা সেটিংস', detail: 'পাসওয়ার্ড ও অ্যাকাউন্ট নিরাপত্তা' }, { label: 'প্রাইভেসি সেটিংস', detail: 'পোস্টের গোপনীয়তা' }, { label: 'অঞ্চল', detail: 'দেশ ও অঞ্চল' }, { label: 'KYC যাচাই', detail: 'পরিচয় যাচাই' }, { label: 'নোটিফিকেশন সেটিংস', detail: 'অ্যাপ ও ইমেইল নোটিফিকেশন' }, { label: 'আইন ও ধারা', detail: 'বাংলাদেশের আইন' }]
  async function runGlobalSearch(value = globalSearchQuery) {
    const tokens = [...new Set(value.toLocaleLowerCase().trim().split(/\s+/).map(x=>x.replace(/[^\p{L}\p{N}_-]/gu,'')).filter(x=>x.length>=2))].slice(0,8)
    if (!tokens.length) { setGlobalSearchResults([]); setGlobalSearchError('কমপক্ষে ২টি অক্ষর লিখুন।'); return }
    if (!supabase || !session) { setGlobalSearchError('সার্চ করতে লগইন করুন।'); return }
    setGlobalSearchLoading(true); setGlobalSearchError('')
    const filter = (fields:string[]) => tokens.flatMap(token=>fields.map(field=>field+'.ilike.%'+token+'%')).join(',')
    const matches = (value:string) => tokens.filter(token=>value.toLocaleLowerCase().includes(token)).length
    try {
      const [postRes, profileRes, productRes, groupRes, commentRes] = await Promise.all([
        supabase.from('posts').select('id,user_id,content,media_url,visibility,media_type,created_at,profiles!posts_user_id_fkey(id,display_name,username,avatar_url)').or(filter(['content'])).order('created_at', { ascending: false }).limit(100),
        supabase.from('profiles').select('id,display_name,username,avatar_url,bio').or(filter(['display_name','username','bio'])).limit(100),
        supabase.from('marketplace_products').select('id,title,description,category,location,price,status').or(filter(['title','description','category','location'])).eq('status', 'active').limit(100),
        supabase.from('community_groups').select('id,title,description,privacy').or(filter(['title','description'])).limit(100),
        supabase.from('comments').select('id,post_id,body,created_at').or(filter(['body'])).order('created_at', { ascending: false }).limit(100)
      ])
      const results:any[] = []
      for (const p of postRes.data || []) results.push({ kind:'post', id:p.id, title:(p.content || 'মিডিয়া পোস্ট').slice(0,110), detail:'পোস্ট · '+new Date(p.created_at).toLocaleDateString('en-US'), post:p, score:matches(p.content || '') })
      for (const p of profileRes.data || []) results.push({ kind:'profile', id:p.id, title:p.display_name || p.username || 'ব্যবহারকারী', detail:'@'+(p.username || 'user')+' · ব্যবহারকারী', profile:p, score:matches([p.display_name,p.username,p.bio].filter(Boolean).join(' ')) })
      for (const p of productRes.data || []) results.push({ kind:'product', id:p.id, title:p.title, detail:'Marketplace · '+p.category+' · ৳'+Number(p.price || 0).toLocaleString('en-BD'), product:p, score:matches([p.title,p.description,p.category,p.location].filter(Boolean).join(' ')) })
      for (const g of groupRes.data || []) results.push({ kind:'group', id:g.id, title:g.title, detail:'গ্রুপ · '+(g.description || 'কমিউনিটি'), group:g, score:matches([g.title,g.description].filter(Boolean).join(' ')) })
      for (const c of commentRes.data || []) results.push({ kind:'comment', id:c.id, title:(c.body || '').slice(0,100), detail:'মন্তব্য · পোস্টে যেতে চাপ দিন', postId:c.post_id, score:matches(c.body || '') })
      for (const x of searchableSettings) {
        const score=matches(x.label+' '+x.detail)
        if(score) results.push({ kind:'setting', id:x.label, title:x.label, detail:x.detail, score })
      }
      results.sort((a,b)=>b.score-a.score)
      setGlobalSearchResults(results)
      if (!results.length) setGlobalSearchError('কোনো মিল পাওয়া যায়নি। অন্য বানান বা শব্দ দিয়ে চেষ্টা করুন।')
      const firstError = [postRes.error, profileRes.error, productRes.error, groupRes.error, commentRes.error].find(Boolean)
      if (firstError && !results.length) setGlobalSearchError('কিছু তথ্য সার্চ করা যায়নি: '+firstError.message)
    } catch (error:any) { setGlobalSearchError(error?.message || 'সার্চ সম্পন্ন করা যায়নি।') }
    finally { setGlobalSearchLoading(false) }
  }

  // Android/browser Back: always retain an in-app history buffer and close one UI layer at a time.
  useEffect(() => {
    const pushBackGuards = () => {
      // Two entries ensure a second rapid Back press cannot fall through to the previous website.
      window.history.pushState({ justiceUlmBackGuard: true, level: 1 }, '', window.location.href)
      window.history.pushState({ justiceUlmBackGuard: true, level: 2 }, '', window.location.href)
    }
    pushBackGuards()
    const handleAppBack = () => {
      if (needsTermsAcceptance) return
      if (showNotificationsPage) setShowNotificationsPage(false)
      else if (showGlobalSearch) setShowGlobalSearch(false)
      else if (confirmDialog) setConfirmDialog(null)
      else if (editDialog) setEditDialog(null)
      else if (reportUserTarget) setReportUserTarget(null)
      else if (reportPostTarget) setReportPostTarget(null)
      else if (lawLibraryOpen) setLawLibraryOpen(false)
      else if (showSocialNotifications) setShowSocialNotifications(false)
      else if (showKycPanel) setShowKycPanel(false)
      else if (showAddAccount) setShowAddAccount(false)
      else if (showHelpSupport) setShowHelpSupport(false)
      else if (showSecuritySettings) { setShowSecuritySettings(false); setShowProfileSettings(false) }
      else if (showBlockedUsersCenter) setShowBlockedUsersCenter(false)
      else if (showProfileMoreTools) setShowProfileMoreTools(false)
      else if (showProfileManagementCenter) setShowProfileManagementCenter(false)
      else if (showProfileSettings) setShowProfileSettings(false)
      else if (showSettings) setShowSettings(false)
      else if (showMainMenu) setShowMainMenu(false)
      else if (privacyEditorPostId) setPrivacyEditorPostId(null)
      else if (commentPanelPostId) setCommentPanelPostId(null)
      else if (shareMenuPostId) setShareMenuPostId(null)
      else if (reactionDetailsPostId) setReactionDetailsPostId(null)
      else if (protestPanelPostId) setProtestPanelPostId(null)
      else if (viewedProfile) { setViewedProfile(null); setActivePrimaryNav('News Feed') }
      else if (activeSocialSection) closeSocialSection()
      else goHome()
      // Refill the history buffer after every Back event, including at the home page.
      pushBackGuards()
    }
    window.addEventListener('popstate', handleAppBack)
    // Capacitor's native Android Back button does not consistently emit browser popstate.
    // Register the native event so Back closes one in-app layer instead of exiting the WebView.
    let disposed = false
    let nativeBackListener: { remove: () => Promise<void> } | undefined
    void CapacitorApp.addListener('backButton', () => {
      handleAppBack()
    }).then(listener => {
      if (disposed) void listener.remove()
      else nativeBackListener = listener
    }).catch(error => {
      console.warn('Native Android Back listener could not be registered:', error)
    })
    return () => {
      disposed = true
      window.removeEventListener('popstate', handleAppBack)
      if (nativeBackListener) void nativeBackListener.remove()
    }
  }, [needsTermsAcceptance, showNotificationsPage, showGlobalSearch, confirmDialog, editDialog, reportUserTarget, reportPostTarget, lawLibraryOpen, showSocialNotifications, showKycPanel, showAddAccount, showHelpSupport, showSecuritySettings, showBlockedUsersCenter, showProfileMoreTools, showProfileManagementCenter, showProfileSettings, showSettings, showMainMenu, privacyEditorPostId, commentPanelPostId, shareMenuPostId, reactionDetailsPostId, protestPanelPostId, viewedProfile, activeSocialSection])

  // A full-screen page owns the scroll gesture; freeze the document behind it.
  useEffect(() => {
    if (!showNotificationsPage) return
    const html = document.documentElement
    const body = document.body
    const previousHtmlOverflow = html.style.overflow
    const previousBodyOverflow = body.style.overflow
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    return () => {
      html.style.overflow = previousHtmlOverflow
      body.style.overflow = previousBodyOverflow
    }
  }, [showNotificationsPage])

  useEffect(() => {
    if (!showGlobalSearch) return
    const query=globalSearchQuery.trim()
    if(Array.from(query.replace(/\s/g,'')).length<2) { setGlobalSearchResults([]); setGlobalSearchError('২টি অক্ষর লিখলেই সাজেশন আসবে।'); return }
    const timer=window.setTimeout(()=>{ runGlobalSearch(query) },350)
    return ()=>window.clearTimeout(timer)
  }, [globalSearchQuery,showGlobalSearch,session])
  function openGlobalSearchResult(item:any) {
    setShowGlobalSearch(false)
    if (item.kind === 'profile') { openUserProfile(item.id); return }
    if (item.kind === 'product') { handleSettingsMenuItem('Marketplace'); return }
    if (item.kind === 'group') { handleSettingsMenuItem('Groups'); return }
    if (item.kind === 'setting') {
      if (item.id === 'আইন ও ধারা') { setLawLibraryOpen(true); window.setTimeout(()=>document.getElementById('law-library')?.scrollIntoView({behavior:'smooth'}),100); return }
      if (item.id === 'KYC যাচাই') { setShowKycPanel(true); return }
      if (['প্রোফাইল সেটিংস','নিরাপত্তা সেটিংস','প্রাইভেসি সেটিংস','ভাষা','অঞ্চল','নোটিফিকেশন সেটিংস'].includes(item.id)) { setShowProfileSettings(true); setShowSecuritySettings(true); return }
      handleSettingsMenuItem(item.id); return
    }
    const postId = item.kind === 'comment' ? item.postId : item.id
    if (item.post) setPosts(old => [item.post as Post, ...old.filter(p=>p.id!==item.post.id)])
    setPostCollection('feed'); clearActiveRoute()
    window.setTimeout(()=>{ const el=document.getElementById('post-'+postId); if(el) el.scrollIntoView({behavior:'smooth',block:'center'}); else document.getElementById('feed')?.scrollIntoView({behavior:'smooth',block:'start'}) },180)
  }

  function goHome() {
    setHomeNavigating(true)
    setActiveSocialSection(null)
    setActivePrimaryNav('News Feed')
    setPostCollection('feed')
    setViewedProfile(null)
    setShowMainMenu(false)
    setShowSettings(false)
    setShowProfileSettings(false)
    setShowProfileManagementCenter(false)
    setShowProfileMoreTools(false)
    setShowSecuritySettings(false)
    setShowHelpSupport(false)
    setShowAddAccount(false)
    setShowKycPanel(false)
    setShowGlobalSearch(false)
    setShowSocialNotifications(false)
    setLawLibraryOpen(false)
    setConfirmDialog(null)
    setEditDialog(null)
    setReportPostTarget(null)
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function closePostActionMenus() {
    document.querySelectorAll<HTMLDetailsElement>('.post-options[open]').forEach(menu => menu.removeAttribute('open'))
  }

  function closeSocialSection() {
    window.history.pushState(null, '', window.location.pathname + window.location.search)
    setActiveSocialSection(null)
    setActivePrimaryNav('News Feed')
  }

  function clearActiveRoute() {
    window.history.pushState(null, '', window.location.pathname + window.location.search)
    setActiveSocialSection(null)
    setActivePrimaryNav('News Feed')
  }

  function handleSettingsMenuItem(label: string) {
    if (label === 'Admin Control') {
      if (!isPlatformAdmin) { setNotice('এই প্যানেল ব্যবহারের অনুমতি নেই।'); return }
      setActivePrimaryNav(label); setShowSettings(false); setShowProfileSettings(false); setShowHelpSupport(false); setShowAddAccount(false); setShowKycPanel(false); setShowGlobalSearch(false); setViewedProfile(null);
      window.history.pushState(null, '', window.location.pathname + window.location.search + '#/admin-control'); setActiveSocialSection(label); return
    }
    setActivePrimaryNav(label)
    setShowSettings(false)
    setShowProfileSettings(false)
    setShowHelpSupport(false)
    setShowAddAccount(false)
    setShowKycPanel(false)
    setShowGlobalSearch(false)
    setViewedProfile(null)
    if (label === 'Help & support') { clearActiveRoute(); setShowHelpSupport(true); return }
    if (label === 'Add account') { clearActiveRoute(); setAuthMode('login'); setEmail(''); setPassword(''); setNotice(''); setShowAddAccount(true); return }
    if (label === 'Settings & privacy') {
      clearActiveRoute()
      setActiveProfileSettingsTab('Security')
      setShowSecuritySettings(true)
      setShowProfileSettings(true)
      window.setTimeout(() => document.querySelector('.settings-security-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 180)
      return
    }
    if (label === 'Feeds') {
      clearActiveRoute()
      setPostCollection('feed')
      window.setTimeout(() => document.getElementById('feed')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0)
      return
    }
    if (!MENU_ITEMS.includes(label)) return
    window.history.pushState(null, '', window.location.pathname + window.location.search + '#/' + routeSlug(label))
    setActiveSocialSection(label)
  }

  useEffect(() => {
    document.documentElement.lang = preferredLanguage
    document.documentElement.dir = 'ltr'
  }, [preferredLanguage])

  useEffect(() => {
    if (!supabase) { setAuthInitialized(true); setInitialLoading(false); return }
    let mounted = true
    supabase.auth.getSession().then(({ data }) => { if (mounted) setSession(data.session) }).catch((error) => { if (mounted) setNotice(error?.message || 'সেশন যাচাই করা যায়নি।') }).finally(() => { if (mounted) setAuthInitialized(true) })
    const { data: listener } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'PASSWORD_RECOVERY' && s) {
        setShowSettings(false)
        setShowProfileSettings(true)
        setShowSecuritySettings(true)
        setNotice('ইমেইল যাচাই হয়েছে। নতুন পাসওয়ার্ড দিন।')
      } else if (event === 'SIGNED_IN' && s) {
        setShowSettings(false)
        setShowProfileSettings(false)
        setShowAddAccount(false)
        setNotice('লগইন সফল হয়েছে। স্বাগতম!')
      }
    })
  return () => { mounted = false; listener.subscription.unsubscribe() }
  }, [])

  async function acceptCurrentTerms() {
    if (!supabase || !session?.user?.id || !termsConsentChecked || termsAcceptBusy) return
    setTermsAcceptBusy(true)
    const { data, error } = await supabase.auth.updateUser({ data: { terms_accepted_at: new Date().toISOString(), terms_version: CURRENT_TERMS_VERSION } })
    setTermsAcceptBusy(false)
    if (error || !data.user) {
      setNotice(error?.message || 'Terms acceptance could not be saved. Please try again.')
      return
    }
    setSession({ ...session, user: data.user })
    setTermsConsentChecked(false)
    setNotice('Terms of Service and Community Guidelines accepted.')
  }

  useEffect(() => {
    const authClient = supabase
    if (!Capacitor.isNativePlatform() || !authClient) return
    let active = true
    let lastHandledUrl = ''
    let removeListener: (() => void) | undefined
    const handleOAuthUrl = async (url: string) => {
      if (!active || !url.startsWith('com.justiceulm.social://auth/callback') || lastHandledUrl === url) return
      lastHandledUrl = url
      const callbackUrl = new URL(url)
      const hashParams = new URLSearchParams(callbackUrl.hash.replace(/^#/, ''))
      const callbackError = callbackUrl.searchParams.get('error_description') || callbackUrl.searchParams.get('error') || hashParams.get('error_description') || hashParams.get('error')
      const code = callbackUrl.searchParams.get('code') || hashParams.get('code')
      if (callbackError) {
        setNotice(callbackError)
        try { await Browser.close() } catch {}
        setBusy(false)
        return
      }
      if (!code) {
        setNotice('Google sign-in did not return an authorization code. Please try again.')
        try { await Browser.close() } catch {}
        setBusy(false)
        return
      }
      setBusy(true)
      try {
        const { error } = await authClient.auth.exchangeCodeForSession(code)
        if (error) setNotice(error.message)
      } catch (error) {
        setNotice(error instanceof Error ? error.message : 'Could not complete Google sign-in.')
      } finally {
        setBusy(false)
        try { await Browser.close() } catch {}
      }
    }
    void CapacitorApp.addListener('appUrlOpen', ({ url }) => { void handleOAuthUrl(url) }).then(listener => {
      if (!active) void listener.remove()
      else removeListener = () => { void listener.remove() }
    })
    void CapacitorApp.getLaunchUrl().then(launch => {
      if (launch?.url) void handleOAuthUrl(launch.url)
    })
    return () => { active = false; removeListener?.() }
  }, [])

  // Share authenticated online presence across the app, not only while the home feed is visible.
  useEffect(() => {
    const userId = session?.user?.id
    if (!userId || !supabase) { setOnlineUserIds([]); return }
    let active = true
    const channel = supabase.channel('justice-ulm-online-users', { config: { presence: { key: userId } } })
      .on('presence', { event: 'sync' }, () => {
        if (!active) return
        const state = channel.presenceState() as Record<string, Array<{ user_id?: string }>>
        const ids = [...new Set(Object.values(state).flat().map(meta => meta.user_id).filter((id): id is string => !!id))]
        setOnlineUserIds(ids)
      })
      .subscribe(async status => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ user_id: userId, active: true, online_at: new Date().toISOString() })
        }
      })
    return () => { active = false; setOnlineUserIds([]); void supabase?.removeChannel(channel) }
  }, [session?.user?.id])

  useEffect(() => {
    if (!session || !supabase) { setIsPlatformAdmin(false); return }
    let active = true
    getCachedAdminStatus(supabase, session.user.id).then(isAdmin => {
      if (active) setIsPlatformAdmin(isAdmin)
    })
    return () => { active = false }
  }, [session?.user?.id])

  useEffect(() => {
    if (!session || !supabase) { setKycStatus(null); return }
    setKycStatus('loading')
    supabase.from('kyc_submissions').select('status').eq('user_id', session.user.id).maybeSingle().then(({ data, error }) => {
      setKycStatus(error ? 'unverified' : (data?.status || 'unverified'))
    })
  }, [session?.user?.id, postCollection])

  useEffect(() => {
    const userId = session?.user?.id
    if (!userId || !supabase) { setUnreadMessageCount(0); return }
    let active = true
    const refreshUnreadMessages = async () => {
      const { data: memberships, error: membershipError } = await supabase!
        .from('conversations')
        .select('id,conversation_members!inner(user_id)')
        .eq('conversation_members.user_id', userId)
      if (membershipError || !active) return
      const conversationIds = (memberships || []).map((row: any) => row.id)
      if (!conversationIds.length) { setUnreadMessageCount(0); return }
      const { data: incoming, error: messageError } = await supabase!
        .from('messages')
        .select('id')
        .in('conversation_id', conversationIds)
        .neq('sender_id', userId)
        .order('created_at', { ascending: false })
        .limit(2000)
      if (messageError || !active) return
      const messageIds = (incoming || []).map((row: any) => row.id)
      if (!messageIds.length) { setUnreadMessageCount(0); return }
      const { data: seenRows, error: receiptError } = await supabase!
        .from('message_receipts')
        .select('message_id,read_at')
        .eq('user_id', userId)
        .in('message_id', messageIds)
      if (receiptError || !active) return
      const receiptByMessage = new Map((seenRows || []).map((row: any) => [row.message_id, row.read_at]))
      const unread = messageIds.filter((id: string) => !receiptByMessage.has(id) || !receiptByMessage.get(id))
      setUnreadMessageCount(unread.length)
    }
    void refreshUnreadMessages()
    const channel = supabase.channel('justice-unread-' + userId)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => { void refreshUnreadMessages() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_receipts', filter: 'user_id=eq.' + userId }, () => { void refreshUnreadMessages() })
      .subscribe()
    return () => { active = false; void supabase?.removeChannel(channel) }
  }, [session?.user?.id])

  useEffect(() => {
    const userId = session?.user?.id
    if (!userId || !supabase) { setSocialNotifications([]); setUnreadSocialNotificationCount(0); return }
    let active = true
    const refreshSocialNotifications = async () => {
      const { data, error } = await supabase!.from('social_notifications').select('id,actor_id,notification_type,entity_id,message,is_read,created_at').eq('user_id',userId).order('created_at',{ascending:false}).limit(200)
      if (error || !active) return
      setSocialNotifications(data || [])
      setUnreadSocialNotificationCount((data || []).filter((item:any)=>!item.is_read).length)
      const actorIds = [...new Set((data || []).map((item:any)=>item.actor_id).filter(Boolean))]
      if (actorIds.length) {
        const { data: actors } = await supabase!.from('profiles').select('id,display_name,username,avatar_url').in('id', actorIds)
        if (active) setSocialNotificationActors(Object.fromEntries((actors || []).map((actor:any)=>[actor.id,actor])))
      } else if (active) setSocialNotificationActors({})
    }
    void refreshSocialNotifications()
    const channel = supabase.channel('justice-social-notifications-'+userId).on('postgres_changes',{event:'INSERT',schema:'public',table:'social_notifications',filter:'user_id=eq.'+userId},()=>{void refreshSocialNotifications()}).subscribe()
    // Keep the in-app notification list fresh if a Realtime connection is interrupted.
    const refreshTimer = window.setInterval(() => { void refreshSocialNotifications() }, 30000)
    return ()=>{active=false;window.clearInterval(refreshTimer);void supabase?.removeChannel(channel)}
  },[session?.user?.id])

  async function markSocialNotificationRead(id:string) {
    if (!supabase || !session?.user?.id) return
    const {error}=await supabase.from('social_notifications').update({is_read:true}).eq('id',id).eq('user_id',session.user.id)
    if(error){setNotice(error.message);return}
    const wasUnread = socialNotifications.some(item => item.id === id && !item.is_read)
    setSocialNotifications(current=>current.map(item=>item.id===id?{...item,is_read:true}:item))
    if (wasUnread) setUnreadSocialNotificationCount(current=>Math.max(0,current-1))
  }

  async function markAllSocialNotificationsRead() {
    if (!supabase || !session?.user?.id || unreadSocialNotificationCount === 0) return
    const { error } = await supabase.from('social_notifications').update({ is_read: true }).eq('user_id', session.user.id).eq('is_read', false)
    if (error) { setNotice(error.message); return }
    setSocialNotifications(current => current.map(item => ({ ...item, is_read: true })))
    setUnreadSocialNotificationCount(0)
  }

  async function deleteSocialNotification(id:string) {
    if (!supabase || !session?.user?.id) return
    const { error } = await supabase.from('social_notifications').delete().eq('id',id).eq('user_id',session.user.id)
    if (error) { setNotice(error.message); return }
    const wasUnread = socialNotifications.some(item => item.id === id && !item.is_read)
    setSocialNotifications(current => current.filter(item => item.id !== id))
    if (wasUnread) setUnreadSocialNotificationCount(current => Math.max(0,current-1))
  }
  async function clearAllSocialNotifications() {
    if (!supabase || !session?.user?.id || !socialNotifications.length) return
    const { error } = await supabase.from('social_notifications').delete().eq('user_id',session.user.id)
    if (error) { setNotice(error.message); return }
    setSocialNotifications([]); setUnreadSocialNotificationCount(0)
  }
  async function openSocialNotification(item:any) {
    await markSocialNotificationRead(item.id)
    setShowSocialNotifications(false)
    setShowNotificationsPage(false)
    const type = String(item.notification_type || '')
    if (['follow','friend_request','friend_request_accepted'].includes(type) && item.actor_id) {
      await openUserProfile(item.actor_id)
      return
    }
    let postId = item.entity_id as string | null
    if (type === 'comment' || type === 'comment_reply') {
      if (!supabase || !postId) return
      const { data, error } = await supabase.from('comments').select('post_id').eq('id', postId).maybeSingle()
      if (error) { setNotice(error.message); return }
      postId = data?.post_id || null
    }
    if (!postId) {
      if (item.actor_id) await openUserProfile(item.actor_id)
      return
    }
    setPostCollection('feed')
    clearActiveRoute()
    setActiveSocialSection(null)
    setActivePrimaryNav('News Feed')
    window.history.replaceState(null, '', window.location.pathname + window.location.search + '#feed')
    window.setTimeout(() => {
      const target = document.getElementById('post-' + postId)
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      else setNotice('This post is not available in your current feed. It may have been deleted or its audience is restricted.')
    }, 450)
  }

  async function ensureActiveAccountForPosting(): Promise<boolean> {
    if (!supabase || !session) return false
    const { data, error } = await supabase
      .from('profiles')
      .select('is_active,admin_deleted_at,admin_banned_until')
      .eq('id', session.user.id)
      .maybeSingle()
    if (error) {
      setNotice('অ্যাকাউন্টের অবস্থা যাচাই করা যায়নি। আবার চেষ্টা করুন: ' + error.message)
      return false
    }
    const banned = data?.admin_banned_until && new Date(data.admin_banned_until).getTime() > Date.now()
    if (!data || data.is_active !== true || data.admin_deleted_at || banned) {
      setNotice('আপনার অ্যাকাউন্ট বর্তমানে পোস্ট প্রকাশের জন্য সক্রিয় নয়।')
      return false
    }
    return true
  }

  async function ensureProfileLocationForPosting(): Promise<boolean> {
    if (!supabase || !session) return false
    const { data, error } = await supabase.from('profiles').select('country,division,district').eq('id', session.user.id).maybeSingle()
    if (error) { setNotice('আপনার লোকেশন যাচাই করা যায়নি: ' + error.message); return false }
    if (!data?.country?.trim() || !data?.division?.trim() || !data?.district?.trim()) {
      setNotice('পোস্ট করার আগে Account settings → Profile থেকে Country, Division/State এবং District/City সেট করে Save changes করুন।')
      setShowProfileSettings(true)
      setActiveProfileSettingsTab('Profile')
      return false
    }
    return true
  }

  async function ensureKycForPublishing(): Promise<boolean> {
    if (!supabase || !session) return false
    const { data, error } = await supabase
      .from('kyc_submissions')
      .select('status')
      .eq('user_id', session.user.id)
      .maybeSingle()
    if (error) {
      setNotice('KYC অবস্থা যাচাই করা যায়নি। আবার চেষ্টা করুন: ' + error.message)
      return false
    }
    const status = data?.status || 'unverified'
    setKycStatus(status)
    if (status === 'approved') return true
    setShowKycPanel(true)
    setNotice(status === 'pending_review'
      ? 'আপনার KYC আবেদন পর্যালোচনাধীন। অনুমোদন না হওয়া পর্যন্ত পোস্ট ও ফাইল আপলোড করা যাবে না।'
      : 'পোস্ট প্রকাশ বা ফাইল আপলোড করার আগে পরিচয় যাচাই (KYC) সম্পন্ন করুন।')
    return false
  }

  async function resolveDrivePostMedia<T extends { id: string; media_url?: string | null }>(items: T[]): Promise<T[]> {
    if (!supabase || !items.length) return items;
    const client = supabase;
    return Promise.all(items.map(async item => {
      const source = item.media_url || "";
      if (!source) return item;
      let fileObjectId = "";
      let driveFileId = "";
      if (source.startsWith("drive-file:")) fileObjectId = source.slice("drive-file:".length);
      else if (source.toLowerCase().includes("drive.google.com/")) {
        try {
          const parsed = new URL(source);
          const pathParts = parsed.pathname.split("/").filter(Boolean);
          const fileIndex = pathParts.indexOf("d");
          driveFileId = parsed.searchParams.get("id") || (fileIndex >= 0 ? pathParts[fileIndex + 1] || "" : "");
        } catch { /* Keep malformed URLs unresolved. */ }
      } else if (source.includes("/storage/v1/object/public/post-media/")) {
        // Legacy Supabase media is resolved server-side by drive-storage.
        // Keep storage_file_objects private; the Edge Function checks the viewer's access.
      } else return item;
      const body: Record<string, string> = { action: "media_ticket", post_id: item.id };
      if (fileObjectId) body.file_object_id = fileObjectId;
      if (driveFileId) body.drive_file_id = driveFileId;
      const { data, error } = await client.functions.invoke("drive-storage", { body });
      return { ...item, media_url: !error && data?.success && data?.mediaUrl ? data.mediaUrl : null };
    }));
  }

  async function loadPosts() {
    if (!supabase) return
    const client = supabase
    let query = client.from('posts')
      .select('id,user_id,content,media_url,visibility,media_type,content_hash,declared_source,detection_status,file_scan,is_ai_content,tagged_user_ids,archived_at,trashed_at,created_at,shared_post_id,profiles!posts_user_id_fkey(id,display_name,username,avatar_url,profile_locked,is_active,admin_deleted_at,admin_banned_until),likes(user_id,reaction_type,profiles!likes_user_id_fkey(display_name,username,avatar_url)),comments(id,body,user_id,created_at,parent_comment_id,profiles!comments_user_id_fkey(id,display_name,username,avatar_url))')
    if (postCollection === 'archive') query = query.eq('user_id', session?.user?.id || '').not('archived_at', 'is', null).is('trashed_at', null)
    else if (postCollection === 'trash') query = query.eq('user_id', session?.user?.id || '').not('trashed_at', 'is', null)
    else query = query.is('archived_at', null).is('trashed_at', null)
    const { data, error } = await query.order('created_at', { ascending: false }).limit(100)
    if (error) setNotice(error.message)
    else {
      let rows = (data || []) as unknown as Post[]
      // Resolve short-lived, authorization-checked Google Drive URLs for restricted media.
      rows = await resolveDrivePostMedia(rows)
      // Fetch shared originals separately to avoid PostgREST self-join schema-cache failures.
      const sharedOriginalIds = [...new Set(rows.map(post => post.shared_post_id).filter((id): id is string => !!id))]
      if (sharedOriginalIds.length) {
        const { data: originals, error: originalsError } = await supabase.from('posts')
          .select('id,user_id,content,media_url,media_type,created_at,profiles!posts_user_id_fkey(id,display_name,username,avatar_url)')
          .in('id', sharedOriginalIds)
        if (originalsError) setNotice('শেয়ার করা মূল পোস্ট লোড করা যায়নি: ' + originalsError.message)
        const resolvedOriginals = await resolveDrivePostMedia((originals || []) as { id: string; media_url?: string | null }[])
        const originalMap = new Map<string, any>(resolvedOriginals.map((original: any) => [original.id, original]))
        rows = rows.map(post => ({ ...post, shared_post: post.shared_post_id ? originalMap.get(post.shared_post_id) || null : null }))
      }
      if (postCollection === 'feed') {
        const { data: friendRows, error: friendError } = session?.user?.id
          ? await supabase.from('friend_requests').select('sender_id,recipient_id').eq('status', 'accepted').or('sender_id.eq.' + session.user.id + ',recipient_id.eq.' + session.user.id)
          : { data: [], error: null }
        if (friendError) setNotice('Friend privacy could not be verified: ' + friendError.message)
        const acceptedFriendIds = new Set((friendRows || []).map((row: any) => row.sender_id === session?.user?.id ? row.recipient_id : row.sender_id))
        rows = rows.filter(post => {
          const profile = post.profiles as (Profile & { is_active?: boolean; admin_deleted_at?: string | null; admin_banned_until?: string | null }) | undefined
          if (profile?.is_active === false || profile?.admin_deleted_at || (profile?.admin_banned_until && new Date(profile.admin_banned_until).getTime() > Date.now())) return post.user_id === session?.user?.id
          if (profile?.profile_locked && post.user_id !== session?.user?.id && !acceptedFriendIds.has(post.user_id)) return false
          return true
        })
      }
      const voteSummaryResult = rows.length ? await supabase.rpc('get_post_protest_vote_summary', { post_ids: rows.map(post => post.id) }) : { data: [], error: null }
      if (voteSummaryResult.error) setNotice('প্রতিবাদ ভোট লোড করা যায়নি: ' + voteSummaryResult.error.message)
      const voteSummaryMap = new Map<string, NonNullable<Post['protest_votes']>>((voteSummaryResult.data || []).map((vote: any) => [vote.post_id, { yes_count: Number(vote.yes_count || 0), no_count: Number(vote.no_count || 0), my_vote: (vote.my_vote === 'yes' || vote.my_vote === 'no' ? vote.my_vote : null) }] as [string, NonNullable<Post['protest_votes']>]))
      rows = rows.map(post => ({ ...post, protest_votes: voteSummaryMap.get(post.id) || { yes_count: 0, no_count: 0, my_vote: null } }))
      const viewCountResult = rows.length ? await supabase.rpc('get_post_view_counts', { p_post_ids: rows.map(post => post.id) }) : { data: [], error: null }
      if (viewCountResult.error) setNotice('পোস্ট ভিউ সংখ্যা লোড করা যায়নি: ' + viewCountResult.error.message)
      const viewCountMap = new Map<string, number>((viewCountResult.data || []).map((item: any) => [item.post_id, Number(item.view_count || 0)] as [string, number]))
      rows = rows.map(post => ({ ...post, view_count: viewCountMap.get(post.id) || 0 }))
      let followedCreatorIds = new Set<string>()
      if (session?.user?.id) {
        const authorIds = [...new Set(rows.map(post => post.user_id).filter(id => id !== session.user.id))]
        if (authorIds.length) {
          const { data: followRows, error: followError } = await supabase.from('follows').select('following_id').eq('follower_id', session.user.id).in('following_id', authorIds)
          if (followError) { setNotice('ফলো অবস্থা লোড করা যায়নি: ' + followError.message); setFollowedUserIds([]) }
          else {
            followedCreatorIds = new Set((followRows || []).map((item: any) => String(item.following_id)))
            setFollowedUserIds([...followedCreatorIds])
          }
        } else setFollowedUserIds([])
      }
      if (postCollection === 'feed') {
        const shareCounts = new Map<string, number>()
        rows.forEach(post => { if (post.shared_post_id) shareCounts.set(post.shared_post_id, (shareCounts.get(post.shared_post_id) || 0) + 1) })
        const ranked = [...rows].map(post => {
          const viewCount = Math.max(0, Number(post.view_count || 0))
          const reactionCount = post.likes?.length || 0
          const commentCount = post.comments?.length || 0
          const shareCount = shareCounts.get(post.id) || 0
          const ageHours = Math.max(0, (Date.now() - new Date(post.created_at).getTime()) / 3600000)
          const freshness = 16 * Math.exp(-ageHours / 48)
          const engagementRate = (reactionCount * 2 + commentCount * 3 + shareCount * 4) / (viewCount + 5)
          const followBoost = followedCreatorIds.has(post.user_id) ? 10 : 0
          const ownPostBoost = post.user_id === session?.user?.id ? 2 : 0
          const score = freshness + Math.log1p(viewCount) * 1.2 + Math.min(22, engagementRate * 10) + followBoost + ownPostBoost
          return { post, score }
        }).sort((a, b) => b.score - a.score)
        const diversified: Post[] = []
        const remaining = [...ranked]
        while (remaining.length) {
          const lastAuthor = diversified.length ? diversified[diversified.length - 1].user_id : null
          let nextIndex = remaining.findIndex(item => item.post.user_id !== lastAuthor)
          if (nextIndex < 0) nextIndex = 0
          diversified.push(remaining.splice(nextIndex, 1)[0].post)
        }
        rows = diversified
      }
      const taggedIds = [...new Set(rows.flatMap(post => post.tagged_user_ids || []))]
      if (taggedIds.length) {
        const { data: taggedProfiles } = await supabase.from('profiles').select('id,display_name,username,avatar_url').in('id', taggedIds)
        const profileMap = new Map<string, Profile>((taggedProfiles || []).map((profile: Profile) => [profile.id, profile] as [string, Profile]))
        setPosts(rows.map(post => ({ ...post, tagged_profiles: (post.tagged_user_ids || []).map(id => profileMap.get(id)).filter(Boolean) as Profile[] })))
      } else setPosts(rows)
    }
  }
  useEffect(() => {
    if (!authInitialized) return
    if (!session || !supabase) { setInitialLoading(false); return }
    let mounted = true
    const client = supabase
    setInitialLoading(true)
    Promise.all([
      loadPosts(),
      (async () => {
        const { data, error } = await client.from('profiles').select('display_name,username,bio,avatar_url,is_active,country,division,district,upazila,union_name,village,profile_locked').eq('id', session.user.id).maybeSingle()
        if (!mounted) return
        if (error) setNotice(error.message)
        if (data) { setDisplayName(data.display_name || ''); setUsername(data.username || ''); setBio(data.bio || ''); setAvatarUrl(data.avatar_url || ''); setIsDeactivated(data.is_active === false); setProfileCountry(data.country || 'Bangladesh'); setProfileDivision(data.division || ''); setProfileDistrict(data.district || ''); setProfileUpazila(data.upazila || ''); setProfileUnion(data.union_name || ''); setProfileVillage(data.village || ''); setProfileLocked(data.profile_locked === true) }
        const { data: prefs } = await client.from('user_notification_settings').select('in_app_enabled,email_enabled').eq('user_id', session.user.id).maybeSingle()
        if (mounted && prefs) { setInAppNotifications(prefs.in_app_enabled); setEmailNotifications(prefs.email_enabled) }
      })()
    ]).catch((error) => { if (mounted) setNotice(error?.message || 'প্রাথমিক তথ্য লোড করা যায়নি।') })
      .finally(() => { if (mounted) setInitialLoading(false) })
    return () => { mounted = false }
  }, [authInitialized, session?.user?.id, postCollection])

  async function findAvailableUsername(baseName: string) {
    if (!supabase || !session) return null
    const base = baseName.toLowerCase().replace(/[^a-z0-9_.]/g, '').replace(/^[._]+|[._]+$/g, '').slice(0, 20) || 'justiceuser'
    for (let i = 0; i < 30; i++) {
      const candidate = i === 0 ? base : `${base}${Math.floor(100 + Math.random() * 900)}`
      const { data, error } = await supabase.from('profiles').select('id').ilike('username', candidate).neq('id', session.user.id).maybeSingle()
      if (error) { setNotice(error.message); return null }
      if (!data) return candidate
    }
    return `${base}${Date.now().toString().slice(-6)}`
  }

  async function suggestUniqueUsername() {
    const base = displayName || session?.user?.email?.split('@')[0] || 'justiceuser'
    const suggestion = await findAvailableUsername(base)
    if (suggestion) { setUsername(suggestion); setNotice('আপনার জন্য একটি ইউনিক ইউজারনেম সাজেস্ট করা হয়েছে।') }
  }

  async function saveSettings(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !session) return
    setBusy(true); setNotice('')
    let finalUsername = username.trim().replace(/^@/, '').toLowerCase()
    if (!finalUsername) {
      const suggestion = await findAvailableUsername(displayName || session.user.email?.split('@')[0] || 'justiceuser')
      if (!suggestion) { setBusy(false); return }
      finalUsername = suggestion
      setUsername(finalUsername)
    }
    if (!/^[a-z0-9_.]{3,30}$/.test(finalUsername)) { setBusy(false); setNotice('ইউজারনেম ৩-৩০ অক্ষরের হতে হবে। শুধু ইংরেজি অক্ষর, সংখ্যা, আন্ডারস্কোর ও ডট ব্যবহার করুন।'); return }
    const { error } = await supabase.from('profiles').upsert({ id: session.user.id, display_name: displayName.trim() || null, username: finalUsername, bio: bio.trim() || null, avatar_url: avatarUrl || null, country: profileCountry.trim() || null, division: profileDivision.trim() || null, district: profileDistrict.trim() || null, upazila: profileUpazila.trim() || null, union_name: profileUnion.trim() || null, village: profileVillage.trim() || null, profile_locked: profileLocked, updated_at: new Date().toISOString() })
    let prefError: any = null
    if (!error) {
      const result = await supabase.from('user_notification_settings').upsert({ user_id: session.user.id, in_app_enabled: inAppNotifications, email_enabled: emailNotifications, updated_at: new Date().toISOString() })
      prefError = result.error
    }
    setBusy(false)
    if (error?.code === '23505') setNotice('এই ইউজারনেমটি অন্য অ্যাকাউন্ট ব্যবহার করছে। নতুন একটি ইউজারনেম সাজেস্ট করুন।')
    else if (error) setNotice(error.message)
    else if (prefError) setNotice('প্রোফাইল সংরক্ষিত হয়েছে, তবে নোটিফিকেশন সেটিংস সংরক্ষণ হয়নি: ' + prefError.message)
    else { localStorage.setItem('justice-ulm-visibility', defaultVisibility); localStorage.setItem('justice-ulm-language', 'en'); localStorage.setItem('justice-ulm-region', preferredRegion); setNotice('আপনার সেটিংস সংরক্ষণ হয়েছে।'); setShowProfileSettings(false) }
  }

  async function uploadAvatar(file?: File) {
    if (!supabase || !session || !file) return
    if (!file.type.startsWith('image/')) { setNotice('শুধু ছবি আপলোড করা যাবে।'); return }
    if (file.size > 5 * 1024 * 1024) { setNotice('প্রোফাইল ছবির আকার ৫ MB-এর কম হতে হবে।'); return }
    setBusy(true)
    setNotice('')
    const path = `${session.user.id}/avatar-${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
    try {
      const { error: uploadError } = await supabase.storage.from('profile-avatars').upload(path, file, { contentType: file.type, upsert: false })
      if (uploadError) throw uploadError
      const publicUrl = supabase.storage.from('profile-avatars').getPublicUrl(path).data.publicUrl
      const { data: savedProfile, error: profileError } = await supabase.from('profiles').upsert({
        id: session.user.id,
        avatar_url: publicUrl,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'id' }).select('id,avatar_url').single()
      if (profileError || !savedProfile?.avatar_url) {
        await supabase.storage.from('profile-avatars').remove([path])
        throw profileError || new Error('Profile photo could not be confirmed as saved.')
      }
      setAvatarUrl(savedProfile.avatar_url)
      setNotice('Profile photo updated successfully.')
    } catch (error: any) {
      setNotice(error?.message || 'Could not update the profile photo.')
    } finally {
      setBusy(false)
    }
  }
  async function requestPasswordReset(targetEmail = email.trim()) {
    if (!supabase) return
    if (!targetEmail || !/^[^\\s@]+@[^\\s@]+\.[^\\s@]+$/.test(targetEmail)) {
      setNotice('পাসওয়ার্ড রিসেট লিংক পেতে আগে আপনার ইমেইল ঠিকানা লিখুন।')
      return
    }
    setBusy(true)
    setNotice('')
    const redirectTo = Capacitor.isNativePlatform() ? 'https://justice-ulm.vercel.app/' : window.location.origin
    const { error } = await supabase.auth.resetPasswordForEmail(targetEmail, { redirectTo })
    setBusy(false)
    if (error) setNotice(error.message)
    else setNotice('যদি এই ইমেইলে অ্যাকাউন্ট থাকে, তাহলে পাসওয়ার্ড রিসেটের লিংক পাঠানো হয়েছে। আপনার ইনবক্স ও স্প্যাম ফোল্ডার দেখুন।')
  }

  async function changePassword(e?: FormEvent) {
    e?.preventDefault()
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
  async function signInWithGoogle() {
    if (!supabase) return
    setBusy(true)
    setNotice('')
    try {
      const nativeApp = Capacitor.isNativePlatform()
      const redirectTo = nativeApp ? 'https://justice-ulm.vercel.app/?appAuthCallback=1' : window.location.origin
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          skipBrowserRedirect: nativeApp,
          queryParams: { prompt: 'select_account' },
        },
      })
      if (error) throw error
      if (nativeApp) {
        if (!data.url) throw new Error('Google sign-in did not return an authorization URL.')
        await Browser.open({ url: data.url })
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Google দিয়ে লগইন শুরু করা যায়নি।')
    } finally {
      setBusy(false)
    }
  }

  async function authenticate(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true); setNotice('')
    if (authMode === 'signup') {
      let deviceId = localStorage.getItem('justice-ulm-device-id')
      if (!deviceId) {
        deviceId = crypto.randomUUID()
        localStorage.setItem('justice-ulm-device-id', deviceId)
      }
      const { data, error } = await supabase.functions.invoke('register-account', {
        body: { email: email.trim().toLowerCase(), password, deviceId },
      })
      if (error) {
        setBusy(false)
        setNotice(error.message)
      } else if (!data?.success) {
        setBusy(false)
        setNotice(data?.error || 'Account creation could not be completed.')
      } else {
        // If email confirmation is disabled, sign the member in immediately.
        // If confirmation is enabled, keep the account and explain the one-time email check.
        const { data: signedIn, error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        })
        setBusy(false)
        if (!signInError && signedIn.session) {
          setSession(signedIn.session)
          setAuthInitialized(true)
          setShowSettings(false)
          setShowProfileSettings(false)
          setEmail('')
          setPassword('')
          setNotice('অ্যাকাউন্ট তৈরি হয়েছে। Justice ULM-এ স্বাগতম!')
        } else if (signInError?.message?.toLowerCase().includes('email not confirmed')) {
          setNotice('অ্যাকাউন্ট তৈরি হয়েছে। Gmail ইনবক্সে Justice ULM-এর যাচাইকরণ লিংক এলে একবার খুলুন। Google দিয়ে লগইন করার দরকার নেই।')
        } else {
          setNotice(data.message || 'অ্যাকাউন্ট তৈরির অনুরোধ সফল হয়েছে।')
        }
      }
      return
    }
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
      if (error) {
        const message = error.message.toLowerCase()
        if (message.includes('invalid login credentials')) {
          setNotice('Email or password is incorrect. Check your details or use Forgot password.')
        } else if (message.includes('email not confirmed')) {
          setNotice('Your email address has not been verified. Open the verification link sent by Justice ULM.')
        } else {
          setNotice(error.message)
        }
        return
      }
      const activeSession = data.session || (await supabase.auth.getSession()).data.session
      if (!activeSession) {
        setNotice('Authentication did not return an active session. Please try again.')
        return
      }
      setSession(activeSession)
      setAuthInitialized(true)
      setShowSettings(false)
      setShowProfileSettings(false)
      setShowAddAccount(false)
      setEmail('')
      setPassword('')
      setNotice('Login successful. Welcome!')
    } catch (error: any) {
      setNotice(error?.message || 'Login could not be completed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function createPost(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !session || (!content.trim() && !selectedAttachment && !codeProject?.code.trim())) return
    if (selectedAttachment && codeProject?.code.trim()) { setNotice('একটি পোস্টে কোড প্রজেক্ট অথবা ফাইল অ্যাটাচমেন্ট দিন; দুটো একসঙ্গে এখনো সমর্থিত নয়।'); return }
    if (!(await ensureProfileLocationForPosting())) return
    if (selectedAttachment) { await uploadMedia(selectedAttachment); return }
    if (!(await ensureActiveAccountForPosting())) return
    setBusy(true)
    if (codeProject?.code.trim()) {
      try {
        const { data: safety, error: safetyError } = await supabase.functions.invoke('code-safety-check', {
          body: { code: codeProject.code, language: codeProject.language, title: codeProject.title, caption: content.trim() },
        })
        if (safetyError || !safety?.allowed) {
          setBusy(false)
          setNotice(safety?.message || 'নিরাপত্তা যাচাই করা যায়নি। তাই পোস্টটি প্রকাশ করা হয়নি।')
          return
        }
      } catch {
        setBusy(false)
        setNotice('নিরাপত্তা যাচাই সার্ভার এখন অনুপলব্ধ। যাচাই ছাড়া কোড পোস্ট করা যাবে না।')
        return
      }
    }
    const postContent = codeProject?.code.trim() ? encodeCodePost(codeProject, content.trim()) : content.trim()
    const { error } = await supabase.from('posts').insert({ user_id: session.user.id, content: postContent, visibility: defaultVisibility, declared_source: declaredSource })
    setBusy(false)
    if (error) setNotice(error.code === '23505' ? 'এই একই পোস্ট আগে প্রকাশিত হয়েছে।' : error.message)
    else { setContent(''); setCodeProject(null); setNotice('পোস্ট প্রকাশিত হয়েছে।'); loadPosts() }
  }

  async function toggleFollowUser(userId: string) {
    if (!supabase || !session) { setNotice('ফলো করতে লগইন করুন।'); return }
    if (userId === session.user.id || followBusyIds.includes(userId)) return
    setFollowBusyIds(current => [...current, userId])
    const isFollowing = followedUserIds.includes(userId)
    const result = isFollowing
      ? await supabase.from('follows').delete().eq('follower_id', session.user.id).eq('following_id', userId)
      : await supabase.from('follows').upsert({ follower_id: session.user.id, following_id: userId }, { onConflict: 'follower_id,following_id', ignoreDuplicates: true })
    setFollowBusyIds(current => current.filter(id => id !== userId))
    if (result.error) { setNotice('ফলো আপডেট করা যায়নি: ' + result.error.message); return }
    setFollowedUserIds(current => isFollowing ? current.filter(id => id !== userId) : [...current, userId])
    if (viewedProfile?.id === userId) setProfileFollowerCount(current => Math.max(0, current + (isFollowing ? -1 : 1)))
    setNotice(isFollowing ? 'আপনি এই ব্যবহারকারীকে আনফলো করেছেন।' : 'ব্যবহারকারীকে ফলো করা হয়েছে।')
  }

  function beginReactionPress(postId: string) {
    reactionLongPressTriggered.current = false
    if (reactionPressTimer.current !== null) window.clearTimeout(reactionPressTimer.current)
    reactionPressTimer.current = window.setTimeout(() => {
      reactionLongPressTriggered.current = true
      setReactionPickerPostId(postId)
    }, 450)
  }

  function endReactionPress() {
    if (reactionPressTimer.current !== null) window.clearTimeout(reactionPressTimer.current)
    reactionPressTimer.current = null
  }

  function activateLike(post: Post) {
    if (reactionLongPressTriggered.current) {
      reactionLongPressTriggered.current = false
      return
    }
    void selectPostReaction(post, 'like')
  }

  function playReactionSound() {
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext
      if (!AudioContextClass) return
      const context = new AudioContextClass()
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(660, context.currentTime)
      oscillator.frequency.exponentialRampToValueAtTime(880, context.currentTime + 0.055)
      gain.gain.setValueAtTime(0.0001, context.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.11)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start()
      oscillator.stop(context.currentTime + 0.12)
      oscillator.onended = () => { void context.close() }
    } catch { /* Audio is optional; reactions must still work when sound is unavailable. */ }
  }

  async function selectPostReaction(post: Post, reactionType: string) {
    reactionLongPressTriggered.current = false
    if (!supabase || !session || reactionInFlightPostIds.current.has(post.id)) return
    reactionInFlightPostIds.current.add(post.id)
    playReactionSound()
    const existing = (post.likes || []).find(x => x.user_id === session.user.id)
    try {
      let result
      if (existing?.reaction_type === reactionType) {
        result = await supabase.from('likes').delete().eq('post_id', post.id).eq('user_id', session.user.id)
      } else if (existing) {
        result = await supabase.from('likes').update({ reaction_type: reactionType }).eq('post_id', post.id).eq('user_id', session.user.id)
      } else {
        result = await supabase.from('likes').insert({ post_id: post.id, user_id: session.user.id, reaction_type: reactionType })
      }
      setReactionPickerPostId(null)
      if (result.error) setNotice(result.error.message)
      else await loadPosts()
    } catch (error: any) {
      setNotice(error?.message || 'রিঅ্যাকশন সংরক্ষণ করা যায়নি।')
    } finally {
      reactionInFlightPostIds.current.delete(post.id)
    }
  }

  async function castProtestVote(post: Post, vote: 'yes'|'no') {
    if (!supabase || !session) { setNotice('ভোট দিতে লগইন করুন।'); return }
    if (post.protest_votes?.my_vote === vote) { setNotice('আপনি ইতিমধ্যে এই ভোট দিয়েছেন।'); return }
    const { error } = await supabase.from('post_protest_votes').upsert({ post_id: post.id, user_id: session.user.id, vote, updated_at: new Date().toISOString() }, { onConflict: 'post_id,user_id' })
    if (error) setNotice('ভোট সংরক্ষণ করা যায়নি: ' + error.message)
    else { setNotice(vote === 'yes' ? 'আপনার YES ভোট গ্রহণ করা হয়েছে।' : 'আপনার NO ভোট গ্রহণ করা হয়েছে।'); await loadPosts() }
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

  async function submitCommentReply(e: FormEvent, post: Post, parent: Comment) {
    e.preventDefault()
    const body = (replyDrafts[parent.id] || '').trim()
    if (!supabase || !session || !body || replyBusyId) return
    setReplyBusyId(parent.id)
    const { error } = await supabase.from('comments').insert({
      post_id: post.id,
      user_id: session.user.id,
      parent_comment_id: parent.id,
      body,
    })
    setReplyBusyId(null)
    if (error) setNotice(error.message)
    else {
      setReplyDrafts(current => ({ ...current, [parent.id]: '' }))
      setReplyingToCommentId(null)
      setNotice('রিপ্লাই প্রকাশিত হয়েছে।')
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


  async function updatePostFields(post: Post, patch: Record<string, unknown>, success: string): Promise<boolean> {
    if (!supabase || !session || post.user_id !== session.user.id) return false
    setBusy(true)
    try {
      const { data, error } = await supabase.from('posts').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', post.id).eq('user_id', session.user.id).select('id').maybeSingle()
      if (error || !data) { setNotice(error?.message || 'পোস্ট আপডেট করা যায়নি।'); return false }
      setNotice(success)
      setViewedProfilePosts(current => current.map(item => item.id === post.id ? ({ ...item, ...patch } as Post) : item))
      closePostActionMenus()
      await loadPosts()
      return true
    } catch (error: any) {
      setNotice(error?.message || 'পোস্ট আপডেট করা যায়নি।')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function editPost(post: Post) {
    closePostActionMenus()
    const codeProject = decodeCodePost(post.content)
    setEditDialog({ post, value: codeProject?.code ?? post.content, codeMode: !!codeProject })
  }
  async function saveEditDialog() {
    if (!editDialog) return
    const { post, value, codeMode } = editDialog
    if (!value.trim()) { setNotice('Post text cannot be empty.'); return }
    const codeProject = decodeCodePost(post.content)
    const nextContent = codeMode && codeProject ? encodeCodePost({ ...codeProject, code: value }, codeProject.caption || '') : value.trim()
    if (nextContent === post.content) { setEditDialog(null); closePostActionMenus(); return }
    const saved = await updatePostFields(post, { content: nextContent }, codeMode ? 'Code project updated.' : 'Post updated.')
    if (saved) setEditDialog(null)
  }

  async function toggleAiContent(post: Post) {
    await updatePostFields(post, { is_ai_content: !post.is_ai_content }, post.is_ai_content ? 'AI Content লেবেল সরানো হয়েছে।' : 'পোস্টটি AI Content হিসেবে চিহ্নিত হয়েছে।')
  }

  async function tagPhoto(post: Post) {
    if (!supabase) return
    const raw = window.prompt('যাদের ট্যাগ করবেন তাদের Justice ULM username কমা দিয়ে লিখুন। যেমন: milon, user_2')
    if (raw === null) return
    const usernames = [...new Set(raw.split(',').map(x => x.trim().replace(/^@/, '').toLowerCase()).filter(Boolean))]
    if (!usernames.length) { await updatePostFields(post, { tagged_user_ids: [] }, 'ফটো ট্যাগ সরানো হয়েছে।'); return }
    const { data, error } = await supabase.from('profiles').select('id,username').in('username', usernames)
    if (error) { setNotice('ব্যবহারকারী খুঁজে পাওয়া যায়নি: ' + error.message); return }
    const found = data || []
    const ids = found.map((p: {id:string}) => p.id)
    if (ids.length !== usernames.length) { setNotice('কিছু username পাওয়া যায়নি। সঠিক username দিয়ে আবার চেষ্টা করুন।'); return }
    await updatePostFields(post, { tagged_user_ids: ids }, 'ছবিতে ব্যবহারকারীদের ট্যাগ করা হয়েছে।')
  }

  async function movePost(post: Post, destination: 'archive'|'trash'|'restore') {
    const applyMove = async () => {
      const patch = destination === 'archive'
        ? { archived_at: new Date().toISOString(), trashed_at: null }
        : destination === 'trash'
          ? { trashed_at: new Date().toISOString(), archived_at: null }
          : { trashed_at: null, archived_at: null }
      return await updatePostFields(post, patch, destination === 'archive' ? 'পোস্ট Archive-এ সরানো হয়েছে।' : destination === 'trash' ? 'পোস্ট Trash-এ পাঠানো হয়েছে। ৩০ দিন পর মুছে যাবে।' : 'পোস্ট পুনরুদ্ধার করা হয়েছে।')
    }
    if (destination === 'trash') {
      setConfirmDialog({title:'পোস্ট Trash-এ পাঠাবেন?',description:'পোস্টটি এখন ফিড থেকে সরানো হবে। Trash-এ ৩০ দিন থাকবে, এরপর স্থায়ীভাবে মুছে যাবে।',confirmLabel:'Trash-এ পাঠান',onConfirm:async()=>{if(await applyMove()) setConfirmDialog(null)}})
      return
    }
    await applyMove()
  }

  async function permanentlyDeletePost(post: Post) {
    const client = supabase
    if (!client || !session || busy) return
    const ownerId = session.user.id
    setConfirmDialog({title:'পোস্ট স্থায়ীভাবে মুছে ফেলবেন?',description:'এই পোস্টটি স্থায়ীভাবে মুছে যাবে। এই কাজ ফিরিয়ে আনা যাবে না। নিশ্চিত করতে DELETE লিখুন।',confirmLabel:'স্থায়ীভাবে মুছুন',requireText:'DELETE',onConfirm:async()=>{
      setBusy(true)
      try {
        const { error } = await client.from('posts').delete().eq('id', post.id).eq('user_id', ownerId).not('trashed_at', 'is', null)
        if (error) throw error
        setConfirmDialog(null)
        closePostActionMenus()
        setNotice('পোস্ট স্থায়ীভাবে মুছে ফেলা হয়েছে।')
        await loadPosts()
      } catch (error: any) {
        setNotice('পোস্ট মুছতে সমস্যা হয়েছে: ' + (error?.message || 'আবার চেষ্টা করুন।'))
      } finally {
        setBusy(false)
      }
    }})
  }

  async function copyPostLink(post: Post) {
    const url = window.location.origin + window.location.pathname + '?post=' + encodeURIComponent(post.id)
    try { await navigator.clipboard.writeText(url); setNotice('পোস্টের লিংক কপি হয়েছে।') }
    catch { window.prompt('পোস্টের লিংক কপি করুন:', url) }
  }

  function reportPost(post: Post) {
    if (!supabase || !session) { setNotice('Report করতে লগইন করুন।'); return }
    setReportReason('spam')
    setReportDetails('')
    setReportPostTarget(post)
  }

  async function submitPostReport() {
    if (!supabase || !session || !reportPostTarget || busy) return
    setBusy(true)
    try {
      const { data, error } = await supabase.functions.invoke('help-support', { body: { action: 'content-report', postId: reportPostTarget.id, reason: reportReason, details: reportDetails.trim() } })
      if (error || !data?.ok) { setNotice(data?.message || error?.message || (preferredLanguage==='bn'?'রিপোর্ট জমা দেওয়া যায়নি।':'Could not submit the report.')); return }
      setReportPostTarget(null)
      setReportDetails('')
      setNotice(data.message || (preferredLanguage==='bn'?'রিপোর্ট জমা হয়েছে।':'Report submitted.'))
    } catch (error) {
      setNotice((preferredLanguage==='bn'?'রিপোর্ট জমা দেওয়া যায়নি: ':'Could not submit report: ') + (error instanceof Error ? error.message : 'Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  function reportUser(profile: {id:string;username?:string|null;display_name?:string|null}) {
    if (!supabase || !session) { setNotice('Report করতে লগইন করুন।'); return }
    if (profile.id === session.user.id) return
    setReportUserReason('harassment')
    setReportUserDetails('')
    setReportUserTarget(profile)
  }

  async function submitUserReport() {
    if (!supabase || !session || !reportUserTarget || busy) return
    setBusy(true)
    try {
      const { data, error } = await supabase.functions.invoke('help-support', { body: { action: 'user-report', userId: reportUserTarget.id, reason: reportUserReason, details: reportUserDetails.trim() } })
      if (error || !data?.ok) { setNotice(data?.message || error?.message || 'User report could not be submitted.'); return }
      setReportUserTarget(null)
      setReportUserDetails('')
      setNotice(data.message || 'User report submitted for review.')
    } catch (error) {
      setNotice('User report could not be submitted: ' + (error instanceof Error ? error.message : 'Please try again.'))
    } finally { setBusy(false) }
  }

  async function sharePostToProfile(post: Post) {
    if (!supabase || !session) { setNotice('Log in to share this post to your profile.'); return }
    const originalPostId = post.shared_post_id || post.id
    const originalOwnerId = post.shared_post?.user_id || post.user_id
    if (originalOwnerId === session.user.id) { setNotice('You cannot re-share your own original post.'); return }
    setShareBusyPostId(post.id)
    try {
      const { error } = await supabase.from('posts').insert({ user_id: session.user.id, content: 'Shared a post.', shared_post_id: originalPostId, visibility: defaultVisibility, declared_source: 'original', detection_status: 'technical_checked' })
      if (error) throw error
      setShareMenuPostId(null)
      setNotice('Post shared to your profile. The original creator remains credited.')
      await loadPosts()
    } catch (error) { setNotice('Could not share this post: ' + ((error as Error).message || 'Please try again.')) }
    finally { setShareBusyPostId(null) }
  }

  async function sharePost(post: Post) {
    const url = window.location.origin + window.location.pathname + '?post=' + encodeURIComponent(post.id)
    const shareData = { title: 'Justice ULM', text: 'See this post on Justice ULM', url }
    if (typeof navigator.share === 'function') {
      try { await navigator.share(shareData); setNotice('Post shared successfully.') }
      catch (error) { if ((error as Error)?.name !== 'AbortError') { try { await navigator.clipboard.writeText(url); setNotice('Post link copied. You can share it now.') } catch { window.prompt('Copy post link:', url) } } }
      return
    }
    try { await navigator.clipboard.writeText(url); setNotice('Post link copied. You can share it now.') }
    catch { window.prompt('Copy post link:', url) }
  }

  function createAdFromPost(post: Post) {
    sessionStorage.setItem('justice-ulm-ad-prefill', JSON.stringify({ title: post.content.slice(0, 90) || 'Post promotion', description: post.content, creative_url: post.media_type === 'image' ? (post.media_url || '') : '' }))
    handleSettingsMenuItem('Ad Center')
  }

  useEffect(() => {
    const target = new URLSearchParams(window.location.search).get('post')
    if (target && posts.some(post => post.id === target)) {
      window.setTimeout(() => document.getElementById('post-' + target)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120)
    }
  }, [posts])

  function detectExternalPlatformSource(file: File): string | null {
    const name = file.name.toLowerCase().replace(/[\s_-]+/g, '')
    const signatures: [RegExp, string][] = [[/tiktok|musically|snaptik|ssstik|tikmate/, 'TikTok'], [/facebook|fbvideo|fbwatch|fbreel|meta/, 'Facebook'], [/youtube|youtu|yt-dlp|youtubedl/, 'YouTube'], [/instagram|insta|igvideo|reel/, 'Instagram']]
    return signatures.find(([pattern]) => pattern.test(name))?.[1] || null
  }

  async function uploadMedia(file?: File) {
    if (!supabase || !session || !file) return
    if (!(await ensureActiveAccountForPosting())) return
    if (!(await ensureProfileLocationForPosting())) return
    const extension = file.name.split('.').pop()?.toLowerCase() || ''
    const blockedExtensions = ['exe','dll','msi','msp','com','bat','cmd','scr','ps1','psm1','sh','bash','zsh','vbs','vbe','js','mjs','cjs','jse','wsf','wsh','jar','apk','aab','appx','dmg','iso','hta','reg','lnk','url','php','phtml','asp','aspx','jsp','svg']
    if (blockedExtensions.includes(extension)) { setNotice('নিরাপত্তার কারণে executable, script ও installable ফাইল আপলোড করা যাবে না।'); return }
    if (file.size > 256 * 1024 * 1024) { setNotice('সাধারণ পোস্টের ফাইল সর্বোচ্চ ২৫৬ MB হতে পারবে।'); return }
    setBusy(true); setNotice('ফাইল পরীক্ষা করা হচ্ছে…')
    let uploadedPath: string | null = null
    let uploadVisibility = defaultVisibility
    try {
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
      const contentHash = Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2, '0')).join('')
      const fileScan = await inspectUploadFile(file, contentHash)
      if (fileScan.signature_match === false) throw new Error('The file extension does not match its actual format. Upload blocked for safety.')
      const declaredPlatforms: Record<string, string> = { facebook: 'Facebook', youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram' }
      const detectedPlatform = file.type.startsWith('video/') ? (detectExternalPlatformSource(file) || declaredPlatforms[declaredSource] || null) : null
      if (detectedPlatform) {
        setNotice(`Warning: This filename appears to contain a ${detectedPlatform} download marker. The video was not uploaded. Please publish content you created or have permission to use. No account strike or penalty was applied.`)
        return
      }
      const { data: matches, error: checkError } = await supabase.from('posts').select('id').eq('content_hash', contentHash).limit(1)
      if (checkError) throw checkError
      if (matches && matches.length > 0) { setNotice('একই ফাইল আগে আপলোড করা হয়েছে।'); return }
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-120)
      const path = session.user.id + '/' + crypto.randomUUID() + '-' + safeName
      let mediaUrl = ''
      let driveFileObjectId = ''
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
      const accessToken = sessionData.session?.access_token
      if (!supabaseUrl || !supabaseAnonKey) throw new Error('Google Drive আপলোড কনফিগার করা নেই।')
      if (sessionError || !accessToken) throw new Error('Google Drive আপলোডের জন্য লগইন সেশন পাওয়া যায়নি।')
      const uploadHeaders = {
        apikey: supabaseAnonKey,
        Authorization: 'Bearer ' + accessToken,
        'Content-Type': file.type || 'application/octet-stream',
        'x-file-name': file.name,
        'x-file-size': String(file.size),
        'x-file-sha256': contentHash,
        'x-visibility': defaultVisibility,
      }
      const resumeKey = 'justice-drive-upload:' + session.user.id + ':' + file.name + ':' + file.size + ':' + file.lastModified
      let uploadId = localStorage.getItem(resumeKey) || ''
      let offset = 0
      let fileObjectId = ''
      if (uploadId) {
        const statusResponse = await fetch(supabaseUrl + '/functions/v1/drive-storage?action=upload_status', {
          method: 'POST',
          headers: { apikey: supabaseAnonKey, Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
          body: JSON.stringify({ upload_id: uploadId }),
        })
        const status = await statusResponse.json()
        if (statusResponse.ok && status?.success) {
          uploadVisibility = status.visibility || defaultVisibility
          if (status.complete && status.fileObjectId) fileObjectId = String(status.fileObjectId)
          else offset = Number(status.nextOffset) || 0
        } else {
          localStorage.removeItem(resumeKey)
          uploadId = ''
        }
      }
      if (!uploadId) {
        const initResponse = await fetch(supabaseUrl + '/functions/v1/drive-storage?action=upload_init', {
          method: 'POST', headers: uploadHeaders,
        })
        const initResult = await initResponse.json()
        if (!initResponse.ok || !initResult?.success || !initResult.uploadId) throw new Error(initResult?.error || 'Google Drive upload session তৈরি করা যায়নি।')
        uploadId = String(initResult.uploadId)
        localStorage.setItem(resumeKey, uploadId)
      }
      const chunkSize = 4 * 1024 * 1024
      let attempts = 0
      while (!fileObjectId && offset < file.size) {
        const chunk = file.slice(offset, Math.min(offset + chunkSize, file.size))
        const end = offset + chunk.size - 1
        const chunkResponse = await fetch(supabaseUrl + '/functions/v1/drive-storage?action=upload_chunk', {
          method: 'POST',
          headers: {
            apikey: supabaseAnonKey,
            Authorization: 'Bearer ' + accessToken,
            'Content-Type': 'application/octet-stream',
            'x-upload-id': uploadId,
            'Content-Range': 'bytes ' + offset + '-' + end + '/' + file.size,
          },
          body: chunk,
        })
        const chunkResult = await chunkResponse.json()
        if (!chunkResponse.ok || !chunkResult?.success) {
          const statusResponse = await fetch(supabaseUrl + '/functions/v1/drive-storage?action=upload_status', {
            method: 'POST',
            headers: { apikey: supabaseAnonKey, Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
            body: JSON.stringify({ upload_id: uploadId }),
          })
          const status = await statusResponse.json()
          if (statusResponse.ok && status?.success) {
            if (status.complete && status.fileObjectId) { fileObjectId = String(status.fileObjectId); break }
            const confirmedOffset = Number(status.nextOffset) || 0
            if (confirmedOffset > offset) { offset = confirmedOffset; attempts = 0; continue }
          }
          if (attempts++ < 2) continue
          throw new Error(chunkResult?.error || 'Google Drive upload chunk ব্যর্থ হয়েছে।')
        }
        attempts = 0
        if (chunkResult.complete) fileObjectId = String(chunkResult.fileObjectId || '')
        else offset = Number(chunkResult.nextOffset) || (end + 1)
      }
      if (!fileObjectId) {
        const statusResponse = await fetch(supabaseUrl + '/functions/v1/drive-storage?action=upload_status', {
          method: 'POST',
          headers: { apikey: supabaseAnonKey, Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
          body: JSON.stringify({ upload_id: uploadId }),
        })
        const status = await statusResponse.json()
        if (statusResponse.ok && status?.complete) fileObjectId = String(status.fileObjectId || '')
      }
      if (!fileObjectId) throw new Error('Google Drive সম্পূর্ণ ফাইল সংরক্ষণ নিশ্চিত করেনি।')
      localStorage.removeItem(resumeKey)
      driveFileObjectId = fileObjectId
      mediaUrl = 'drive-file:' + driveFileObjectId
      const mediaType = file.type.startsWith('image/') ? 'image' : file.type.startsWith('audio/') ? 'audio' : file.type.startsWith('video/') ? 'video' : 'file'
      const { data: insertedPost, error } = await supabase.from('posts').insert({ user_id: session.user.id, content: content.trim() || file.name, media_url: mediaUrl, media_type: mediaType, content_hash: contentHash, file_scan: fileScan, declared_source: declaredSource, detection_status: 'technical_checked', visibility: uploadVisibility }).select('id').single()
      if (error) throw error
      const { data: linkResult, error: linkError } = await supabase.functions.invoke('drive-storage', { body: { action: 'link_media', file_object_id: driveFileObjectId, post_id: insertedPost.id } })
      if (linkError || !linkResult?.success) throw new Error(linkResult?.error || linkError?.message || 'মিডিয়া পোস্টের সঙ্গে সংযুক্ত করা যায়নি।')
      if (mediaType === 'video' || mediaType === 'audio') {
        void supabase.functions.invoke('acrcloud-scan', { body: { action: 'scan_post', post_id: insertedPost.id } })
          .then(({ error: scanError }) => { if (scanError) console.warn('Copyright scan remains queued:', scanError.message) })
      }
      uploadedPath = null
      setContent(''); setSelectedAttachment(null); setNotice('ফাইলসহ পোস্ট প্রকাশিত হয়েছে।'); loadPosts()
    } catch (error) { if (uploadedPath) await supabase.storage.from('post-media').remove([uploadedPath]); const failure = error as { code?: string; message?: string }; setNotice(failure?.code === '23505' ? 'এই একই ফাইল বা ভিডিও আগে প্রকাশিত হয়েছে।' : (failure?.message || 'ফাইল পরীক্ষা বা আপলোড করা যায়নি।')) }
    finally { setBusy(false) }
  }

  return <div className={`app-shell ${activeSocialSection ? "route-only-mode" : ""}`}>
    <style>{`
      .app-shell.route-only-mode{min-height:100vh;display:block;padding:0;margin:0;background:var(--page,#f5f7fb)}
      html,body,#root{overflow-anchor:none}
      .app-shell{overflow-anchor:none;overscroll-behavior-y:contain}
      .app-shell .socialhub-content,.app-shell .chat-messages,.app-shell .message-settings-panel,.app-shell .messages-friends-panel,.app-shell .settings-modal,.app-shell .profile-tab-panel,.app-shell .feature-route-page,.app-shell .friends-hub-content,.app-shell .post-collection-tabs{overscroll-behavior:contain;overflow-anchor:none;}
      .app-shell.route-only-mode{overscroll-behavior-y:contain;}
      .justice-intro-cover{position:fixed;inset:0;z-index:200000;display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at 50% 32%,#193d64 0%,#0b1c32 48%,#050b16 100%);color:#fff;opacity:1;visibility:visible;transition:opacity .55s ease,visibility .55s ease;}
      .justice-intro-cover.leaving{opacity:0;visibility:hidden;pointer-events:none}
      .justice-intro-inner{display:flex;flex-direction:column;align-items:center;gap:16px;text-align:center;animation:justiceIntroRise .8s cubic-bezier(.2,.8,.2,1) both}
      .justice-intro-emblem{width:104px;height:104px;display:grid;place-items:center;border:1px solid rgba(170,220,255,.38);border-radius:32px;background:linear-gradient(145deg,rgba(20,184,166,.24),rgba(37,99,235,.28));box-shadow:0 0 0 10px rgba(148,190,255,.045),0 18px 70px rgba(0,0,0,.35);animation:justiceEmblemPulse 2.1s ease-in-out infinite}
      .justice-intro-emblem svg{filter:drop-shadow(0 0 14px rgba(125,211,252,.45));animation:justiceEmblemFloat 2.8s ease-in-out infinite}
      .justice-intro-title{font-size:clamp(28px,7vw,42px);font-weight:900;letter-spacing:.035em}.justice-intro-title b{color:#5eead4}
      .justice-intro-tagline{font-size:13px;letter-spacing:.18em;text-transform:uppercase;color:#b8c9df}
      .justice-intro-loader{width:176px;height:3px;overflow:hidden;border-radius:20px;background:rgba(255,255,255,.18);margin-top:12px}
      .justice-intro-loader i{display:block;width:38%;height:100%;border-radius:20px;background:linear-gradient(90deg,#5eead4,#60a5fa);animation:justiceIntroLoad 1.15s ease-in-out infinite}
      @keyframes justiceIntroRise{from{opacity:0;transform:translateY(18px) scale(.96)}to{opacity:1;transform:translateY(0) scale(1)}}
      @keyframes justiceEmblemPulse{0%,100%{box-shadow:0 0 0 8px rgba(148,190,255,.04),0 18px 70px rgba(0,0,0,.35)}50%{box-shadow:0 0 0 16px rgba(148,190,255,.075),0 18px 80px rgba(20,184,166,.17)}}
      @keyframes justiceEmblemFloat{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-5px) rotate(3deg)}}
      @keyframes justiceIntroLoad{from{transform:translateX(-130%)}to{transform:translateX(270%)}}
      @media(prefers-reduced-motion:reduce){.justice-intro-inner,.justice-intro-emblem,.justice-intro-emblem svg,.justice-intro-loader i{animation:none!important}.justice-intro-cover{transition:none}}
      .app-shell.route-only-mode>.topbar,.app-shell.route-only-mode>.layout,.app-shell.route-only-mode>footer{display:none!important}
      .app-shell.route-only-mode>.feature-route-page,.app-shell.route-only-mode>.admin-access-denied{min-height:100vh;margin:0;}
      .app-shell.route-only-mode>main:not(.layout){max-width:none!important;margin:0!important;min-height:100vh;padding:clamp(12px,2vw,24px)!important;}
      .kyc-home-modal{width:min(96vw,760px);max-height:92vh;overflow-y:auto}.kyc-home-modal .kyc-shell{min-height:0;padding:14px 0;background:transparent}.kyc-home-modal .kyc-card{width:100%;max-width:none;box-shadow:none}
      .auth-gate{min-height:calc(100vh - 150px);display:grid;place-items:center;padding:36px 18px;background:radial-gradient(ellipse at 50% 20%,rgba(37,99,235,.10),transparent 55%)}
      .auth-gate-card{width:min(100%,510px);padding:clamp(28px,6vw,48px);border:1px solid rgba(100,116,139,.22);border-radius:28px;background:var(--card,#fff);box-shadow:0 24px 70px rgba(15,23,42,.12);text-align:center}
      .auth-gate-card .brand-mark{width:68px;height:68px;margin:0 auto 18px;display:grid;place-items:center;border-radius:22px;background:linear-gradient(135deg,#0f766e,#2563eb);color:#fff;box-shadow:0 10px 24px rgba(37,99,235,.22)}
      .auth-gate-card .eyebrow{display:block;letter-spacing:.16em;font-size:11px;font-weight:800;color:#0f766e;margin-bottom:10px}
      .auth-gate-card h1{font-size:clamp(25px,5vw,34px);line-height:1.3;margin:0 0 12px;color:var(--text,#0f172a)}
      .auth-gate-card>p{font-size:15px;line-height:1.8;color:var(--muted,#64748b);margin:0 auto 26px;max-width:390px}
      .auth-gate-actions{display:grid;gap:13px}
      .auth-gate-btn{width:100%;min-height:58px;padding:0 19px;border:1px solid transparent;border-radius:15px;display:flex;align-items:center;gap:12px;font:inherit;font-size:16px;font-weight:750;cursor:pointer;transition:transform .18s ease,box-shadow .18s ease,background .18s ease}
      .auth-gate-btn:hover{transform:translateY(-2px);box-shadow:0 12px 24px rgba(15,23,42,.14)}
      .auth-gate-btn:focus-visible{outline:3px solid rgba(37,99,235,.35);outline-offset:3px}
      .auth-gate-login{background:linear-gradient(110deg,#0f766e,#2563eb);color:#fff;box-shadow:0 8px 18px rgba(37,99,235,.2)}
      .auth-gate-signup{background:#fff;color:#0f766e;border-color:rgba(15,118,110,.3)}
      .admin-home-action{margin-top:18px;width:100%;min-height:52px;padding:0 18px;display:flex;align-items:center;justify-content:center;gap:10px;border:1px solid rgba(15,118,110,.28);border-radius:14px;background:linear-gradient(115deg,#102a43,#0f766e);color:#fff;font:inherit;font-weight:800;cursor:pointer;box-shadow:0 9px 22px rgba(15,60,75,.2);transition:transform .18s ease,box-shadow .18s ease}
      .admin-home-action:hover{transform:translateY(-2px);box-shadow:0 13px 26px rgba(15,60,75,.25)}
      .admin-home-action:focus-visible{outline:3px solid rgba(37,99,235,.35);outline-offset:3px}
      .admin-access-denied{margin:24px auto;max-width:620px;padding:22px;border:1px solid #f0c5c5;border-radius:16px;background:#fff7f7;color:#8a2020;text-align:center}
      .auth-gate-arrow{margin-left:auto;font-size:22px;font-weight:500}
      .auth-gate-footnote{display:flex;justify-content:center;align-items:center;gap:7px;margin-top:22px;color:var(--muted,#64748b);font-size:12px}
      @media(max-width:480px){.auth-gate-card{border-radius:22px;padding:28px 20px}.auth-gate-btn{min-height:56px}}
      /* 3D vertical post action list */
      .post-options{position:relative;z-index:8}
      .post-options>summary{width:38px;height:38px;display:grid;place-items:center;border-radius:13px;cursor:pointer;color:#334155;background:linear-gradient(145deg,#fff,#dce5f1);border:1px solid rgba(148,163,184,.55);box-shadow:5px 5px 10px rgba(15,23,42,.16),-3px -3px 8px rgba(255,255,255,.95);list-style:none;transition:transform .18s ease,box-shadow .18s ease}
      .post-options>summary::-webkit-details-marker{display:none}
      .post-options[open]>summary{transform:translateY(2px);box-shadow:inset 3px 3px 7px rgba(15,23,42,.16),inset -2px -2px 6px rgba(255,255,255,.9)}
      .post-options-menu{position:absolute;right:0;top:46px;width:min(270px,82vw);padding:11px;display:grid;grid-template-columns:1fr;gap:8px;border:1px solid rgba(148,163,184,.3);border-radius:19px;background:linear-gradient(145deg,#f8fbff,#e5edf8);box-shadow:12px 16px 28px rgba(15,23,42,.24),-5px -5px 14px rgba(255,255,255,.95);z-index:30}
      .post-options-menu button{width:100%;min-height:45px;padding:10px 13px;display:flex;align-items:center;gap:12px;text-align:left;border:1px solid rgba(148,163,184,.32);border-radius:13px;background:linear-gradient(145deg,#fff,#e8eef7);color:#1e293b;font:inherit;font-size:14px;font-weight:700;cursor:pointer;box-shadow:4px 5px 9px rgba(15,23,42,.13),-2px -2px 6px rgba(255,255,255,.95);transition:transform .16s ease,box-shadow .16s ease,filter .16s ease}
      .post-options-menu button svg{flex:0 0 18px;color:#2563eb;filter:drop-shadow(1px 2px 1px rgba(37,99,235,.18))}
      .post-options-menu button:hover{transform:translateY(-2px);filter:brightness(1.02);box-shadow:6px 8px 13px rgba(15,23,42,.17),-2px -2px 7px rgba(255,255,255,.95)}
      .post-options-menu button:active{transform:translateY(1px);box-shadow:inset 3px 3px 6px rgba(15,23,42,.14),inset -2px -2px 5px rgba(255,255,255,.9)}
      .post-options-menu button.danger{color:#b91c1c;background:linear-gradient(145deg,#fff7f7,#fee2e2);border-color:rgba(220,38,38,.2)}
      .post-options-menu button.danger svg{color:#dc2626}
      @media(max-width:520px){.post-options-menu{width:min(255px,84vw);right:-4px;padding:9px;gap:7px}.post-options-menu button{min-height:43px;font-size:13px}}
      .post-actions{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
      .post-actions button{min-height:43px;padding:8px 13px;display:inline-flex;align-items:center;justify-content:center;gap:8px;border:1px solid rgba(148,163,184,.35);border-radius:13px;font:inherit;font-size:11px;font-weight:900;letter-spacing:.045em;cursor:pointer;transition:transform .18s ease,box-shadow .18s ease,filter .18s ease}
      .post-actions button:hover{transform:translateY(-2px);filter:brightness(1.03)}.post-actions button:active{transform:translateY(1px);box-shadow:inset 3px 3px 7px rgba(15,23,42,.16)}
      .post-actions .reaction-trigger{color:#854d0e;background:linear-gradient(145deg,#fef9c3,#fde68a);box-shadow:5px 6px 11px rgba(161,98,7,.16),-2px -2px 6px #fff}
      .post-actions .post-protest-action{color:#9f1239;background:linear-gradient(145deg,#fff1f2,#fecdd3);box-shadow:5px 6px 11px rgba(159,18,57,.16),-2px -2px 6px #fff}.post-actions .post-protest-action.is-active{color:#fff;background:linear-gradient(145deg,#e11d48,#9f1239)}
      .post-actions .post-share-action{color:#075985;background:linear-gradient(145deg,#effaff,#bae6fd);box-shadow:5px 6px 11px rgba(3,105,161,.15),-2px -2px 6px #fff}
      .post-actions .post-comment-action{color:#5b21b6;background:linear-gradient(145deg,#f5f3ff,#ddd6fe);box-shadow:5px 6px 11px rgba(91,33,182,.14),-2px -2px 6px #fff}
      .post-actions button small{min-width:19px;height:19px;padding:0 5px;display:grid;place-items:center;border-radius:999px;background:rgba(255,255,255,.72);font-size:10px}
      .protest-vote-panel{margin:12px 0;padding:15px;border:1px solid rgba(225,29,72,.2);border-radius:18px;background:linear-gradient(145deg,#fff7f8,#fdf2f8 55%,#fff);box-shadow:inset 2px 2px 7px rgba(255,255,255,.9),0 8px 20px rgba(136,19,55,.08)}
      .protest-vote-heading{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:13px}.protest-vote-heading div{display:grid;gap:4px}.protest-vote-heading b{font-size:12px;letter-spacing:.06em;color:#9f1239}.protest-vote-heading small{font-size:11px;color:#64748b}.protest-vote-heading>span{display:flex;align-items:center;gap:5px;color:#64748b;font-size:10px;font-weight:800}
      .protest-vote-buttons{display:grid;grid-template-columns:1fr 1fr;gap:10px}.protest-vote-buttons button{min-height:52px;border:1px solid transparent;border-radius:14px;display:flex;align-items:center;justify-content:center;gap:8px;font-size:12px;font-weight:900;cursor:pointer;box-shadow:5px 6px 12px rgba(15,23,42,.12),-2px -2px 6px rgba(255,255,255,.9);transition:transform .18s ease,box-shadow .18s ease}.protest-vote-buttons button:active{transform:translateY(2px);box-shadow:inset 3px 3px 7px rgba(15,23,42,.18)}.protest-vote-buttons button>span{font-size:17px}.protest-vote-buttons button b{padding:3px 7px;border-radius:20px;background:rgba(255,255,255,.65)}.vote-yes{color:#065f46;background:linear-gradient(145deg,#d1fae5,#6ee7b7)}.vote-no{color:#991b1b;background:linear-gradient(145deg,#fee2e2,#fda4af)}.protest-vote-buttons button.selected{outline:3px solid rgba(15,23,42,.14);transform:translateY(-1px)}
      .protest-vote-bar{height:9px;margin:13px 0 7px;overflow:hidden;border-radius:99px;background:#fecaca;box-shadow:inset 2px 2px 5px rgba(15,23,42,.12)}.protest-vote-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#10b981,#059669);transition:width .3s ease}.protest-vote-counts{display:flex;justify-content:space-between;gap:8px;font-size:10px;font-weight:800;color:#475569}.protest-legal-note{margin:11px 0 0;padding:9px 10px;border-radius:10px;background:rgba(255,255,255,.8);color:#475569;font-size:11px;line-height:1.6}
      .protest-legal-link{margin-top:10px;padding:9px 12px;border:1px solid rgba(30,64,175,.18);border-radius:11px;display:inline-flex;align-items:center;gap:7px;color:#1e40af;background:linear-gradient(145deg,#eff6ff,#dbeafe);font-size:10px;font-weight:900;letter-spacing:.03em;box-shadow:4px 5px 9px rgba(30,64,175,.12),-2px -2px 5px #fff;cursor:pointer}

      .post-actions .post-protest-action,.post-actions .post-share-action{min-height:42px;padding:8px 13px;display:inline-flex;align-items:center;justify-content:center;gap:8px;border:1px solid rgba(148,163,184,.35);border-radius:13px;font:inherit;font-size:12px;font-weight:900;letter-spacing:.045em;cursor:pointer;transition:transform .18s ease,box-shadow .18s ease,filter .18s ease}
      .post-actions .post-protest-action{color:#9f1239;background:linear-gradient(145deg,#fff1f2,#fecdd3);box-shadow:5px 6px 11px rgba(159,18,57,.16),-2px -2px 6px rgba(255,255,255,.9)}
      .post-actions .post-protest-action.is-active{color:#fff;background:linear-gradient(145deg,#e11d48,#9f1239);box-shadow:inset 3px 3px 7px rgba(80,7,30,.25),0 5px 12px rgba(159,18,57,.2)}
      .post-actions .post-share-action{color:#075985;background:linear-gradient(145deg,#effaff,#bae6fd);box-shadow:5px 6px 11px rgba(3,105,161,.15),-2px -2px 6px rgba(255,255,255,.9)}
      .post-actions .post-protest-action:hover,.post-actions .post-share-action:hover{transform:translateY(-2px);filter:brightness(1.02)}
      .post-actions .post-protest-action:active,.post-actions .post-share-action:active{transform:translateY(1px);box-shadow:inset 3px 3px 7px rgba(15,23,42,.16)}
      .post-actions .post-protest-action small{min-width:19px;height:19px;padding:0 5px;display:grid;place-items:center;border-radius:999px;background:rgba(255,255,255,.7);font-size:10px}
      @media(max-width:520px){.post-actions{gap:7px}.post-actions button{min-height:40px;padding:7px 9px;font-size:10px}.protest-vote-heading>span{display:none}.protest-vote-buttons{gap:7px}.protest-vote-buttons button{font-size:10px;padding:7px 4px}.protest-vote-counts{font-size:9px}}
    `}</style>
    {showIntroCover && <div className={`justice-intro-cover ${introCoverLeaving ? 'leaving' : ''}`} role="status" aria-label="Justice ULM loading"><div className="justice-intro-inner"><div className="justice-intro-emblem"><Scale size={54} strokeWidth={1.7}/></div><div className="justice-intro-title">Justice <b>ULM</b></div><div className="justice-intro-tagline">Your Voice · Your Rights · Your Justice</div><div className="justice-intro-loader"><i/></div></div></div>}
    <ContentEnforcementNotice userId={session?.user?.id || null} />

    <header className="topbar">
      <div className="brand" aria-label="Justice ULM home and library">
        <button type="button" className="brand-mark brand-library-button" onClick={() => { setLawLibraryOpen(true); setLawSearch(''); window.history.pushState({ justicePage: 'legal-library' }, '', '#legal-library'); window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); }} aria-label="Open Justice ULM Legal Library" title="Justice Library"><Scale size={23}/></button>
        <button type="button" className="brand-home-button" onClick={goHome} aria-label="Go to Justice ULM home page" title="Home"><span>Justice <b>ULM</b></span><small>Your Voice. Your Rights. Your Justice.</small></button>
      </div>
      <div className="top-actions">{session && <><button type="button" className="icon-btn search-trigger" aria-label="Search" title="সবকিছু সার্চ করুন" onClick={() => { setShowGlobalSearch(true); setGlobalSearchQuery(""); setGlobalSearchResults([]); setGlobalSearchError(""); }}><Search size={19}/><span>Search</span></button><div className="top-notification-wrap"><button type="button" className={"icon-btn notification-trigger "+(showNotificationsPage?"active":"")} aria-label={unreadSocialNotificationCount ? "Notifications, "+unreadSocialNotificationCount+" unread" : "Notifications"} title="Notifications" aria-expanded={showSocialNotifications} onClick={()=>{setShowSocialNotifications(false);setShowNotificationsPage(true);window.history.pushState({justicePage:"notifications"},"","#notifications")}}><Bell size={19}/>{unreadSocialNotificationCount>0&&<span className="top-notification-badge">{unreadSocialNotificationCount>99?"99+":unreadSocialNotificationCount}</span>}</button></div></>}<label className="language-switcher" style={{display:"inline-flex",alignItems:"center",gap:5,padding:"6px 9px",border:"1px solid var(--border,#d0d5dd)",borderRadius:10,background:"var(--surface,#fff)",color:"var(--text,#172033)",fontSize:12,fontWeight:750}}><span aria-hidden="true">🌐</span><select aria-label="Website language" value={preferredLanguage} onChange={e=>{const next=e.target.value as "bn"|"en";setPreferredLanguage(next);localStorage.setItem("justice-ulm-site-language",next)}} style={{maxWidth:86,border:0,outline:0,background:"transparent",color:"inherit",font:"inherit"}}><option value="bn">বাংলা</option><option value="en">English</option></select></label><button type="button" className="icon-btn settings-trigger" aria-label="Settings" title="Settings" onClick={() => setShowSettings(true)}><Settings size={19}/><span>Settings</span></button></div>
    </header>
    {showNotificationsPage && session && <div className="notifications-page-shell"><style>{".notifications-page-shell{position:fixed;inset:0;z-index:1200;overflow-y:auto;background:var(--page-bg,#f3f6fb);color:var(--text,#172033);padding:0 16px 36px}.notifications-page-inner{width:min(100%,920px);margin:0 auto;padding:18px 0 40px}.notifications-page-top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:18px}.notifications-page-back,.notifications-page-tool{border:1px solid var(--border,#dbe2ea);background:var(--surface,#fff);color:inherit;border-radius:12px;padding:10px 13px;display:inline-flex;align-items:center;gap:8px;font-weight:750;cursor:pointer}.notifications-page-heading{display:flex;align-items:center;gap:12px;margin:8px 0 18px}.notifications-page-heading h1{font-size:clamp(24px,4vw,34px);margin:0}.notifications-page-heading p{margin:4px 0 0;color:var(--muted,#64748b);font-size:13px}.notifications-page-summary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:16px}.notifications-page-stat{padding:15px;border:1px solid var(--border,#dbe2ea);border-radius:16px;background:var(--surface,#fff)}.notifications-page-stat b{display:block;font-size:24px}.notifications-page-stat span{color:var(--muted,#64748b);font-size:12px}.notifications-page-controls{display:grid;grid-template-columns:minmax(0,1fr) 180px;gap:10px;margin-bottom:12px}.notifications-page-search,.notifications-page-controls select{width:100%;min-width:0;border:1px solid var(--border,#dbe2ea);border-radius:12px;padding:12px;background:var(--surface,#fff);color:inherit;font:inherit}.notifications-page-tabs{display:flex;gap:8px;overflow-x:auto;padding:2px 0 12px}.notifications-page-tabs button{white-space:nowrap;border:1px solid var(--border,#dbe2ea);border-radius:999px;padding:8px 14px;background:var(--surface,#fff);color:inherit;font-weight:700}.notifications-page-tabs button.active{background:#172554;color:white;border-color:#172554}.notifications-page-list{display:grid;gap:10px}.notifications-page-item{display:grid;grid-template-columns:44px minmax(0,1fr);gap:12px;padding:15px;border:1px solid var(--border,#dbe2ea);border-radius:16px;background:var(--surface,#fff);min-width:0}.notifications-page-item.unread{border-color:#93c5fd}.notifications-page-avatar{width:44px;height:44px;border-radius:50%;overflow:hidden;background:#e2e8f0;display:grid;place-items:center;font-weight:800}.notifications-page-avatar img{width:100%;height:100%;object-fit:cover}.notifications-page-content{min-width:0}.notifications-page-message{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6;font-size:14px}.notifications-page-time{display:block;margin-top:5px;color:var(--muted,#64748b);font-size:11px}.notifications-page-actions{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px}.notifications-page-actions button{border:1px solid var(--border,#dbe2ea);border-radius:9px;background:var(--surface,#fff);color:inherit;padding:7px 10px;font-size:12px;font-weight:700}.notifications-page-actions button.primary{background:#1d4ed8;color:#fff;border-color:#1d4ed8}.notifications-page-empty{text-align:center;padding:44px 16px;border:1px dashed var(--border,#cbd5e1);border-radius:16px;background:var(--surface,#fff)}.notifications-page-bulk{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}@media(max-width:560px){.notifications-page-shell{padding:0 11px 28px}.notifications-page-controls{grid-template-columns:1fr}.notifications-page-item{padding:12px;gap:9px}.notifications-page-avatar{width:38px;height:38px}.notifications-page-summary{gap:8px}.notifications-page-stat{padding:12px}}"}</style>
      <div className="notifications-page-inner">
        <div className="notifications-page-top"><button type="button" className="notifications-page-back" onClick={()=>{setShowNotificationsPage(false);window.history.replaceState(null,'',window.location.pathname+window.location.search)}}>‹ Back</button><button type="button" className="notifications-page-tool" onClick={()=>void markAllSocialNotificationsRead()} disabled={!unreadSocialNotificationCount}>Mark all read</button></div>
        <div className="notifications-page-heading"><Bell size={28}/><div><h1>Notifications</h1><p>সব নোটিফিকেশন দেখুন এবং এখান থেকেই পরিচালনা করুন।</p></div></div>
        <div className="notifications-page-summary"><div className="notifications-page-stat"><b>{socialNotifications.length}</b><span>Loaded notifications</span></div><div className="notifications-page-stat"><b>{unreadSocialNotificationCount}</b><span>Unread notifications</span></div></div>
        <div className="notifications-page-controls"><input className="notifications-page-search" value={notificationSearch} onChange={e=>setNotificationSearch(e.target.value)} placeholder="নোটিফিকেশন খুঁজুন..."/><select value={notificationTypeFilter} onChange={e=>setNotificationTypeFilter(e.target.value)}><option value="all">সব ধরনের নোটিফিকেশন</option><option value="like">Likes / Reactions</option><option value="comment">Comments / Replies</option><option value="follow">Follows</option><option value="friend">Friend requests</option><option value="share">Shares</option></select></div>
        <nav className="notifications-page-tabs"><button type="button" className={notificationFilter==='all'?'active':''} onClick={()=>setNotificationFilter('all')}>All</button><button type="button" className={notificationFilter==='unread'?'active':''} onClick={()=>setNotificationFilter('unread')}>Unread ({unreadSocialNotificationCount})</button><button type="button" className={notificationFilter==='read'?'active':''} onClick={()=>setNotificationFilter('read')}>Read</button></nav>
        <div className="notifications-page-bulk"><button type="button" className="notifications-page-tool" onClick={()=>void markAllSocialNotificationsRead()} disabled={!unreadSocialNotificationCount}>Mark all read</button><button type="button" className="notifications-page-tool" onClick={()=>void clearAllSocialNotifications()} disabled={!socialNotifications.length}>Clear all</button></div>
        <div className="notifications-page-list">{socialNotifications.filter((item:any)=>notificationFilter==='unread'?!item.is_read:notificationFilter==='read'?item.is_read:true).filter((item:any)=>notificationTypeFilter==='all'?true:notificationTypeFilter==='like'?['like','reaction'].includes(String(item.notification_type)):notificationTypeFilter==='comment'?['comment','comment_reply'].includes(String(item.notification_type)):notificationTypeFilter==='follow'?String(item.notification_type)==='follow':notificationTypeFilter==='friend'?String(item.notification_type).startsWith('friend_request'):String(item.notification_type)==='share').filter((item:any)=>{const actor=socialNotificationActors[item.actor_id]||{};return (String(item.message||'')+' '+String(actor.display_name||'')+' '+String(actor.username||'')).toLowerCase().includes(notificationSearch.toLowerCase())}).map((item:any)=>{const actor=socialNotificationActors[item.actor_id]||{};return <article className={'notifications-page-item '+(!item.is_read?'unread':'')} key={item.id}><div className="notifications-page-avatar">{actor.avatar_url?<img src={actor.avatar_url} alt=""/>:(actor.display_name||actor.username||'U').slice(0,1).toUpperCase()}</div><div className="notifications-page-content"><div className="notifications-page-message"><b>{actor.display_name||actor.username||'Justice ULM member'}</b>{item.message?' '+item.message:' sent you a notification.'}</div><time className="notifications-page-time">{new Date(item.created_at).toLocaleString()}</time><div className="notifications-page-actions"><button type="button" className="primary" onClick={()=>void openSocialNotification(item)}>Open related content</button>{!item.is_read?<button type="button" onClick={()=>void markSocialNotificationRead(item.id)}>Mark read</button>:<button type="button" onClick={()=>{void supabase?.from('social_notifications').update({is_read:false}).eq('id',item.id).eq('user_id',session.user.id).then(({error})=>{if(error)setNotice(error.message);else{setSocialNotifications(current=>current.map(n=>n.id===item.id?{...n,is_read:false}:n));setUnreadSocialNotificationCount(n=>n+1)}})}}>Mark unread</button>}<button type="button" onClick={()=>void deleteSocialNotification(item.id)}>Delete</button></div></div></article>})}</div>
        {!socialNotifications.length && <div className="notifications-page-empty"><Bell size={30}/><p>এখনো কোনো নোটিফিকেশন নেই।</p></div>}
        <p className="notifications-page-time">সর্বশেষ ২০০টি নোটিফিকেশন দেখানো হচ্ছে। নতুন নোটিফিকেশন এলে তালিকা স্বয়ংক্রিয়ভাবে আপডেট হবে।</p>
      </div></div>}
    {session ? (!activeSocialSection ? <main className="layout">
      <aside className="left-panel">
        <div className="welcome compact-welcome"><div className="avatar big">{session && avatarUrl ? <img src={avatarUrl} alt="আপনার প্রোফাইল ছবি"/> : 'J'}</div></div>
        <nav className="primary-navigation" aria-label="Primary navigation">
          <a aria-label="News Feed" title="News Feed" className={activePrimaryNav === 'News Feed' ? 'active' : ''} href="#feed" onClick={e => { e.preventDefault(); clearActiveRoute(); setActivePrimaryNav('News Feed'); setPostCollection('feed'); window.setTimeout(() => document.getElementById('feed')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0) }}><span className="nav-icon"><Newspaper strokeWidth={2.2}/></span><span>News Feed</span></a>
          <a className={activePrimaryNav === 'Messages' ? 'active' : ''} aria-label={unreadMessageCount ? `Messages, ${unreadMessageCount} unread` : 'Messages'} title={unreadMessageCount ? `${unreadMessageCount} unread messages` : 'Messages'} href="#messages" onClick={e => { e.preventDefault(); handleSettingsMenuItem('Messages') }}><span className="nav-icon message-nav-icon"><MessageSquare strokeWidth={2.2}/>{unreadMessageCount > 0 && <span className="message-unread-badge" aria-live="polite">{unreadMessageCount > 99 ? '99+' : unreadMessageCount}</span>}</span><span>Messages</span></a>
                    <a className={activePrimaryNav === 'Creator Dashboard' ? 'active' : ''} aria-label="Dashboard" title="Dashboard" href="#creator-dashboard" onClick={e => { e.preventDefault(); handleSettingsMenuItem('Creator Dashboard') }}><span className="nav-icon"><LayoutDashboard strokeWidth={2.2}/></span><span>Dashboard</span></a>
          <a className={`profile-navigation-link ${activePrimaryNav === 'Profile' ? 'active' : ''}`} aria-label="Profile" title="Profile" href="#profile" onClick={e => { e.preventDefault(); setActivePrimaryNav('Profile'); setShowSettings(false); setShowProfileSettings(false); if (session?.user?.id) void openUserProfile(session.user.id); else setNotice('Please log in to view your profile.'); }}><span className="nav-icon"><UserRound strokeWidth={2.2}/></span><span>Profile</span></a>
          <a className={activePrimaryNav === 'Menu' ? 'active' : ''} aria-label="Menu" title="Menu" href="#menu" onClick={e => { e.preventDefault(); setActivePrimaryNav('Menu'); setShowMainMenu(true); }}><span className="nav-icon"><Menu strokeWidth={2.5}/></span><span>Menu</span></a>
        </nav>

        
      </aside>
      <section className="feed" id="feed">
        <section className="hero hero-premium" aria-label="Justice ULM welcome">
          <div className="hero-ambient hero-ambient-one" aria-hidden="true"/>
          <div className="hero-ambient hero-ambient-two" aria-hidden="true"/>
          <div className="hero-orbit hero-orbit-one" aria-hidden="true"/>
          <div className="hero-orbit hero-orbit-two" aria-hidden="true"/>
          <div className="hero-content">
            <span className="hero-kicker"><span className="hero-live-dot"/> A COMMUNITY FOR JUSTICE & IDEAS</span>
            <button type="button" className="eyebrow hero-home-link" aria-label="হোম পেজে ফিরে যান" onClick={goHome}>JUSTICE ULM</button>
            <h1>আপনার কথা বলুন।<br/><em>ন্যায়ের পাশে থাকুন।</em></h1>
            <p className="hero-description">একটি নিরাপদ ডিজিটাল কমিউনিটি, যেখানে আপনার কণ্ঠ, সৃজনশীলতা ও মতামত গুরুত্বপূর্ণ।</p>
            <div className="hero-feature-pills"><span><ShieldCheck size={14}/> নিরাপদ কমিউনিটি</span><span><UsersRound size={14}/> একসাথে এগিয়ে চলুন</span><span><Sparkles size={14}/> সৃজনশীলতার জায়গা</span></div>
            {isPlatformAdmin && <button type="button" className="admin-home-action" onClick={() => handleSettingsMenuItem('Admin Control')}><ShieldCheck size={19}/> Admin Control Panel <span aria-hidden="true">→</span></button>}
          </div>
          <div className="hero-visual" aria-hidden="true">
            <div className="hero-visual-glow"/>
            <div className="hero-orbit-core"><Scale size={58}/></div>
            <span className="hero-orbit-label hero-orbit-label-top">JUSTICE</span>
            <span className="hero-orbit-label hero-orbit-label-bottom">UNITY · VOICE · TRUST</span>
            <span className="hero-spark hero-spark-one"/><span className="hero-spark hero-spark-two"/><span className="hero-spark hero-spark-three"/>
          </div>
          <span className="hero-bottom-mark" aria-hidden="true">JUSTICE ULM <i/> DIGITAL COMMUNITY</span>
        </section>
        {!isSupabaseConfigured && <div className="notice warning">Supabase সংযোগের তথ্য সেট করা হয়নি। `.env.example` কপি করে `.env.local` তৈরি করুন এবং আপনার Publishable Key বসান।</div>}
        {notice && <div className="notice">{notice}</div>}

        {session && isDeactivated && <div className="notice warning">অ্যাকাউন্ট নিষ্ক্রিয় আছে। <button type="button" className="text-btn" onClick={reactivateAccount}>আবার চালু করুন</button></div>}
        {session && !isDeactivated && <form className="composer composer-3d" onSubmit={createPost}>
          <div className="composer-profile">{avatarUrl ? <img src={avatarUrl} alt="আপনার প্রোফাইল ছবি"/> : <span>{(displayName || session.user.email || 'J')[0].toUpperCase()}</span>}</div>
          <div className="composer-body">
            <textarea className="composer-textarea" placeholder="এখানে আপনার স্ট্যাটাস লিখুন..." aria-label="আপনার স্ট্যাটাস" value={content} onChange={e=>setContent(e.target.value)} />
            <CodePostComposer value={codeProject} onChange={setCodeProject} />
            {selectedAttachment && <div className="selected-file-card selected-file-ready"><span className="file-ready-icon"><FileText size={18}/></span><span><b>ফাইল যুক্ত হয়েছে</b><small>আপনার স্ট্যাটাস লিখে পোস্ট করুন</small></span><button type="button" aria-label="Remove attachment" onClick={()=>setSelectedAttachment(null)}><X size={17}/></button></div>}
            <div className="composer-toolbar composer-toolbar-inline">
              <label className="composer-tool attach-3d"><Paperclip size={17}/><span>ফাইল যোগ</span><input type="file" accept="*/*" hidden onChange={e=>setSelectedAttachment(e.target.files?.[0] || null)}/></label>
              <button className="primary publish-3d" type="submit" disabled={busy || (!content.trim() && !selectedAttachment && !codeProject?.code.trim())}>{busy ? <><span className="publish-spinner"/> প্রকাশ হচ্ছে</> : <><UploadCloud size={17}/> পোস্ট করুন</>}</button>
              <label className="composer-field"><span>উৎস</span><select value={declaredSource} onChange={e=>setDeclaredSource(e.target.value)} aria-label="কনটেন্টের উৎস"><option value="original">নিজের তৈরি</option><option value="facebook">Facebook</option><option value="youtube">YouTube</option><option value="tiktok">TikTok</option><option value="instagram">Instagram</option><option value="other">অন্যান্য</option></select></label>
              <label className="composer-field"><span>Post audience</span><select value={defaultVisibility} onChange={e=>setDefaultVisibility(e.target.value as 'public'|'followers'|'private')} aria-label="Post audience"><option value="public">Public Post</option><option value="followers">Friends</option><option value="private">Only me</option></select></label>
            </div>
          </div>
        </form>}
        <div className="section-title feed-title"><h2>সর্বশেষ পোস্ট</h2><span>{session?'সাম্প্রতিক ৫০টি পোস্ট':'সাইন ইন করলে ফিড দেখতে পারবেন'}</span></div>
        {session && !isDeactivated && <div className="post-collection-tabs"><button type="button" className={postCollection==='feed'?'active':''} onClick={()=>setPostCollection('feed')}>All content</button><button type="button" className={activeSocialSection==='Reels'?'active':''} onClick={()=>{setPostCollection('feed');handleSettingsMenuItem('Reels')}}><Clapperboard size={14}/> Reels</button><button type="button" className={postCollection==='archive'?'active':''} onClick={()=>setPostCollection('archive')}><Archive size={14}/> Archive</button><button type="button" className={postCollection==='trash'?'active':''} onClick={()=>setPostCollection('trash')}><Trash2 size={14}/> Trash</button></div>}
        {postCollection==='trash' && <p className="trash-retention-note">Items in your trash are deleted after 30 days.</p>}
        <style>{`.mobile-sidebar-ad{display:none}@media(max-width:1000px){.mobile-sidebar-ad{display:block}}`}</style>
        {session && !isDeactivated && postCollection === 'feed' && <Suspense fallback={null}><SponsoredAdSlot userId={session.user.id} placement="feed"/></Suspense>}
        {session && !isDeactivated && postCollection === 'feed' && <div className="mobile-sidebar-ad"><Suspense fallback={null}><SponsoredAdSlot userId={session.user.id} placement="sidebar"/></Suspense></div>}
        {session && !isDeactivated && <div className="post-grid">{posts.map((post,index)=><Fragment key={post.id}><article className="post" id={`post-${post.id}`}><div className="post-head"><button type="button" className="profile-open-avatar" onClick={() => openUserProfile(post.user_id)} aria-label="প্রোফাইল দেখুন" title="প্রোফাইল দেখুন"><div className="avatar">{post.profiles?.avatar_url ? <img src={post.profiles.avatar_url} alt={`${post.profiles.display_name || post.profiles.username || 'ব্যবহারকারী'}-এর প্রোফাইল ছবি`} loading="lazy"/> : (post.profiles?.display_name || post.profiles?.username || 'J')[0].toUpperCase()}</div></button><div><div className="post-author-line"><button type="button" className="post-author-profile-link" onClick={() => openUserProfile(post.user_id)}>{post.profiles?.display_name || post.profiles?.username || 'Justice Member'}</button>{post.user_id !== session.user.id && <button type="button" className={followedUserIds.includes(post.user_id) ? "post-follow-btn is-following" : "post-follow-btn"} disabled={followBusyIds.includes(post.user_id)} onClick={()=>void toggleFollowUser(post.user_id)}>{followBusyIds.includes(post.user_id) ? "..." : followedUserIds.includes(post.user_id) ? "Following" : "+ Follow"}</button>}</div><small>{new Date(post.created_at).toLocaleString((preferredRegion === 'IN' ? 'en-IN' : 'en-US'))}</small><span className={`post-visibility-label visibility-${post.visibility || 'public'}`}>{post.visibility === 'private' ? '🔒 শুধু আমি' : post.visibility === 'followers' ? '👥 শুধু অনুসারী' : '🌐 পাবলিক'}</span></div><details className="post-options"><summary aria-label="Post options"><MoreVertical size={19}/></summary><div className="post-options-menu">{post.user_id !== session.user.id && <button type="button" className="post-report-menu-item" onClick={e=>{(e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');reportPost(post)}}><ShieldCheck size={16}/> {preferredLanguage==='bn'?'পোস্ট রিপোর্ট করুন':'Report post'}</button>}{post.user_id === session.user.id && (postCollection==='trash' ? <><button type="button" onClick={()=>movePost(post,'restore')}><RotateCcw size={15}/> Restore</button><button type="button" className="danger" onClick={()=>permanentlyDeletePost(post)}><Trash2 size={15}/> Delete permanently</button></> : <><button type="button" onClick={()=>toggleAiContent(post)}><Sparkles size={15}/> {post.is_ai_content?'Remove AI Content label':'AI Content'}</button>{post.media_url && post.media_type==='image' && <button type="button" onClick={()=>tagPhoto(post)}><Tag size={15}/> Tag Photo</button>}{privacyEditorPostId===post.id ? <div className="post-privacy-editor"><div className="post-privacy-editor-title"><LockKeyhole size={15}/> Edit privacy</div><div className="post-privacy-choice-list"><button type="button" className={post.visibility==='public'?'privacy-choice-btn selected':'privacy-choice-btn'} aria-pressed={post.visibility==='public'} disabled={busy} onClick={async()=>{await updatePostVisibility(post,'public');setPrivacyEditorPostId(null)}}>🌐 পাবলিক</button><button type="button" className={post.visibility==='followers'?'privacy-choice-btn selected':'privacy-choice-btn'} aria-pressed={post.visibility==='followers'} disabled={busy} onClick={async()=>{await updatePostVisibility(post,'followers');setPrivacyEditorPostId(null)}}>👥 ফলোয়ার</button><button type="button" className={post.visibility==='private'?'privacy-choice-btn selected':'privacy-choice-btn'} aria-pressed={post.visibility==='private'} disabled={busy} onClick={async()=>{await updatePostVisibility(post,'private');setPrivacyEditorPostId(null)}}>🔒 Only me</button></div><button type="button" className="privacy-cancel-btn" onClick={()=>setPrivacyEditorPostId(null)}>বন্ধ করুন</button></div> : <button type="button" onClick={()=>setPrivacyEditorPostId(post.id)}><LockKeyhole size={15}/> Edit privacy</button>}<button type="button" onClick={()=>createAdFromPost(post)}><Megaphone size={15}/> Create ad</button>{postCollection==='archive' ? <button type="button" onClick={()=>movePost(post,'restore')}><RotateCcw size={15}/> Remove from archive</button> : <button type="button" onClick={()=>movePost(post,'archive')}><Archive size={15}/> Move to archive</button>}<button type="button" className="danger" onClick={()=>movePost(post,'trash')}><Trash2 size={15}/> Move to trash</button><button type="button" onClick={()=>editPost(post)}><Pencil size={15}/> Edit post</button></>)}<button type="button" onClick={async()=>{if(!supabase)return;const {data,error}=await supabase.functions.invoke('social-modules-api',{body:{action:'save_post',post_id:post.id}});setNotice(error||!data?.success?(data?.error||error?.message||'পোস্ট সংরক্ষণ করা যায়নি।'):'পোস্টটি Saved-এ সংরক্ষিত হয়েছে।')}}><Bookmark size={15}/> Save post</button><button type="button" onClick={()=>copyPostLink(post)}><Copy size={15}/> Copy link</button></div></details></div>{decodeCodePost(post.content) ? <CodePostCard content={post.content}/> : isLegacyHtmlPost(post.content) ? <LegacyHtmlPostCard content={post.content}/> : <p className="post-content">{post.content}</p>}{post.shared_post && <section className="shared-original-post" aria-label="মূল শেয়ার করা পোস্ট"><div className="shared-original-head"><button type="button" className="shared-original-avatar" onClick={()=>openUserProfile(post.shared_post!.user_id)}>{post.shared_post.profiles?.avatar_url ? <img src={post.shared_post.profiles.avatar_url} alt=""/> : (post.shared_post.profiles?.display_name || post.shared_post.profiles?.username || 'J')[0].toUpperCase()}</button><div><button type="button" className="shared-original-author" onClick={()=>openUserProfile(post.shared_post!.user_id)}>{post.shared_post.profiles?.display_name || post.shared_post.profiles?.username || 'Justice Member'}</button><small>@{post.shared_post.profiles?.username || post.shared_post.user_id.slice(0,8)} · মূল পোস্ট · {new Date(post.shared_post.created_at).toLocaleString(preferredRegion === 'IN' ? 'en-IN' : 'en-US')}</small></div></div>{decodeCodePost(post.shared_post.content) ? <CodePostCard content={post.shared_post.content}/> : isLegacyHtmlPost(post.shared_post.content) ? <LegacyHtmlPostCard content={post.shared_post.content}/> : post.shared_post.content && <p className="post-content">{post.shared_post.content}</p>}{post.shared_post.media_url && (post.shared_post.media_type === 'video' ? <TrackedVideo postId={post.shared_post.id} userId={session.user.id} className="shared-original-video" src={post.shared_post.media_url}/> : post.shared_post.media_type === 'audio' ? <audio className="post-audio" src={post.shared_post.media_url} controls preload="metadata"/> : post.shared_post.media_type === 'image' ? <img className="post-image" src={post.shared_post.media_url} alt="মূল পোস্টের ছবি" loading="lazy"/> : <a className="post-file-card" href={post.shared_post.media_url} target="_blank" rel="noopener noreferrer"><FileText size={18}/> মূল পোস্টের ফাইল খুলুন</a>)}</section>}{post.is_ai_content && <small className="ai-content-tag"><Sparkles size={13}/> AI Content</small>}{post.media_url && (post.media_type === 'video' ? <><TrackedVideo postId={post.id} userId={session.user.id} className="post-video-media" src={post.media_url}/><Suspense fallback={null}><SponsoredAdSlot userId={session.user.id} placement="video" creatorId={post.user_id}/></Suspense></> : post.media_type === 'audio' ? <audio className="post-audio" src={post.media_url} controls preload="metadata"/> : post.media_type === 'file' ? (post.file_scan?.mime_type === 'application/pdf' || /\.pdf(?:$|\?)/i.test(post.media_url) ? <div className="post-document-preview"><iframe src={post.media_url + '#view=FitH'} title="PDF document preview" loading="lazy"/><a href={post.media_url} target="_blank" rel="noopener noreferrer"><Download size={16}/> PDF খুলুন / ডাউনলোড</a></div> : <a className="post-file-card" href={post.media_url} target="_blank" rel="noopener noreferrer"><span className="post-file-icon"><FileText size={22}/></span><span className="post-file-meta"><b>{decodeURIComponent(post.media_url.split('/').pop()?.replace(/^[0-9a-f-]{36}-/i,'') || 'Open attachment')}</b><small>ডকুমেন্ট সম্পূর্ণ খুলুন অথবা ডাউনলোড করুন</small></span><Download size={19}/></a>) : <img className="post-image" src={post.media_url} alt="Post attachment" loading="lazy"/>)}{post.tagged_profiles?.length ? <small className="post-tagged-users">Tagged: {post.tagged_profiles.map(profile=>profile.display_name || profile.username || 'Member').join(', ')}</small> : null}<PostViewTracker postId={post.id} viewerId={session.user.id} ownerId={post.user_id} onRecorded={()=>setPosts(current=>current.map(item=>item.id===post.id?{...item,view_count:(item.view_count||0)+1}:item))}/><div className="post-reaction-area"><div className="post-metrics-grid"><div className="post-metric-card post-views-metric"><Eye size={18}/><span><b>{(post.view_count || 0).toLocaleString("bn-BD")}</b><small>মানুষ দেখেছেন</small></span></div><button type="button" className="post-metric-card post-total-reactions" aria-expanded={reactionDetailsPostId===post.id} onClick={()=>setReactionDetailsPostId(current=>current===post.id?null:post.id)}><Heart size={18}/><span><b>{(post.likes || []).length.toLocaleString("bn-BD")}</b><small>মোট রিঅ্যাকশন · বিস্তারিত দেখতে চাপ দিন</small><span className="post-reaction-emoji-stack" aria-label="সব রিঅ্যাকশন">{POST_REACTIONS.filter(reaction => (post.likes || []).some(item => item.reaction_type === reaction.key)).map(reaction => <span key={reaction.key} title={reaction.label}>{reaction.emoji}</span>)}</span></span></button><button type="button" className={protestPanelPostId===post.id?"post-metric-card post-protest-metric is-active":"post-metric-card post-protest-metric"} aria-expanded={protestPanelPostId===post.id} onClick={()=>setProtestPanelPostId(current=>current===post.id?null:post.id)}><Megaphone size={18}/><span><b>PROTEST</b><small>প্রতিবাদ জানান</small></span></button></div>{reactionDetailsPostId===post.id && <div className="post-reaction-details" role="region" aria-label="রিঅ্যাকশনের বিস্তারিত"><div className="post-reaction-filter-list"><button type="button" className={!reactionDetailsFilter?"active":""} onClick={()=>setReactionDetailsFilter(null)}>সব রিঅ্যাকশন · {(post.likes||[]).length.toLocaleString("bn-BD")}</button>{POST_REACTIONS.filter(reaction=>(post.likes||[]).some(item=>item.reaction_type===reaction.key)).map(reaction=><button type="button" key={reaction.key} className={reactionDetailsFilter===reaction.key?"active":""} onClick={()=>setReactionDetailsFilter(reaction.key)}>{reaction.emoji} {((post.likes||[]).filter(item=>item.reaction_type===reaction.key).length).toLocaleString("bn-BD")}</button>)}</div>{POST_REACTIONS.filter(reaction=>(post.likes||[]).some(item=>item.reaction_type===reaction.key)&&(reactionDetailsFilter===null||reactionDetailsFilter===reaction.key)).map(reaction=>{const members=(post.likes||[]).filter(item=>item.reaction_type===reaction.key);return <section className="post-reaction-detail-row" key={reaction.key}><div className="post-reaction-detail-heading"><span>{reaction.emoji} {reaction.label}</span><b>{members.length.toLocaleString("bn-BD")} জন</b></div><div className="post-reaction-member-list">{members.map(member=><span className="post-reaction-member" key={member.user_id}>{member.profiles?.display_name||member.profiles?.username||"Justice ULM সদস্য"}</span>)}</div></section>})}{!(post.likes||[]).length&&<small>এখনো কোনো রিঅ্যাকশন আসেনি।</small>}</div>}{reactionPickerPostId===post.id && <div className="reaction-picker" role="group" aria-label="২০টি রিঅ্যাকশন">{POST_REACTIONS.map(reaction => <button type="button" key={reaction.key} title={reaction.label} aria-label={reaction.label} className={(post.likes || []).some(item => item.user_id===session?.user.id && item.reaction_type===reaction.key) ? 'reaction-option selected' : 'reaction-option'} onClick={()=>selectPostReaction(post,reaction.key)}><span>{reaction.emoji}</span><small>{reaction.label}</small></button>)}</div>}<div className="post-actions"><button type="button" className="reaction-trigger" aria-label="Like. Press and hold to choose a reaction" aria-expanded={reactionPickerPostId===post.id} onPointerDown={event=>{if(event.pointerType==='mouse'&&event.button!==0)return;beginReactionPress(post.id)}} onPointerUp={endReactionPress} onPointerLeave={endReactionPress} onPointerCancel={()=>{endReactionPress();reactionLongPressTriggered.current=false}} onContextMenu={event=>event.preventDefault()} onClick={()=>activateLike(post)}><span>{POST_REACTIONS.find(reaction => reaction.key===(post.likes || []).find(item=>item.user_id===session?.user.id)?.reaction_type)?.emoji || '👍'}</span><span>LIKE</span></button><button type="button" className={commentPanelPostId===post.id?'post-comment-action is-active':'post-comment-action'} aria-expanded={commentPanelPostId===post.id} onClick={()=>{setCommentPanelPostId(current=>current===post.id?null:post.id);window.setTimeout(()=>document.getElementById("comments-"+post.id)?.scrollIntoView({behavior:"smooth",block:"center"}),120)}}><MessageCircle size={17}/><span>COMMENT</span><small>{post.comments?.length || 0}</small></button><button type="button" className="post-share-action" aria-expanded={shareMenuPostId===post.id} onClick={()=>setShareMenuPostId(current=>current===post.id?null:post.id)}><Share2 size={17}/><span>SHARE</span></button></div></div>{shareMenuPostId===post.id && <div className="post-share-menu" role="menu" aria-label="পোস্ট শেয়ার করুন"><b>Share this post</b>{(post.shared_post?.user_id || post.user_id) !== session.user.id && <button type="button" disabled={shareBusyPostId===post.id} onClick={()=>void sharePostToProfile(post)}>{shareBusyPostId===post.id ? 'Sharing…' : '👤 Share to my profile'}</button>}<button type="button" onClick={()=>{void copyPostLink(post);setShareMenuPostId(null)}}>🔗 লিংক কপি করুন</button><a href={"https://wa.me/?text="+encodeURIComponent("Justice ULM: "+window.location.origin+window.location.pathname+"?post="+post.id)} target="_blank" rel="noopener noreferrer">WhatsApp</a><a href={"https://www.facebook.com/sharer/sharer.php?u="+encodeURIComponent(window.location.origin+window.location.pathname+"?post="+post.id)} target="_blank" rel="noopener noreferrer">Facebook</a><a href={"https://t.me/share/url?url="+encodeURIComponent(window.location.origin+window.location.pathname+"?post="+post.id)} target="_blank" rel="noopener noreferrer">Telegram</a><a href={"https://twitter.com/intent/tweet?url="+encodeURIComponent(window.location.origin+window.location.pathname+"?post="+post.id)} target="_blank" rel="noopener noreferrer">X</a><button type="button" onClick={()=>{void sharePost(post);setShareMenuPostId(null)}}>অন্যান্য অ্যাপ…</button></div>}{protestPanelPostId===post.id && <section className="protest-vote-panel" aria-label="Protest voting"><div className="protest-vote-heading"><div><b>COMMUNITY PROTEST VOTING</b><small>আপনার মতামত দিন। প্রতি অ্যাকাউন্টে একটি ভোট। কমেন্ট ও রিপ্লাই আলাদা সেকশনে রয়েছে।</small></div><span><Scale size={18}/> JUSTICE ULM</span></div><div className="protest-vote-buttons"><button type="button" className={post.protest_votes?.my_vote==='yes'?'vote-yes selected':'vote-yes'} aria-pressed={post.protest_votes?.my_vote==='yes'} onClick={()=>void castProtestVote(post,'yes')}><span>✓</span> YES VOTE <b>{post.protest_votes?.yes_count || 0}</b></button><button type="button" className={post.protest_votes?.my_vote==='no'?'vote-no selected':'vote-no'} aria-pressed={post.protest_votes?.my_vote==='no'} onClick={()=>void castProtestVote(post,'no')}><span>✕</span> NO VOTE <b>{post.protest_votes?.no_count || 0}</b></button></div><div className="protest-vote-bar"><i style={{width:((post.protest_votes?.yes_count || 0)+(post.protest_votes?.no_count || 0))?((post.protest_votes?.yes_count || 0)/((post.protest_votes?.yes_count || 0)+(post.protest_votes?.no_count || 0))*100)+'%':'0%'}}/></div><div className="protest-vote-counts"><span>YES: {post.protest_votes?.yes_count || 0}</span><span>NO: {post.protest_votes?.no_count || 0}</span><span>TOTAL: {(post.protest_votes?.yes_count || 0)+(post.protest_votes?.no_count || 0)}</span></div><p className="protest-legal-note">এই ভোট কেবল কমিউনিটির মতামত। এটি কোনো আইনি রায়, সরকারি অভিযোগ বা আদালতের কার্যক্রম নয়। অভিযোগের সত্যতা যাচাই না হওয়া পর্যন্ত কাউকে অপরাধী হিসেবে উপস্থাপন করবেন না। আনুষ্ঠানিক আইনি সহায়তার জন্য নিচের Legal Library ও Complaint Center ব্যবহার করুন।</p><button type="button" className="protest-legal-link" onClick={()=>{setProtestPanelPostId(null);setLawLibraryOpen(true);window.scrollTo({top:0,behavior:"smooth"})}}><Scale size={15}/> OPEN LEGAL LIBRARY & COMPLAINT CENTER</button></section>}{commentPanelPostId===post.id && <section className="post-comments-panel" aria-label="Post comments and replies"><div className="protest-discussion" id={'comments-'+post.id}><div className="protest-discussion-heading"><div><b><MessageCircle size={16}/> POST COMMENTS</b><small>{post.comments?.length || 0} মন্তব্য ও রিপ্লাই</small></div></div><form className="comment-form protest-comment-composer" onSubmit={e=>submitComment(e,post)}><input aria-label="প্রতিবাদের মতামত লিখুন" placeholder="এই প্রতিবাদ সম্পর্কে আপনার মতামত লিখুন…" maxLength={3000} value={commentDrafts[post.id] || ''} onChange={e=>setCommentDrafts(current=>({...current,[post.id]:e.target.value}))} disabled={commentBusyPostId===post.id}/><button className="primary" type="submit" disabled={!commentDrafts[post.id]?.trim() || commentBusyPostId===post.id}>{commentBusyPostId===post.id?'পাঠানো হচ্ছে…':'মতামত প্রকাশ'}</button></form>{(post.comments || []).filter(comment => !comment.parent_comment_id).map(comment => <div className="comment-thread" key={comment.id}><div className="comment-item"><div className="comment-avatar">{comment.profiles?.avatar_url ? <img src={comment.profiles.avatar_url} alt="" loading="lazy"/> : (comment.profiles?.display_name || comment.profiles?.username || 'J')[0].toUpperCase()}</div><div className="comment-body"><b>{comment.profiles?.display_name || comment.profiles?.username || 'Justice Member'}</b><p>{comment.body}</p><small>{new Date(comment.created_at).toLocaleString((preferredRegion === 'IN' ? 'en-IN' : 'en-US'))}</small><button type="button" className="comment-reply-btn" onClick={()=>setReplyingToCommentId(current=>current===comment.id?null:comment.id)}>↩ রিপ্লাই</button></div></div>{(post.comments || []).filter(reply => reply.parent_comment_id===comment.id).map(reply => <div className="comment-item comment-reply-item" key={reply.id}><div className="comment-avatar">{reply.profiles?.avatar_url ? <img src={reply.profiles.avatar_url} alt="" loading="lazy"/> : (reply.profiles?.display_name || reply.profiles?.username || 'J')[0].toUpperCase()}</div><div className="comment-body"><b>{reply.profiles?.display_name || reply.profiles?.username || 'Justice Member'}</b><p>{reply.body}</p><small>{new Date(reply.created_at).toLocaleString((preferredRegion === 'IN' ? 'en-IN' : 'en-US'))}</small></div></div>)}{replyingToCommentId===comment.id && <form className="comment-form comment-reply-form" onSubmit={e=>submitCommentReply(e,post,comment)}><input aria-label="রিপ্লাই লিখুন" placeholder="এই কমেন্টে রিপ্লাই লিখুন…" maxLength={3000} value={replyDrafts[comment.id] || ''} onChange={e=>setReplyDrafts(current=>({...current,[comment.id]:e.target.value}))} disabled={replyBusyId===comment.id}/><button className="primary" type="submit" disabled={!replyDrafts[comment.id]?.trim() || replyBusyId===comment.id}>{replyBusyId===comment.id?'পাঠানো হচ্ছে…':'রিপ্লাই'}</button></form>}</div>)}</div></section>}</article>{postCollection==='feed' && index===2 && <OnlineMembersRail supabase={supabase} currentUserId={session.user.id} onlineUserIds={onlineUserIds} onOpenProfile={openUserProfile}/>}</Fragment>)}</div>}
        {session && !isDeactivated && posts.length===0 && <div className="empty">{postCollection==='archive'?'Archive-এ কোনো পোস্ট নেই।':postCollection==='trash'?'Trash খালি।':'এখনো কোনো পোস্ট নেই। প্রথম পোস্টটি আপনিই করুন।'}</div>}
        {lawLibraryOpen && <Suspense fallback={<JusticeLoading label="Loading"/>}><JusticeLegalLibrary open={true} onBack={() => { setLawLibraryOpen(false); window.history.replaceState(null, '', window.location.pathname + window.location.search); }} supabase={supabase}/></Suspense>}
        
      </section>
      <aside className="right-panel" aria-label="Sponsored sidebar">
        <div className="side-card" style={{display:"grid",gap:10,position:"sticky",top:92}}>
          <span style={{fontSize:10,fontWeight:900,letterSpacing:".08em",color:"#64748b"}}>SPONSORED</span>
          <Suspense fallback={null}><SponsoredAdSlot userId={session.user.id} placement="sidebar"/></Suspense>
        </div>
      </aside>
    </main> : null) : <main className="auth-gate"><div className="auth-gate-card"><div className="brand-mark"><Scale size={32}/></div><span className="eyebrow">JUSTICE ULM SOCIAL NETWORK</span><h1>Welcome to Justice ULM</h1><p>Log in to access all platform features, posts, and communities.</p><p style={{margin:"14px 0 0",fontSize:14}}><a href="/articles/" style={{color:"#175a80",fontWeight:800,textDecoration:"none"}}><Newspaper size={16} style={{display:"inline",verticalAlign:"-3px",marginRight:6}}/>Read public Articles &amp; Guides</a></p><div className="auth-gate-actions"><button type="button" className="auth-gate-btn auth-gate-login" onClick={() => { setAuthMode('login'); setShowSettings(true); }}><LogIn size={19}/> <span>Log in</span><span className="auth-gate-arrow">→</span></button><button type="button" className="auth-gate-btn auth-gate-signup" onClick={() => { setAuthMode('signup'); setShowSettings(true); }}><UserRound size={19}/> <span>Create a new account</span><span className="auth-gate-arrow">→</span></button></div><small className="auth-gate-footnote"><LockKeyhole size={13}/> Your account security is our priority.</small></div></main>}
    {showMainMenu && <div className="modal-backdrop" onClick={() => setShowMainMenu(false)}><section className="settings-modal justice-main-menu-modal" role="dialog" aria-modal="true" aria-labelledby="main-menu-title" onClick={e => e.stopPropagation()}><div className="settings-heading"><div><span className="eyebrow-dark">JUSTICE ULM ACCOUNT</span><h2 id="main-menu-title"><Menu size={20}/> Menu</h2></div><button className="close-btn" onClick={() => setShowMainMenu(false)} aria-label="Close"><X size={20}/></button></div><div className="justice-menu-grid">{MENU_ITEMS.map((label,index)=>{const Icon=MENU_ICONS[index];return <button key={label} type="button" onClick={()=>{setShowMainMenu(false);handleSettingsMenuItem(label)}} style={{position:"relative",minWidth:0,minHeight:104,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:8,padding:"12px 6px",border:"1px solid #dbe4ef",borderRadius:18,background:"linear-gradient(145deg,#ffffff 0%,#f0f5fb 58%,#dce7f4 100%)",boxShadow:"0 3px 0 #b5c4d5,0 8px 15px rgba(20,40,65,.14),inset 0 1px 0 #fff",color:"#263c55",fontWeight:800,fontSize:12,textAlign:"center",cursor:"pointer",transition:"transform .18s,box-shadow .18s"}} onPointerDown={e=>{e.currentTarget.style.transform="translateY(2px)"}} onPointerUp={e=>{e.currentTarget.style.transform="translateY(0)"}}><span style={{width:46,height:46,display:"grid",placeItems:"center",borderRadius:15,background:"linear-gradient(145deg,#fff,#e3edf8)",boxShadow:"0 3px 9px rgba(20,50,80,.16)",color:"#28647a"}}><Icon size={23}/></span><span style={{lineHeight:1.25}}>{label}</span><b style={{position:"absolute",right:10,top:7,color:"#91a2b5",fontSize:22}}>›</b></button>})}</div></section></div>}
    {showSettings && <div className="modal-backdrop" onClick={() => setShowSettings(false)}><section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={e => e.stopPropagation()}>
      <div className="settings-heading"><div><span className="eyebrow-dark">JUSTICE ULM ACCOUNT</span><h2 id="settings-title"><Settings size={20}/> Account settings</h2></div><button className="close-btn" onClick={() => setShowSettings(false)} aria-label="Close"><X size={20}/></button></div>
      {session ? <><button type="button" className="settings-menu-btn profile-settings-entry" onClick={() => { setShowSettings(false); setShowProfileSettings(true); }}><span className="settings-menu-icon"><UserRound size={18}/></span><span>Profile settings</span></button><button type="button" className="settings-menu-btn profile-settings-entry" onClick={() => { setShowSettings(false); setShowProfileManagementCenter(true); }}><span className="settings-menu-icon"><UserRoundCog size={18}/></span><span>Profile & account management</span><span className="settings-menu-arrow">→</span></button></> : <>
        <div className="auth-brand-panel">
          <div className="auth-brand-symbol"><Scale size={38}/></div>
          <span className="auth-brand-kicker">JUSTICE ULM · SOCIAL NETWORK</span>
          <h2>Your Voice. Your Rights.</h2>
          <p>Join a safe and responsible community. Share your views, connect with people, and stand for justice.</p>
          <div className="auth-brand-points"><span><ShieldCheck size={16}/> Responsible community</span><span><LockKeyhole size={16}/> Secure account</span></div>
        </div>
        <div className="auth-card settings-auth-card">
          <span className="auth-form-kicker">{authMode === 'login' ? 'WELCOME BACK' : 'JOIN OUR COMMUNITY'}</span>
          <div className="section-title"><h2>{authMode === 'login' ? 'Log in to your account' : 'Create a new account'}</h2></div>
          <p className="auth-form-description">{authMode === 'login' ? 'Enter your email and password to access Justice ULM.' : 'Use your Gmail address and create a separate Justice ULM password. You do not need to sign in to Google.'}</p>
          <form onSubmit={authenticate}>
            <label className="auth-field"><span>{authMode === 'signup' ? 'Gmail / Email address' : 'Email address'}</span><input type="email" autoComplete="email" required placeholder="name@gmail.com" value={email} onChange={e=>setEmail(e.target.value)}/></label>
            <label className="auth-field"><span>{authMode === 'signup' ? 'Create a Justice ULM password' : 'Password'}</span><input type="password" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} required minLength={6} placeholder="Choose a password (6+ characters)" value={password} onChange={e=>setPassword(e.target.value)}/></label>
            <button className="primary auth-submit-btn" disabled={!isSupabaseConfigured || busy}>{busy?'Please wait…':authMode==='login'?'Log in':'Create account'} <span>→</span></button>
          </form>
          <div className="auth-or-divider"><span>OR CONTINUE WITH</span></div>
          <button type="button" className="google-auth-btn" onClick={signInWithGoogle} disabled={!isSupabaseConfigured || busy}>
            <span>{authMode === 'signup' ? 'Sign up with Google' : 'Continue with Google'}</span>
          </button>
          {authMode === 'login' && <button type="button" className="forgot-password-link" onClick={() => requestPasswordReset()} disabled={busy}>Forgot password?</button>}
          {!isSupabaseConfigured && <p className="auth-inline-notice">Server connection is not ready. Please try again later.</p>}
          {notice && <p className="notice">{notice}</p>}
          <div className="auth-switch">{authMode==='login'?'New here?':'Already have an account?'} <button type="button" onClick={()=>{setNotice('');setAuthMode(authMode==='login'?'signup':'login')}}>{authMode==='login'?'Create an account':'Log in'}</button></div>
          <div className="auth-legal-note"><LockKeyhole size={13}/> Keep your login information secure.</div>
        </div>
      </>}

      {session && <div className="account-settings-extra"><Suspense fallback={<JusticeLoading label="Loading"/>}><AccountSettingsCenter userId={session.user.id} isAdmin={isPlatformAdmin} initialSettings={session.user.user_metadata?.justice_ulm_account_settings || {}} initialMetadata={session.user.user_metadata || {}} onOpenProfileSettings={() => { setActiveProfileSettingsTab('Profile'); setShowSettings(false); setShowProfileSettings(true); }} onNotice={setNotice} /></Suspense></div>}
      {session && <button type="button" className="settings-menu-btn account-logout-btn" onClick={async () => { await supabase?.auth.signOut(); setShowSettings(false); setShowProfileSettings(false); }}><span className="settings-menu-icon"><LogOut size={18}/></span><span>Log out</span></button>}
    </section></div>}
    {showProfileSettings && session && <div className="profile-page-backdrop"><section className="profile-settings-page" role="dialog" aria-modal="true" aria-labelledby="profile-settings-title">
      <div className="profile-page-heading"><button type="button" className="profile-back-btn" onClick={() => { setShowProfileSettings(false); setShowSettings(true) }}>‹ <span>Back to settings</span></button><div><span className="eyebrow-dark">JUSTICE ULM ACCOUNT</span><h2 id="profile-settings-title"><UserRound size={21}/> Account settings</h2></div><button type="button" className="close-btn" onClick={() => setShowProfileSettings(false)} aria-label="Close settings"><X size={20}/></button></div>
      <div className="profile-settings-content">
        <div className="profile-settings-intro"><div><span className="profile-settings-kicker">ACCOUNT CENTER</span><h3>Account settings and profile</h3><p>Manage your profile, location, privacy, notifications, appearance and account security from one place.</p></div><div className="profile-settings-status"><span className="profile-status-dot"/><span>Account active</span></div></div>
        <nav className="profile-settings-nav" aria-label="Account settings sections">
          {(['Profile','Privacy','Notifications','Appearance','Security'] as const).map((tab,index)=><button type="button" key={tab} className={activeProfileSettingsTab===tab?'active':''} onClick={()=>setActiveProfileSettingsTab(tab)}><span>{[<UserRound size={15}/>,<ShieldCheck size={15}/>,<Megaphone size={15}/>,<Sparkles size={15}/>,<LockKeyhole size={15}/>][index]}</span>{tab}</button>)}
        </nav>
        <form className="profile-settings-form" onSubmit={saveSettings}>
          {activeProfileSettingsTab === 'Profile' && <section className="settings-profile-form profile-settings-card" id="profile-details">
            <div className="profile-card-heading"><div><span className="settings-card-kicker">YOUR IDENTITY</span><h3>Profile information</h3><p>This information helps people recognize and connect with you.</p></div><span className="settings-card-icon"><UserRound size={19}/></span></div>
            <div className="avatar-setting profile-avatar-setting">
              <div className="avatar-preview">{avatarUrl ? <img src={avatarUrl} alt="Profile photo"/> : <UserRound size={30}/>}</div>
              <div className="avatar-identity"><strong>{displayName.trim() || "Your name"}</strong><span>Profile photo · JPG, PNG, WEBP · Max 5 MB</span><label className="avatar-upload" aria-disabled={busy}>{busy?'Uploading…':'Change photo'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{const file=e.target.files?.[0];if(file)void uploadAvatar(file);e.currentTarget.value=''}}/></label></div>
            </div>
            <label>Display name<input value={displayName} onChange={e=>setDisplayName(e.target.value)} maxLength={80} placeholder="Enter your display name"/><small>Use the name you want other members to see.</small></label>
            <label>Username<div className="profile-username-input"><span>@</span><input value={username} onChange={e=>setUsername(e.target.value.replace(/[^a-zA-Z0-9_.]/g, ''))} maxLength={30} minLength={3} placeholder="your_username"/></div><small>3–30 characters. Use English letters, numbers, underscores or periods.</small><button type="button" className="forgot-password-link" onClick={suggestUniqueUsername} disabled={busy}>Suggest an available username</button></label>
            <label>About you<textarea value={bio} onChange={e=>setBio(e.target.value)} maxLength={250} placeholder="Write a short introduction about yourself..." /><small>{bio.length}/250 characters</small></label>
            <div className="profile-location-editor"><div className="profile-location-title"><MapPin size={17}/><span><b>Location</b><small>Choose where you live to help nearby members discover you.</small></span></div><div className="profile-location-grid"><label>Country<select value={profileCountry} onChange={e=>{setProfileCountry(e.target.value);setProfileDivision('');setProfileDistrict('')}}><option>Bangladesh</option><option>India</option><option>Pakistan</option><option>Nepal</option><option>Saudi Arabia</option><option>United Arab Emirates</option><option>Malaysia</option><option>Singapore</option><option>United Kingdom</option><option>United States</option><option>Canada</option><option>Other</option></select></label>{profileCountry==='Bangladesh'?<><label>Division<select value={profileDivision} onChange={e=>{setProfileDivision(e.target.value);setProfileDistrict('')}}><option value="">Select division</option>{PROFILE_DIVISIONS.map(v=><option key={v}>{v}</option>)}</select></label><label>District<select value={profileDistrict} onChange={e=>setProfileDistrict(e.target.value)}><option value="">Select district</option>{(PROFILE_DISTRICTS[profileDivision]||Object.values(PROFILE_DISTRICTS).flat()).map(v=><option key={v}>{v}</option>)}</select></label></>:<><label>State / Province<input value={profileDivision} onChange={e=>setProfileDivision(e.target.value)} placeholder="Enter state or province"/></label><label>City / District<input value={profileDistrict} onChange={e=>setProfileDistrict(e.target.value)} placeholder="Enter city or district"/></label></>}<label>Upazila / Thana<input list="profile-upazila-list" value={profileUpazila} onChange={e=>setProfileUpazila(e.target.value)} placeholder="Select or type upazila"/><datalist id="profile-upazila-list"><option value="Dhanmondi"/><option value="Mirpur"/><option value="Uttara"/><option value="Savar"/><option value="Keraniganj"/></datalist></label><label>Union / Ward<input value={profileUnion} onChange={e=>setProfileUnion(e.target.value)} placeholder="Enter union or ward"/></label><label>Village / Area<input value={profileVillage} onChange={e=>setProfileVillage(e.target.value)} placeholder="Enter village or area"/></label></div><small className="profile-location-note">Country, Division/State and District/City are required before you can publish a post.</small></div>
</section>}
          {activeProfileSettingsTab === 'Privacy' && <section className="settings-preferences-form profile-settings-card" id="profile-privacy">
            <div className="profile-card-heading"><div><span className="settings-card-kicker">CONTROL YOUR AUDIENCE</span><h3>Privacy preferences</h3><p>Choose the default audience for your future posts.</p></div><span className="settings-card-icon"><ShieldCheck size={19}/></span></div>
            <label>Default post audience<select className="settings-visibility" value={defaultVisibility} onChange={e=>setDefaultVisibility(e.target.value as 'public'|'followers'|'private')}><option value="public">Public · Everyone</option><option value="followers">Followers only</option><option value="private">Only me</option></select></label>
            <label className="profile-setting-toggle"><span><b>Lock my profile</b><small>Only you and accepted friends can view your profile, posts and friend-only documents.</small></span><input type="checkbox" checked={profileLocked} onChange={e=>setProfileLocked(e.target.checked)}/></label>
            <label>Region<select className="settings-visibility" value={preferredRegion} onChange={e=>setPreferredRegion(e.target.value)}><option value="BD">Bangladesh</option><option value="IN">India</option><option value="GLOBAL">International</option></select><small>Used for regional content and experience preferences on this device.</small></label>
            <div className="settings-info-note"><ShieldCheck size={17}/><span><b>Privacy reminder</b><small>Never publish private documents, personal addresses or sensitive information without permission.</small></span></div>
</section>}
          {activeProfileSettingsTab === 'Notifications' && <section className="profile-settings-card" id="profile-notifications">
            <div className="profile-card-heading"><div><span className="settings-card-kicker">STAY INFORMED</span><h3>Notifications</h3><p>Choose how you want to receive account updates.</p></div><span className="settings-card-icon"><Megaphone size={19}/></span></div>
            <label className="profile-setting-toggle"><span><b>In-app notifications</b><small>Receive alerts inside Justice ULM.</small></span><input type="checkbox" checked={inAppNotifications} onChange={e=>setInAppNotifications(e.target.checked)}/></label>
            <label className="profile-setting-toggle"><span><b>Email notifications</b><small>Receive selected account updates by email.</small></span><input type="checkbox" checked={emailNotifications} onChange={e=>setEmailNotifications(e.target.checked)}/></label>
</section>}
          {activeProfileSettingsTab === 'Appearance' && <section className="profile-settings-card" id="profile-appearance">
            <div className="profile-card-heading"><div><span className="settings-card-kicker">YOUR WORKSPACE</span><h3>Appearance</h3><p>Adjust how Justice ULM looks on this device.</p></div><span className="settings-card-icon"><Sparkles size={19}/></span></div>
            <label>Theme<select className="settings-visibility" value={colorMode} onChange={e=>setColorMode(e.target.value as 'light'|'dark'|'system')}><option value="system">Use device settings</option><option value="light">Light mode</option><option value="dark">Dark mode</option></select></label>
            <div className="settings-info-note"><Sparkles size={17}/><span><b>{preferredLanguage==='bn'?'ভাষা':'Language'}</b><small>{preferredLanguage==='bn'?'উপরের গ্লোব চিহ্ন থেকে বাংলা বা English নির্বাচন করুন। ব্যবহারকারীর পোস্ট, মন্তব্য ও বার্তা মূল ভাষাতেই থাকবে।':'Choose Bengali or English from the globe control in the top bar. Member-created posts, comments and messages remain in their original language.'}</small></span></div>
</section>}
          {activeProfileSettingsTab === 'Security' && <section className="profile-settings-card" id="profile-security">
            <div className="profile-card-heading"><div><span className="settings-card-kicker">PROTECT YOUR ACCOUNT</span><h3>Security & account</h3><p>Manage your password and account status.</p></div><span className="settings-card-icon"><LockKeyhole size={19}/></span></div>
            <button type="button" className="profile-security-action" onClick={()=>setShowSecuritySettings(v=>!v)}><LockKeyhole size={17}/><span>{showSecuritySettings ? "Hide password controls" : "Change password"}</span><span>→</span></button>
            {showSecuritySettings && <div className="profile-password-panel"><div className="password-form"><label>New password<input type="password" minLength={8} required autoComplete="new-password" placeholder="At least 8 characters" value={newPassword} onChange={e=>setNewPassword(e.target.value)}/></label><label>Confirm new password<input type="password" minLength={8} required autoComplete="new-password" placeholder="Enter your new password again" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></label><button type="button" className="primary" disabled={busy} onClick={()=>changePassword()}>{busy?'Updating…':'Update password'}</button></div><button type="button" className="forgot-password-link" disabled={busy} onClick={() => requestPasswordReset(session?.user.email || '')}>Send password reset email</button></div>}
            <div className="profile-account-meta"><span>Signed in as</span><b>{session.user.email || "Email unavailable"}</b></div>
            <button type="button" className="danger-btn" onClick={deactivateAccount} disabled={busy}>Temporarily deactivate account</button>
            <small className="profile-danger-help">Deactivation may hide your public posts. You can reactivate by signing in again.</small>
            <a className="danger-btn" href="/delete-account/" style={{display:'inline-flex',alignItems:'center',justifyContent:'center',textDecoration:'none',marginTop:10}}>Request permanent account deletion</a>
            <small className="profile-danger-help">Permanent deletion is a separate request. Review the instructions and send it from your registered email address.</small>
</section>}
          {notice && <p className="notice profile-settings-notice" role="status">{notice}</p>}
          <div className="settings-actions profile-settings-global-actions"><button type="button" className="cancel-btn" onClick={() => setShowProfileSettings(false)}>Cancel</button><button className="primary" disabled={busy}>{busy?'Saving changes…':'Save all changes'}</button></div>
        </form>
      </div>
    </section></div>}
    {showProfileManagementCenter && session && <Suspense fallback={<JusticeLoading label="Loading"/>}><ProfileSettingsCenter userId={session.user.id} initialSettings={session.user.user_metadata?.justice_ulm_settings || {}} initialMetadata={session.user.user_metadata || {}} onClose={() => setShowProfileManagementCenter(false)} onNotice={setNotice}/></Suspense>}
    {showBlockedUsersCenter && session && <Suspense fallback={<JusticeLoading label="Loading blocked users"/>}><BlockedUsersCenter userId={session.user.id} onClose={()=>setShowBlockedUsersCenter(false)} onNotice={setNotice}/></Suspense>}
    {showProfileMoreTools && session && viewedProfile?.id===session.user.id && <Suspense fallback={<div role="status" aria-live="polite" style={{position:"fixed",inset:0,zIndex:1800,display:"grid",placeItems:"center",background:"#f3f6fb",color:"#35546c",fontWeight:850}}><div style={{display:"grid",justifyItems:"center",gap:13}}><span style={{width:37,height:37,border:"3px solid #dbe7ee",borderTopColor:"#147b89",borderRadius:"50%",animation:"pmtFallbackSpin .8s linear infinite"}}/><span>Loading More Tools…</span></div><style>{"@keyframes pmtFallbackSpin{to{transform:rotate(360deg)}}"}</style></div>}><ProfileMoreToolsCenter userId={session.user.id} initialMetadata={session.user.user_metadata || {}} onClose={()=>setShowProfileMoreTools(false)} onEditProfile={()=>{setShowProfileMoreTools(false);setViewedProfile(null);setActiveProfileSettingsTab('Profile');setShowProfileSettings(true)}} onOpenProfileSettings={()=>{setShowProfileMoreTools(false);setShowProfileManagementCenter(true)}} onOpenAbout={()=>{setShowProfileMoreTools(false);setActiveProfileTab('About')}} onShare={()=>{setShowProfileMoreTools(false);void shareViewedProfile()}} onCopy={()=>{setShowProfileMoreTools(false);void copyViewedProfile()}} onRefresh={()=>{setShowProfileMoreTools(false);void openUserProfile(session.user.id)}} onOpenPhotos={()=>{setShowProfileMoreTools(false);setActiveProfileTab("Photos")}} onOpenVideos={()=>{setShowProfileMoreTools(false);setActiveProfileTab("Videos")}} onOpenPosts={()=>{setShowProfileMoreTools(false);setActiveProfileTab("Posts")}} onOpenFriends={()=>{setShowProfileMoreTools(false);setActiveProfileTab("Friends")}} onOpenMessages={()=>{setShowProfileMoreTools(false);setActiveSocialSection('Messages')}} onOpenSaved={()=>{setShowProfileMoreTools(false);setActiveSocialSection('Saved')}} onOpenEvents={()=>{setShowProfileMoreTools(false);setActiveSocialSection('Events')}} onOpenCreatorDashboard={()=>{setShowProfileMoreTools(false);setActiveSocialSection('Creator Dashboard')}} onOpenPremium={()=>{setShowProfileMoreTools(false);setActiveSocialSection('Premium Membership')}} onOpenSupport={()=>{setShowProfileMoreTools(false);setShowHelpSupport(true)}} onOpenBlockedUsers={()=>{setShowProfileMoreTools(false);setShowBlockedUsersCenter(true)}} onOpenAdCenter={()=>{setShowProfileMoreTools(false);setActiveSocialSection('Ad Center')}} onOpenDocuments={()=>{setShowProfileMoreTools(false);setActiveProfileTab('Documents')}} onOpenScheduler={()=>{setShowProfileMoreTools(false);setActiveSocialSection('Post Scheduler')}} onOpenLive={()=>{setShowProfileMoreTools(false);setActiveSocialSection('Live Streaming')}} onOpenGroups={()=>{setShowProfileMoreTools(false);setActiveSocialSection('Groups')}} onNotice={setNotice}/></Suspense>}
    {showKycPanel && session && <div className="modal-backdrop" onClick={() => setShowKycPanel(false)}><section className="settings-modal kyc-home-modal" role="dialog" aria-modal="true" aria-label="KYC পরিচয় যাচাই" onClick={e => e.stopPropagation()}><div className="settings-heading"><div><span className="eyebrow-dark">JUSTICE ULM SECURITY</span><h2><ShieldCheck size={20}/> KYC পরিচয় যাচাই</h2></div><button type="button" className="close-btn" onClick={() => setShowKycPanel(false)} aria-label="Close"><X size={20}/></button></div><Suspense fallback={<JusticeLoading label="Loading"/>}><KYCVerification userId={session.user.id} onVerified={() => { setKycStatus("approved"); setShowKycPanel(false) }} onLogout={async () => { setShowKycPanel(false); await supabase?.auth.signOut() }}/></Suspense></section></div>}
    {showHelpSupport && <Suspense fallback={<JusticeLoading label="Loading"/>}><SupportCenter userId={session?.user?.id || null} onClose={() => setShowHelpSupport(false)} /></Suspense>}
    {showAddAccount && <div className="modal-backdrop" onClick={() => setShowAddAccount(false)}><section className="settings-modal add-account-modal" role="dialog" aria-modal="true" aria-labelledby="add-account-title" onClick={e => e.stopPropagation()}><div className="settings-heading"><div><span className="eyebrow-dark">JUSTICE ULM ACCOUNT</span><h2 id="add-account-title"><UserRound size={20}/> Add account</h2></div><button className="close-btn" onClick={() => setShowAddAccount(false)} aria-label="Close"><X size={20}/></button></div><div className="add-account-intro"><b>Sign in to another account</b><p>Enter the email and password for another Justice ULM account. After signing in, the new account will replace your current session.</p></div><form className="auth-card add-account-form" onSubmit={async (e: FormEvent) => { e.preventDefault(); if (!supabase) return; setBusy(true); setNotice(''); const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password }); setBusy(false); if (error) { setNotice(error.message); return } setShowAddAccount(false); setEmail(''); setPassword(''); setNotice('Successfully signed in to the other account.'); }}><label className="auth-field"><span>Account email</span><input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Email address"/></label><label className="auth-field"><span>Password</span><input type="password" required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Password"/></label><button className="primary auth-submit-btn" disabled={busy || !isSupabaseConfigured}>{busy?'Please wait…':'Log in to another account'} <span>→</span></button><button type="button" className="forgot-password-link" onClick={() => { setShowAddAccount(false); setShowSettings(true); setAuthMode('login') }}>Forgot password?</button>{notice && <p className="notice">{notice}</p>}</form></section></div>}
    {viewedProfile && <div className="profile-page-shell">
      <div className="profile-page-topbar"><button type="button" className="profile-page-back" onClick={() => { setViewedProfile(null); setActivePrimaryNav('News Feed'); window.history.replaceState(null,'',window.location.pathname+window.location.search); window.scrollTo({top:0,behavior:'smooth'}); }}>‹ <span>Back to News Feed</span></button><span className="profile-page-brand">JUSTICE ULM · PROFILE</span><button type="button" className="profile-page-close" onClick={() => { setViewedProfile(null); setActivePrimaryNav("News Feed"); }} aria-label="Close profile"><X size={18}/></button></div>
      <main className={'profile-page-card profile-theme-'+(viewedProfile.profile_theme||'default')}>
        <Suspense fallback={<div className="profile-cover-art"><span className="profile-cover-wordmark">JUSTICE ULM</span></div>}><AdminProfileCodeCover profileId={viewedProfile.id} isAdmin={!!isPlatformAdmin && viewedProfile.id === session?.user?.id}/></Suspense>
        <section className="profile-page-identity">
          <div className="profile-page-avatar">{viewedProfile.avatar_url ? <img src={viewedProfile.avatar_url} alt="Profile photo"/> : <span>{(viewedProfile.display_name || viewedProfile.username || "J")[0].toUpperCase()}</span>}</div>
          <div className="profile-page-person">
            <style>{`.profile-page-person h1.profile-name-elegant{font-family:Georgia,serif;font-weight:700;letter-spacing:-.5px}.profile-page-person h1.profile-name-modern{font-family:Arial,sans-serif;font-weight:900;letter-spacing:1.2px;text-transform:uppercase}.profile-page-person h1.profile-name-mono{font-family:ui-monospace,monospace;font-weight:750;letter-spacing:-.7px}.profile-page-person h1.profile-name-rounded{font-family:'Trebuchet MS',sans-serif;font-weight:850;letter-spacing:.2px}.profile-page-person h1.profile-name-italic{font-family:Georgia,serif;font-weight:700;font-style:italic}.profile-page-person h1.profile-name-compact{font-family:Arial,sans-serif;font-weight:850;letter-spacing:-.8px}.profile-page-person h1.profile-name-spaced{font-family:Arial,sans-serif;font-weight:750;letter-spacing:1.5px}.profile-page-person h1.profile-name-serif{font-family:'Times New Roman',serif;font-weight:700}.profile-page-person h1.profile-name-script{font-family:cursive;font-style:italic;font-weight:700}.profile-page-card.profile-theme-ocean .profile-page-identity{background:#eaf6fb;color:#15516b}.profile-page-card.profile-theme-forest .profile-page-identity{background:#edf7ef;color:#23563b}.profile-page-card.profile-theme-sunset .profile-page-identity{background:#fff1e9;color:#8b3f2a}.profile-page-card.profile-theme-midnight .profile-page-identity{background:#17263d;color:#f4f7fb}.profile-page-card.profile-theme-rose .profile-page-identity{background:#fff0f5;color:#813d5a}`}</style><h1 className={viewedProfile.display_name_style&&viewedProfile.display_name_style!=='default'?'profile-name-'+viewedProfile.display_name_style:''}>{viewedProfile.display_name || viewedProfile.username || "Justice Member"}</h1>
            {viewedProfile.username && <p className="profile-page-handle">@{viewedProfile.username}</p>}
            {viewedProfile.bio && <p className="profile-page-bio">{viewedProfile.bio}</p>}
            {viewedProfile.status_message && <p className="profile-page-bio" style={{marginTop:4,color:'#0f766e'}}>{viewedProfile.status_message}</p>}
            {viewedProfile.website_url && <p className="profile-page-bio"><a href={viewedProfile.website_url} target="_blank" rel="noopener noreferrer">Website ↗</a></p>}
            {viewedProfile.social_links && Object.entries(viewedProfile.social_links).filter(([,url])=>typeof url==='string' && /^https?:\/\//i.test(url)).length>0 && <div className="profile-page-quick-info">{Object.entries(viewedProfile.social_links).filter(([,url])=>typeof url==='string' && /^https?:\/\//i.test(url)).map(([network,url])=><a key={network} href={url} target="_blank" rel="noopener noreferrer">{network}</a>)}</div>}
            <div className="profile-page-quick-info">{[viewedProfile.district,viewedProfile.division,viewedProfile.country].filter(Boolean).join(' · ') && <span><MapPin size={14}/>{[viewedProfile.district,viewedProfile.division,viewedProfile.country].filter(Boolean).join(' · ')}</span>}{viewedProfile.profile_locked && <span><Lock size={14}/> Private profile</span>}</div>
          </div>
          <div className="profile-page-primary-actions">
            {viewedProfile.id === session?.user?.id ? <><button type="button" className="profile-edit-button" onClick={() => { setViewedProfile(null); setActiveProfileSettingsTab('Profile'); setShowSettings(false); setShowProfileSettings(true); }}><Pencil size={16}/> Edit profile</button><button type="button" className="profile-utility-button" aria-haspopup="dialog" onClick={() => setShowProfileMoreTools(true)}><MoreVertical size={16}/> More Tools</button></> : <>
              {!profileIsBlocked && <>
                <button type="button" className="profile-edit-button" onClick={()=>void toggleFollowUser(viewedProfile.id)} disabled={followBusyIds.includes(viewedProfile.id)}>{followBusyIds.includes(viewedProfile.id)?'Please wait…':followedUserIds.includes(viewedProfile.id)?<><UserCheck size={16}/> Following</>:<><UserPlus size={16}/> Follow</>}</button>
                {profileFriendRequest?.direction==='accepted' ? <button type="button" className="profile-utility-button" onClick={()=>void removeProfileFriend()} disabled={profileFriendBusy}><UsersRound size={15}/> Friends · Remove</button> : profileFriendRequest?.direction==='incoming' ? <><button type="button" className="profile-utility-button" onClick={()=>void respondProfileFriendRequest('accepted')} disabled={profileFriendBusy}><UserCheck size={15}/> Accept request</button><button type="button" className="profile-utility-button" onClick={()=>void respondProfileFriendRequest('declined')} disabled={profileFriendBusy}>Decline</button></> : profileFriendRequest?.direction==='outgoing' ? <button type="button" className="profile-utility-button" onClick={()=>void respondProfileFriendRequest('cancel')} disabled={profileFriendBusy}>Request sent · Cancel</button> : <button type="button" className="profile-utility-button" onClick={()=>void sendProfileFriendRequest()} disabled={profileFriendBusy}><UsersRound size={15}/> Add friend</button>}
              </>}
              <button type="button" className="profile-utility-button" onClick={()=>void toggleProfileBlock()} disabled={profileActionBusy}>
                <ShieldCheck size={15}/> {profileActionBusy?'Please wait…':profileIsBlocked?'Unblock user':'Block user'}
              </button>
              <button type="button" className="profile-utility-button" onClick={()=>reportUser(viewedProfile)} disabled={busy}>
                <ShieldCheck size={15}/> Report user
              </button>
            </>}
            
          </div>
        </section>
        {profileIsBlocked && <div className="profile-block-notice" role="status"><strong>এই ব্যবহারকারী Block করা আছে</strong><span>আপনার প্রোফাইল ভিউতে তার পোস্ট ও ব্যক্তিগত তথ্য লুকানো হয়েছে। Unblock করতে উপরের বাটন ব্যবহার করুন।</span></div>}
        {viewedProfileCanSeeContent && <>
          <div className="profile-page-stats"><div><b>{viewedProfilePosts.length}</b><span>Posts</span></div><div><b>{viewedProfileFriends.length}</b><span>Friends</span></div><div><b>{profileFollowerCount}</b><span>Followers</span></div><div><b>{profileFollowingCount}</b><span>Following</span></div><div><b>{viewedProfilePosts.filter(p=>p.media_type==='image').length}</b><span>Photos</span></div><div><b>{viewedProfilePosts.filter(p=>p.media_type==='video').length}</b><span>Videos</span></div></div>
          <nav className="profile-page-tabs" aria-label="Profile sections">{(['Posts','About','Photos','Videos','Friends','Documents'] as const).map(tab=><button type="button" key={tab} className={activeProfileTab===tab?'active':''} onClick={()=>setActiveProfileTab(tab)}>{tab==='Posts'?'Posts':tab==='About'?'About':tab==='Photos'?'Photos':tab==='Videos'?'Videos':tab==='Friends'?'Friends':'Documents'}</button>)}</nav>
          {activeProfileTab==='About' && <section className="profile-tab-panel profile-about-panel"><h2>About</h2><div className="profile-about-grid">
            <div><span>Bio</span><b>{viewedProfile.bio || 'No bio added yet.'}</b></div>
            <div><span>Location</span><b>{[viewedProfile.village,viewedProfile.union_name,viewedProfile.upazila,viewedProfile.district,viewedProfile.division,viewedProfile.country].filter(Boolean).join(', ') || 'Not provided'}</b></div>
            {viewedProfile.id===session?.user?.id && viewedProfile.birthday_date && <div><span>Birthday</span><b>{new Date(viewedProfile.birthday_date+'T00:00:00').toLocaleDateString()}</b></div>}
            <div><span>Member since</span><b>{new Date((viewedProfile as any).created_at || Date.now()).toLocaleDateString()}</b></div>
          </div>
            {viewedProfileToolEntries.length>0 && <section className="profile-tool-entries-public" aria-label="Profile portfolio and details" style={{marginTop:18,display:'grid',gap:12}}>
              <h3 style={{margin:0,fontSize:16}}>Portfolio & profile details</h3>
              {viewedProfileToolEntries.map((entry:any)=><article key={entry.id} style={{padding:13,border:'1px solid var(--border,#e2e8f0)',borderRadius:12,background:'var(--card,#fff)',display:'grid',gap:6}}>
                <small style={{fontSize:10,color:'var(--muted,#718096)'}}>{entry.tool_key}</small>
                <b style={{fontSize:14}}>{entry.title}</b>
                {entry.summary&&<p style={{margin:0,fontSize:12}}>{entry.summary}</p>}
                {entry.details&&<p style={{margin:0,fontSize:12,whiteSpace:'pre-wrap',lineHeight:1.6}}>{entry.details}</p>}
                {entry.link_url&&<a href={entry.link_url} target="_blank" rel="noopener noreferrer" style={{fontSize:12,overflowWrap:'anywhere'}}>Open related link</a>}
                {(entry.start_date||entry.end_date)&&<small style={{fontSize:10,color:'var(--muted,#718096)'}}>{entry.start_date||'…'} – {entry.end_date||'বর্তমান'}</small>}
              </article>)}
            </section>}
          </section>}
          {activeProfileTab==='Documents' && <section className="profile-tab-panel profile-documents-panel"><div className="profile-documents-heading"><div><h2>Profile documents</h2><small>Files are stored privately and opened through temporary authorized links.</small></div><FileText size={18}/></div>{viewedProfile.id===session?.user?.id && <div className="profile-document-upload"><select aria-label="Document audience" value={profileDocumentAudience} onChange={e=>setProfileDocumentAudience(e.target.value as 'public'|'friends'|'private')}><option value="private">Only me</option><option value="friends">Friends</option><option value="public">Public</option></select><label className="outline-btn">{profileDocumentBusy?'Uploading…':'Add document'}<input type="file" disabled={profileDocumentBusy} hidden onChange={e=>{const file=e.target.files?.[0];if(file)void uploadProfileDocument(file);e.currentTarget.value=''}}/></label></div>}{profileDocuments.length?profileDocuments.map(doc=><div className="profile-document-row" key={doc.id}><FileText size={16}/><span><b>{doc.file_name}</b><small>{(doc.size_bytes/1048576).toFixed(2)} MB · {doc.audience==='private'?'Only me':doc.audience==='friends'?'Friends':'Public'}</small></span>{doc.signedUrl?<a href={doc.signedUrl} target="_blank" rel="noreferrer">Open</a>:<small>Access unavailable</small>}{doc.owner_id===session?.user?.id&&<button type="button" onClick={()=>void deleteProfileDocument(doc)} disabled={profileDocumentBusy}>Delete</button>}</div>):<p className="socialhub-empty">No documents shared on this profile.</p>}</section>}
          {activeProfileTab==='Friends' && <section className="profile-tab-panel profile-view-friends"><div className="profile-documents-heading"><h2>Friends</h2><small>{viewedProfileFriends.length} connections</small></div>{viewedProfileFriends.length?<div className="profile-friends-grid">{viewedProfileFriends.map(friend=><button type="button" className="profile-friend-chip" key={friend.id} onClick={()=>void openUserProfile(friend.id)}><span>{friend.avatar_url?<img src={friend.avatar_url} alt=""/>:(friend.display_name||friend.username||'M')[0].toUpperCase()}</span><b>{friend.display_name||friend.username||'Member'}</b></button>)}</div>:<p className="socialhub-empty">No friends to display.</p>}</section>}
          {activeProfileTab==='Posts' && <section className="profile-tab-panel profile-view-posts">
            <div className="profile-posts-heading"><div><h2>Posts</h2><small>{viewedProfilePosts.length} published posts</small></div><label className="profile-post-search"><Search size={16}/><input value={profilePostSearch} onChange={e=>setProfilePostSearch(e.target.value)} placeholder="Search this profile's posts…" aria-label="Search profile posts"/>{profilePostSearch&&<button type="button" onClick={()=>setProfilePostSearch('')} aria-label="Clear search"><X size={14}/></button>}</label></div>
            {profileLoading?<p>Loading profile…</p>:viewedProfilePosts.filter(item=>(item.content||'').toLocaleLowerCase().includes(profilePostSearch.toLocaleLowerCase())).length?viewedProfilePosts.filter(item=>(item.content||'').toLocaleLowerCase().includes(profilePostSearch.toLocaleLowerCase())).map(item=><article className="profile-view-post" key={item.id}><div className="profile-post-owner-tools"><span><Lock size={12}/> {item.visibility||'public'}</span>{viewedProfile.id===session?.user?.id&&<div><button type="button" onClick={()=>void editPost(item)} disabled={busy}><Pencil size={13}/> Edit</button><button type="button" onClick={()=>void updatePostVisibility(item,item.visibility==='public'?'private':'public')} disabled={busy}><Lock size={13}/> {item.visibility==='public'?'Make private':'Make public'}</button><button type="button" onClick={()=>void trashProfilePost(item)} disabled={busy}><Trash2 size={13}/> Trash</button></div>}</div>{decodeCodePost(item.content)?<CodePostCard content={item.content}/>:isLegacyHtmlPost(item.content)?<LegacyHtmlPostCard content={item.content}/>:<p>{item.content}</p>}{item.media_url&&(item.media_type==="image"?<img src={item.media_url} alt="Post attachment"/>:item.media_type==="video"?<TrackedVideo postId={item.id} userId={session?.user.id||''} src={item.media_url}/>:<a href={item.media_url} target="_blank" rel="noreferrer">Open attachment</a>)}<small>{new Date(item.created_at).toLocaleString()}</small></article>):<p className="socialhub-empty">{profilePostSearch?'No posts match your search.':'No posts yet.'}</p>}
          </section>}
          {activeProfileTab==='Photos' && <section className="profile-tab-panel"><h2>Photos</h2><div className="profile-photo-grid">{viewedProfilePosts.filter(p=>p.media_type==='image'&&p.media_url).map(item=><button type="button" key={item.id} className="profile-photo-tile" onClick={()=>setActiveProfileTab('Posts')}><img src={item.media_url!} alt="Profile post"/><span>{item.content}</span></button>)}</div>{!viewedProfilePosts.some(p=>p.media_type==='image'&&p.media_url)&&<p className="socialhub-empty">No photos yet.</p>}</section>}
          {activeProfileTab==='Videos' && <section className="profile-tab-panel profile-view-posts"><h2>Videos</h2>{viewedProfilePosts.filter(p=>p.media_type==='video').map(item=><article className="profile-view-post" key={item.id}><p>{item.content}</p>{item.media_url&&<TrackedVideo postId={item.id} userId={session?.user.id||''} src={item.media_url}/>}<small>{new Date(item.created_at).toLocaleString()}</small></article>)}{!viewedProfilePosts.some(p=>p.media_type==='video')&&<p className="socialhub-empty">No videos yet.</p>}</section>}
        </>}
        {!viewedProfileCanSeeContent && <div className="profile-private-state"><Lock size={26}/><h2>This profile is private</h2><p>Send a friend request and wait for approval to view posts, photos, documents and friends.</p></div>}
      </main>
    </div>}
    <Suspense fallback={<JusticeLoading label="Loading"/>}>
    {activeSocialSection === 'Live Streaming' && session && <LiveStreaming userId={session.user.id} onClose={closeSocialSection} onNotice={setNotice} />}
    {activeSocialSection === 'Calls & Sessions' && session && <CommunicationsHub userId={session.user.id} onClose={closeSocialSection} onNotice={setNotice} />}
    {activeSocialSection === 'Post Scheduler' && session && <PostScheduler userId={session.user.id} onClose={closeSocialSection} onNotice={setNotice} />}
    {activeSocialSection === 'Reels' && session && <Reels userId={session.user.id} onClose={closeSocialSection} onNotice={setNotice} />}
    {(activeSocialSection === 'Pages' || activeSocialSection === 'Saved' || activeSocialSection === 'Birthdays' || activeSocialSection === 'Events') && session && <CommunityModules section={activeSocialSection as 'Pages'|'Saved'|'Birthdays'|'Events'} userId={session.user.id} onClose={closeSocialSection} onNotice={setNotice} />}
    {activeSocialSection === 'Memories' && session && <Memories userId={session.user.id} onClose={closeSocialSection} onNotice={setNotice} />}
    {activeSocialSection === 'Creator Dashboard' && session && <CreatorDashboard userId={session.user.id} onClose={closeSocialSection} onNotice={setNotice} />}
    {activeSocialSection === 'Premium Membership' && session && <PremiumMembershipCenter userId={session.user.id} onClose={closeSocialSection} onNotice={setNotice} />}
    {activeSocialSection === 'Marketplace' && session && <Marketplace userId={session.user.id} onClose={closeSocialSection} onNotice={setNotice} onRequireKyc={ensureKycForPublishing} />}
    {activeSocialSection === 'Ad Center' && session && <AdCenter userId={session.user.id} onClose={closeSocialSection} onNotice={setNotice} />}
    {activeSocialSection === 'Ad Approval' && session && <AdApprovalDashboard userId={session.user.id} onClose={closeSocialSection} onNotice={setNotice} />}
    {activeSocialSection === 'Admin Control' && session && isPlatformAdmin && <AdminControlPanel userId={session.user.id} onClose={closeSocialSection} onNotice={setNotice} />}
    {activeSocialSection === 'Admin Control' && session && !isPlatformAdmin && <section className="admin-access-denied" role="alert"><ShieldCheck size={24}/><h2>Access denied</h2><p>This Admin Control Panel is available only to authorized administrator accounts.</p><button type="button" className="primary" onClick={closeSocialSection}>Return to Home</button></section>}
    {activeSocialSection && ['Messages','Groups','Friends'].includes(activeSocialSection) && session && <SocialHub section={activeSocialSection} userId={session.user.id} onClose={closeSocialSection} onNotice={setNotice} onRequireKyc={ensureKycForPublishing} onOpenProfile={openUserProfile} />}
    {activeSocialSection === 'Privacy Policy' && <PublicInfoPage page="Privacy Policy"/>}
    {activeSocialSection === 'Contact' && <PublicInfoPage page="Contact"/>}
    {activeSocialSection === 'Terms of Service' && <PublicInfoPage page="Terms of Service"/>}
    {activeSocialSection === 'About Us' && <PublicInfoPage page="About Us"/>}
    {activeSocialSection === 'Community Guidelines' && <PublicInfoPage page="Community Guidelines"/>}
    {activeSocialSection && !['Privacy Policy','Contact','Terms of Service','About Us','Community Guidelines','Creator Dashboard','Ad Center','Ad Approval','Admin Control','Marketplace','Memories','Messages','Groups','Friends','Reels','Live Streaming','Calls & Sessions','Post Scheduler','Pages','Saved','Birthdays','Events'].includes(activeSocialSection) && session && <section className="feature-route-page" role="region" aria-labelledby="feature-route-title"><header><button type="button" onClick={closeSocialSection}>← ফিরে যান</button><span>JUSTICE ULM</span></header><div className="feature-route-card"><div className="feature-route-symbol">◇</div><h2 id="feature-route-title">{activeSocialSection}</h2><p>এই পেজের নেভিগেশন সক্রিয়। ফিচারটির মূল কার্যকারিতা পরবর্তী উন্নয়ন ধাপে যুক্ত করা হবে।</p><small>পেজটি খোলার জন্য আর Loading-এ আটকে থাকতে হবে না।</small><button type="button" onClick={closeSocialSection}>নিউজ ফিডে ফিরুন</button></div></section>}
    </Suspense>
    {(initialLoading || busy || homeNavigating || globalSearchLoading) && <JusticeLoading label="Loading"/>}
    {showGlobalSearch && <div className="modal-backdrop global-search-backdrop" onClick={()=>setShowGlobalSearch(false)}><section role="dialog" aria-modal="true" aria-label="Global Search" onClick={e=>e.stopPropagation()} style={{width:"min(680px,94vw)",maxHeight:"86vh",overflow:"hidden",display:"flex",flexDirection:"column",background:"var(--surface,#fff)",color:"var(--text,#172033)",borderRadius:20,border:"1px solid var(--border,#e5e7eb)",boxShadow:"0 24px 80px rgba(0,0,0,.28)"}}>
      <header style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"18px 20px",borderBottom:"1px solid var(--border,#e5e7eb)"}}><div><small style={{letterSpacing:1,color:"var(--muted,#667085)"}}>JUSTICE ULM</small><h2 style={{margin:"4px 0 0",fontSize:21}}>সবকিছু সার্চ করুন</h2></div><button type="button" className="close-btn" onClick={()=>setShowGlobalSearch(false)} aria-label="Close"><X size={20}/></button></header>
      <form onSubmit={e=>{e.preventDefault();runGlobalSearch()}} style={{display:"flex",gap:8,padding:16,borderBottom:"1px solid var(--border,#e5e7eb)"}}><div style={{display:"flex",alignItems:"center",gap:9,flex:1,minWidth:0,padding:"0 12px",border:"1px solid var(--border,#d0d5dd)",borderRadius:12}}><Search size={18}/><input autoFocus value={globalSearchQuery} onChange={e=>setGlobalSearchQuery(e.target.value)} placeholder="২টি অক্ষর লিখুন: নাম, পোস্ট, পণ্য, গ্রুপ…" style={{width:"100%",border:0,outline:0,padding:"13px 0",background:"transparent",color:"inherit"}}/></div><button className="primary" disabled={globalSearchLoading} type="submit">{globalSearchLoading?"খুঁজছে…":"সার্চ"}</button></form>
      <div style={{overflowY:"auto",padding:"8px 14px 16px"}}>{globalSearchLoading && <p style={{padding:12}}>সার্চ করা হচ্ছে…</p>}{!globalSearchLoading && globalSearchError && <p role="status" style={{padding:12,color:"var(--muted,#667085)"}}>{globalSearchError}</p>}{globalSearchResults.map((item:any)=><button type="button" key={item.kind+"-"+item.id} onClick={()=>openGlobalSearchResult(item)} style={{display:"flex",alignItems:"flex-start",gap:12,width:"100%",textAlign:"left",padding:"13px 10px",border:0,borderBottom:"1px solid var(--border,#edf0f3)",background:"transparent",color:"inherit",cursor:"pointer",borderRadius:10}}><span style={{width:36,height:36,flex:"0 0 36px",display:"grid",placeItems:"center",borderRadius:11,background:"var(--soft,#f2f4f7)",fontSize:17}}>{item.kind==="post"?"▤":item.kind==="profile"?"♙":item.kind==="product"?"▣":item.kind==="group"?"♧":item.kind==="comment"?"☷":"⚙"}</span><span style={{minWidth:0,display:"grid",gap:4}}><b style={{fontSize:14,overflowWrap:"anywhere"}}>{item.title}</b><small style={{color:"var(--muted,#667085)",lineHeight:1.45}}>{item.detail}</small></span></button>)}{!globalSearchLoading && globalSearchResults.length>0 && <small style={{display:"block",padding:"12px 8px",color:"var(--muted,#667085)"}}>ফলাফলগুলো আপনার অ্যাকাউন্টের অনুমতি ও গোপনীয়তা নীতির মধ্যে থাকা তথ্য থেকে দেখানো হয়েছে।</small>}</div>
    </section></div>}
    {editDialog && <div className="modal-backdrop" onClick={()=>setEditDialog(null)}><section role="dialog" aria-modal="true" aria-labelledby="edit-post-title" onClick={e=>e.stopPropagation()} style={{width:'min(94vw,650px)',maxHeight:'88vh',overflow:'auto',padding:20,borderRadius:24,background:'linear-gradient(145deg,#fff,#e9f0fb)',border:'1px solid rgba(148,163,184,.42)',boxShadow:'16px 20px 42px rgba(15,23,42,.3),-5px -5px 14px rgba(255,255,255,.95)',color:'#172033'}}><header style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,marginBottom:15}}><div><small style={{fontSize:10,letterSpacing:'.14em',color:'#64748b',fontWeight:900}}>JUSTICE ULM · POST EDITOR</small><h2 id="edit-post-title" style={{fontSize:22,margin:'4px 0 0'}}>{editDialog.codeMode ? 'Edit code' : 'Edit post'}</h2></div><button type="button" className="close-btn" onClick={()=>setEditDialog(null)} aria-label="Close">×</button></header><textarea autoFocus value={editDialog.value} onChange={e=>setEditDialog(current=>current?{...current,value:e.target.value}:current)} rows={editDialog.codeMode?14:7} spellCheck={!editDialog.codeMode} style={{display:'block',width:'100%',minHeight:150,resize:'vertical',padding:15,border:'1px solid #cbd5e1',borderRadius:16,background:'linear-gradient(145deg,#f8fbff,#edf3fb)',color:'#172033',font:'inherit',lineHeight:1.6,boxShadow:'inset 4px 4px 9px rgba(15,23,42,.08),inset -3px -3px 8px #fff',outline:'none'}}/><div style={{display:'flex',justifyContent:'flex-end',gap:10,marginTop:16}}><button type="button" className="cancel-btn" onClick={()=>setEditDialog(null)}>Cancel</button><button type="button" className="primary" disabled={busy || !editDialog.value.trim()} onClick={()=>void saveEditDialog()}>{busy ? 'Saving…' : 'Save changes'}</button></div></section></div>}
    {reportPostTarget && <div className="modal-backdrop" onClick={()=>setReportPostTarget(null)}><section role="dialog" aria-modal="true" aria-labelledby="post-report-title" onClick={e=>e.stopPropagation()} style={{width:'min(94vw,520px)',maxHeight:'88vh',overflowY:'auto',padding:22,borderRadius:24,background:'linear-gradient(145deg,#fff,#e8eef8)',border:'1px solid rgba(148,163,184,.45)',boxShadow:'16px 20px 44px rgba(15,23,42,.3),-5px -5px 14px rgba(255,255,255,.95)',color:'#172033'}}><header style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,marginBottom:8}}><div><small style={{fontSize:10,letterSpacing:'.14em',fontWeight:900,color:'#64748b'}}>JUSTICE ULM · COMMUNITY SAFETY</small><h2 id="post-report-title" style={{margin:'5px 0',fontSize:22}}>{preferredLanguage==='bn'?'পোস্ট রিপোর্ট করুন':'Report post'}</h2><p style={{margin:0,fontSize:13,color:'#64748b'}}>{preferredLanguage==='bn'?'কোন কারণে এই পোস্টটি রিপোর্ট করছেন?':'Why are you reporting this post?'}</p></div><button type="button" className="close-btn" onClick={()=>setReportPostTarget(null)} aria-label={preferredLanguage==='bn'?'রিপোর্ট বন্ধ করুন':'Close report'}>×</button></header><div style={{display:'grid',gap:9,marginTop:18}}>{[{value:'spam',label:preferredLanguage==='bn'?'স্প্যাম বা প্রতারণা':'Spam or scam',desc:preferredLanguage==='bn'?'ভুয়া প্রচারণা, প্রতারণা বা বিরক্তিকর পোস্ট':'Fraudulent promotions, scams, or repetitive unwanted content'},{value:'harassment',label:preferredLanguage==='bn'?'হয়রানি বা বুলিং':'Harassment or bullying',desc:preferredLanguage==='bn'?'কাউকে অপমান, ভয় দেখানো বা লক্ষ্য করে আক্রমণ':'Insults, intimidation, or targeted abuse'},{value:'hate',label:preferredLanguage==='bn'?'ঘৃণামূলক বক্তব্য':'Hateful conduct',desc:preferredLanguage==='bn'?'পরিচয় বা গোষ্ঠীকে লক্ষ্য করে বিদ্বেষ':'Content attacking people based on identity or group'},{value:'violence',label:preferredLanguage==='bn'?'সহিংসতা বা বিপজ্জনক কাজ':'Violence or dangerous acts',desc:preferredLanguage==='bn'?'হুমকি, সহিংসতা বা ক্ষতি করার আহ্বান':'Threats, violent content, or calls to cause harm'},{value:'nudity',label:preferredLanguage==='bn'?'নগ্নতা বা যৌন বিষয়বস্তু':'Nudity or sexual content',desc:preferredLanguage==='bn'?'অনুপযুক্ত নগ্ন বা যৌন কনটেন্ট':'Inappropriate nudity or sexual content'},{value:'copyright',label:preferredLanguage==='bn'?'কপিরাইট লঙ্ঘন':'Copyright infringement',desc:preferredLanguage==='bn'?'অনুমতি ছাড়া অন্যের সুরক্ষিত কাজ ব্যবহার':'Use of protected work without permission'},{value:'misinformation',label:preferredLanguage==='bn'?'ভুল বা বিভ্রান্তিকর তথ্য':'False or misleading information',desc:preferredLanguage==='bn'?'ক্ষতিকর মিথ্যা তথ্য বা বিভ্রান্তিকর দাবি':'Harmful false information or misleading claims'},{value:'other',label:preferredLanguage==='bn'?'অন্যান্য':'Other',desc:preferredLanguage==='bn'?'উপরের কোনো কারণের সঙ্গে মেলে না':'A reason not listed above'}].map(item=><label key={item.value} style={{display:'flex',alignItems:'flex-start',gap:11,padding:12,borderRadius:14,border:reportReason===item.value?'2px solid #2563eb':'1px solid #cbd5e1',background:reportReason===item.value?'linear-gradient(145deg,#eff6ff,#dbeafe)':'linear-gradient(145deg,#fff,#edf2f8)',boxShadow:'3px 4px 8px rgba(15,23,42,.08)',cursor:'pointer'}}><input type="radio" name="post-report-reason" value={item.value} checked={reportReason===item.value} onChange={()=>setReportReason(item.value)} style={{marginTop:3,accentColor:'#2563eb'}}/><span style={{display:'grid',gap:3}}><b style={{fontSize:14}}>{item.label}</b><small style={{fontSize:12,color:'#64748b'}}>{item.desc}</small></span></label>)}</div><label style={{display:'grid',gap:7,marginTop:15,fontSize:13,fontWeight:800}}>{preferredLanguage==='bn'?'অতিরিক্ত তথ্য (ঐচ্ছিক)':'Additional details (optional)'}<textarea value={reportDetails} onChange={e=>setReportDetails(e.target.value)} maxLength={1000} rows={3} placeholder={preferredLanguage==='bn'?'প্রয়োজনে সংক্ষেপে বিস্তারিত লিখুন...':'Add any relevant context (optional)...'} style={{width:'100%',resize:'vertical',padding:12,borderRadius:13,border:'1px solid #cbd5e1',background:'#fff',color:'#172033',font:'inherit',fontWeight:400}}/></label><div style={{display:'flex',justifyContent:'flex-end',gap:10,marginTop:17}}><button type="button" className="cancel-btn" onClick={()=>setReportPostTarget(null)}>{preferredLanguage==='bn'?'বাতিল':'Cancel'}</button><button type="button" disabled={busy} onClick={()=>void submitPostReport()} style={{minHeight:44,padding:'10px 17px',display:'inline-flex',alignItems:'center',gap:8,border:'1px solid #b91c1c',borderRadius:13,background:'linear-gradient(145deg,#fb7185,#be123c)',color:'#fff',fontWeight:900,boxShadow:'5px 6px 12px rgba(159,18,57,.25),-2px -2px 6px #fff',cursor:'pointer'}}>{busy?(preferredLanguage==='bn'?'জমা হচ্ছে…':'Submitting…'):(preferredLanguage==='bn'?'রিপোর্ট জমা দিন':'Submit report')}</button></div><small style={{display:'block',marginTop:12,color:'#64748b',fontSize:11,lineHeight:1.5}}>{preferredLanguage==='bn'?'মিথ্যা বা ইচ্ছাকৃতভাবে ভুল রিপোর্ট করবেন না। রিপোর্ট পর্যালোচনা না হওয়া পর্যন্ত অভিযোগকে প্রমাণিত সত্য হিসেবে ধরা হবে না।':'Do not submit false or intentionally misleading reports. A report is an allegation, not a confirmed finding.'}</small></section></div>}
    {reportUserTarget && <div role="presentation" style={{position:'fixed',inset:0,zIndex:2600,display:'grid',placeItems:'center',padding:16,background:'rgba(5,12,24,.72)'}}>
      <section role="dialog" aria-modal="true" aria-labelledby="report-user-title" style={{width:'min(100%,520px)',padding:22,borderRadius:20,background:'#fff',color:'#172033',boxShadow:'0 24px 80px rgba(0,0,0,.3)'}}>
        <h2 id="report-user-title" style={{margin:'0 0 8px',fontSize:21}}>Report user</h2>
        <p style={{margin:'0 0 14px',color:'#64748b',fontSize:13}}>Report {reportUserTarget.display_name||reportUserTarget.username||'this user'} for a possible Community Guidelines violation. Reports are reviewed by the moderation team.</p>
        <label style={{display:'grid',gap:7,fontWeight:750,fontSize:13}}>Reason
          <select value={reportUserReason} onChange={event=>setReportUserReason(event.target.value)} style={{width:'100%',padding:12,borderRadius:12,border:'1px solid #cbd5e1',background:'#fff',color:'#172033',font:'inherit'}}>
            <option value="spam">Spam or scam</option><option value="harassment">Harassment or bullying</option><option value="hate">Hateful content</option><option value="violence">Violence or threats</option><option value="nudity">Sexual or nudity content</option><option value="copyright">Copyright violation</option><option value="misinformation">Harmful misinformation</option><option value="other">Other</option>
          </select>
        </label>
        <label style={{display:'grid',gap:7,marginTop:12,fontWeight:750,fontSize:13}}>Details (optional)
          <textarea value={reportUserDetails} onChange={event=>setReportUserDetails(event.target.value)} maxLength={3000} rows={4} placeholder="Add context to help the moderation team review this report." style={{width:'100%',resize:'vertical',padding:12,borderRadius:12,border:'1px solid #cbd5e1',background:'#fff',color:'#172033',font:'inherit',fontWeight:400}}/>
        </label>
        <div style={{display:'flex',justifyContent:'flex-end',gap:10,marginTop:17}}>
          <button type="button" className="cancel-btn" onClick={()=>setReportUserTarget(null)}>Cancel</button>
          <button type="button" disabled={busy} onClick={()=>void submitUserReport()} style={{minHeight:44,padding:'10px 17px',border:0,borderRadius:12,background:'#b91c1c',color:'#fff',fontWeight:850}}>{busy?'Submitting…':'Submit report'}</button>
        </div>
        <small style={{display:'block',marginTop:12,color:'#64748b',fontSize:11,lineHeight:1.5}}>Do not submit false or intentionally misleading reports. A report is an allegation, not a confirmed finding.</small>
      </section>
    </div>}
    {confirmDialog && <ConfirmActionDialog open={true} title={confirmDialog.title} description={confirmDialog.description} confirmLabel={confirmDialog.confirmLabel} requireText={confirmDialog.requireText} busy={busy || profileDocumentBusy} onCancel={()=>setConfirmDialog(null)} onConfirm={confirmDialog.onConfirm}/>} 
    {needsTermsAcceptance && session && <div role="presentation" style={{position:'fixed',inset:0,zIndex:5000,display:'grid',placeItems:'center',padding:18,background:'rgba(5,13,28,.82)',backdropFilter:'blur(8px)'}}>
      <section role="dialog" aria-modal="true" aria-labelledby="terms-accept-title" style={{width:'min(100%,560px)',maxHeight:'90vh',overflowY:'auto',padding:24,borderRadius:22,background:'#fff',color:'#172033',boxShadow:'0 28px 90px rgba(0,0,0,.35)'}}>
        <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:12,color:'#174b76'}}><ShieldCheck size={24}/><span style={{fontWeight:900,letterSpacing:'.08em',fontSize:12}}>JUSTICE ULM · COMMUNITY SAFETY</span></div>
        <h2 id="terms-accept-title" style={{fontSize:24,lineHeight:1.25,margin:'0 0 10px'}}>Review and accept our community rules</h2>
        <p style={{fontSize:14,lineHeight:1.7,color:'#475569'}}>Before using Justice ULM or creating, uploading, or interacting with community content, please read and accept the Terms of Service and Community Guidelines.</p>
        <div style={{display:'flex',gap:12,flexWrap:'wrap',margin:'16px 0'}}>
          <a href="/terms/" style={{fontWeight:800,color:'#155e91'}}>Read Terms of Service ↗</a>
          <a href="/community-guidelines/" style={{fontWeight:800,color:'#155e91'}}>Read Community Guidelines ↗</a>
        </div>
        <label style={{display:'flex',alignItems:'flex-start',gap:11,padding:14,border:'1px solid #cbd5e1',borderRadius:14,background:termsConsentChecked?'#eff6ff':'#f8fafc',fontSize:14,lineHeight:1.55,cursor:'pointer'}}>
          <input type="checkbox" checked={termsConsentChecked} onChange={event=>setTermsConsentChecked(event.target.checked)} style={{width:18,height:18,marginTop:2,flex:'0 0 auto'}}/>
          <span>I have read and agree to the Justice ULM Terms of Service and Community Guidelines, including the rules for posts, Reels, comments, messages, and respectful conduct.</span>
        </label>
        <button type="button" onClick={()=>void acceptCurrentTerms()} disabled={!termsConsentChecked||termsAcceptBusy} style={{width:'100%',minHeight:48,marginTop:16,border:0,borderRadius:13,background:termsConsentChecked?'#145b91':'#94a3b8',color:'#fff',fontWeight:900,fontSize:15,cursor:termsConsentChecked?'pointer':'not-allowed'}}>{termsAcceptBusy?'Saving acceptance…':'Accept and continue'}</button>
        <button type="button" onClick={async()=>{await supabase?.auth.signOut();setSession(null)}} style={{width:'100%',minHeight:42,marginTop:8,border:'1px solid #cbd5e1',borderRadius:13,background:'#fff',color:'#475569',fontWeight:750}}>Sign out</button>
        <p style={{fontSize:11,lineHeight:1.5,color:'#64748b',margin:'12px 0 0'}}>Your acceptance date and policy version will be saved with your account so we can verify that community rules were accepted.</p>
      </section>
    </div>}
    <footer>© {new Date().getFullYear()} Justice ULM · Your Voice. Your Rights. Your Justice. <span style={{display:'inline-flex',gap:14,marginLeft:12,flexWrap:'wrap'}}><a href="/about/">About</a><a href="/contact/">Contact</a><a href="/terms/">Terms</a><a href="/community-guidelines/">Guidelines</a><a href="/privacy/">Privacy Policy</a></span></footer>
  </div>
}
