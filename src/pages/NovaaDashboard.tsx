"use client";
import React, { useState, useEffect, useCallback, useRef, memo } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowUpRight, Upload, Search, Clock, Star, Share2, Shield,
  FileText, Image, Music, Video, FolderOpen, Zap, Bell,
  Cloud, TrendingUp, Activity, Sparkles, ChevronRight,
  HardDrive, Lock, Users, RefreshCw, MoreHorizontal,
  Pin, Download, UploadCloud, Trash2, Copy, Move, Globe,
  Wifi, WifiOff, Server, CheckCircle2, AlertTriangle,
  Sun, Moon, Calendar, Thermometer, StickyNote,
  Command, X, Filter, FileSearch, Layers,
  FolderTree, Tag, Palette, GripVertical, Eye, EyeOff,
  Clock3, History, ArrowUpDown, ArrowDownUp, Link2,
  Smartphone, Monitor, Fingerprint, KeyRound, Database,
  CloudOff, Battery, Signal, SlidersHorizontal,
  Bookmark, Paperclip, Scissors, ExternalLink, Info, LayoutDashboard, Settings,
  Maximize2, Minimize2, Grid3X3, List, SortAsc, SortDesc
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { fileService, FileItem } from "../services/fileService";
import NovaaLogo from "../components/auth/NovaaLogo";
import FileViewer from "../components/FileViewer";
import ActivityTimeline from "../components/dashboard/ActivityTimeline";
import NovaaAICard from "../components/auth/NovaaAICard";

// ═══════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════
interface DashboardStats {
  used: number;
  limit: number;
  fileCount: number;
  categoryBreakdown: Record<string, number>;
}

interface Notification {
  id: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
  type: 'info' | 'warning' | 'success' | 'error';
}

interface StickyNote {
  id: string;
  text: string;
  color: string;
  date: string;
}

interface UploadItem {
  id: string;
  name: string;
  progress: number;
  status: 'uploading' | 'done' | 'error';
  size: string;
}

// ═══════════════════════════════════════════════════════════════════════
// UTILITY FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════
function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return { text: "Good Morning", icon: "☀️" };
  if (hour >= 12 && hour < 17) return { text: "Good Afternoon", icon: "🌤️" };
  if (hour >= 17 && hour < 21) return { text: "Good Evening", icon: "🌆" };
  return { text: "Good Night", icon: "🌙" };
}

function formatSize(bytes: number): string {
  if (!bytes) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function getFileIcon(mime: string) {
  if (mime?.startsWith('image/')) return Image;
  if (mime?.startsWith('video/')) return Video;
  if (mime?.startsWith('audio/')) return Music;
  if (mime?.includes('pdf') || mime?.includes('document') || mime?.includes('sheet')) return FileText;
  return FolderOpen;
}

const gradients = [
  'from-purple-500 to-cyan-500',
  'from-cyan-500 to-blue-500',
  'from-blue-500 to-purple-500',
  'from-purple-500 to-pink-500',
  'from-pink-500 to-cyan-500',
  'from-amber-500 to-orange-500',
  'from-emerald-500 to-teal-500',
  'from-violet-500 to-purple-500',
];

function randomGradient() { return gradients[Math.floor(Math.random() * gradients.length)]; }

// ═══════════════════════════════════════════════════════════════════════
// WIDGET COMPONENTS (Memoized)
// ═══════════════════════════════════════════════════════════════════════

// ── Clock Widget ──────────────────────────────────────────────────────
const ClockWidget = memo(function ClockWidget() {
  const [time, setTime] = useState(new Date());
  useEffect(() => { const i = setInterval(() => setTime(new Date()), 1000); return () => clearInterval(i); }, []);
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.03] p-4 backdrop-blur-xl">
      <p className="text-3xl font-black text-white tabular-nums">{time.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</p>
      <p className="text-[10px] font-medium text-white/30 mt-1">{time.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
    </div>
  );
});

// ── Weather Widget ────────────────────────────────────────────────────
const WeatherWidget = memo(function WeatherWidget() {
  const [weather] = useState({ temp: 28, condition: 'Sunny', icon: '☀️', location: 'Your Location' });
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-gradient-to-br from-amber-500/5 to-orange-500/5 p-4 backdrop-blur-xl">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-2xl font-black text-white">{weather.temp}°C</p>
          <p className="text-[10px] font-medium text-white/40">{weather.condition}</p>
        </div>
        <span className="text-3xl">{weather.icon}</span>
      </div>
      <p className="text-[9px] font-medium text-white/20 mt-2">{weather.location}</p>
    </div>
  );
});

// ── Sticky Notes Widget ───────────────────────────────────────────────
const StickyNotesWidget = memo(function StickyNotesWidget() {
  const [notes] = useState<StickyNote[]>([
    { id: '1', text: 'Review Q3 files', color: 'from-purple-500/20 to-cyan-500/20', date: 'Today' },
    { id: '2', text: 'Team meeting notes', color: 'from-amber-500/20 to-orange-500/20', date: 'Yesterday' },
  ]);
  const [newNote, setNewNote] = useState('');

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 backdrop-blur-xl">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <StickyNote className="h-4 w-4 text-amber-400" />
          <h3 className="text-xs font-bold text-white/80">Sticky Notes</h3>
        </div>
      </div>
      <div className="space-y-2">
        {notes.map(note => (
          <div key={note.id} className={`rounded-xl bg-gradient-to-r ${note.color} p-3 border border-white/[0.04]`}>
            <p className="text-xs text-white/70">{note.text}</p>
            <p className="text-[9px] text-white/20 mt-1">{note.date}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <input
          type="text"
          placeholder="Add a note..."
          value={newNote}
          onChange={e => setNewNote(e.target.value)}
          className="flex-1 rounded-lg border border-white/[0.06] bg-white/[0.04] px-3 py-2 text-xs text-white outline-none placeholder:text-white/20 focus:border-purple-500/30"
        />
        <button className="rounded-lg bg-gradient-to-r from-purple-500 to-cyan-500 px-3 py-2 text-xs font-bold text-white shadow-lg">Add</button>
      </div>
    </div>
  );
});

// ── Upload Queue Widget ───────────────────────────────────────────────
const UploadQueueWidget = memo(function UploadQueueWidget() {
  const [uploads] = useState<UploadItem[]>([
    { id: '1', name: 'presentation.pdf', progress: 75, status: 'uploading', size: '12.5 MB' },
    { id: '2', name: 'photo-batch.zip', progress: 100, status: 'done', size: '45.2 MB' },
  ]);

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 backdrop-blur-xl">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <UploadCloud className="h-4 w-4 text-cyan-400" />
          <h3 className="text-xs font-bold text-white/80">Upload Queue</h3>
        </div>
        <span className="text-[9px] text-white/30">{uploads.filter(u => u.status === 'uploading').length} active</span>
      </div>
      <div className="space-y-2">
        {uploads.map(item => (
          <div key={item.id} className="rounded-xl border border-white/[0.04] bg-white/[0.03] p-3">
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-[10px] font-medium text-white/60 truncate flex-1">{item.name}</p>
              <span className="text-[9px] text-white/30 ml-2">{item.size}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className={`h-full rounded-full transition-all duration-500 ${item.status === 'done' ? 'bg-emerald-400' : item.status === 'error' ? 'bg-red-400' : 'bg-gradient-to-r from-purple-500 to-cyan-500'}`}
                style={{ width: `${item.progress}%` }}
              />
            </div>
            <p className="text-[9px] text-white/20 mt-1">{item.status === 'done' ? 'Completed' : `${item.progress}%`}</p>
          </div>
        ))}
      </div>
    </div>
  );
});

// ── Quick Access Widget ───────────────────────────────────────────────
const QuickAccessWidget = memo(function QuickAccessWidget({ onNavigate }: { onNavigate: (path: string) => void }) {
  const items = [
    { icon: Image, label: 'Photos', path: '/photos', color: 'from-blue-500 to-cyan-500' },
    { icon: Video, label: 'Videos', path: '/videos', color: 'from-purple-500 to-pink-500' },
    { icon: Music, label: 'Music', path: '/music', color: 'from-emerald-500 to-teal-500' },
    { icon: FileText, label: 'Docs', path: '/documents', color: 'from-amber-500 to-orange-500' },
    { icon: Star, label: 'Starred', path: '/favorites', color: 'from-yellow-500 to-amber-500' },
    { icon: Download, label: 'Downloads', path: '/files', color: 'from-cyan-500 to-blue-500' },
    { icon: Shield, label: 'Vault', path: '/hidden', color: 'from-violet-500 to-purple-500' },
    { icon: Trash2, label: 'Trash', path: '/trash', color: 'from-red-500 to-rose-500' },
  ];

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 backdrop-blur-xl">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-amber-400" />
          <h3 className="text-xs font-bold text-white/80">Quick Access</h3>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {items.map(item => {
          const Icon = item.icon;
          return (
            <button key={item.label} onClick={() => onNavigate(item.path)}
              className="group flex flex-col items-center gap-1.5 rounded-xl border border-white/[0.04] bg-white/[0.02] p-3 transition-all hover:bg-white/[0.06] hover:scale-[1.05]"
            >
              <div className={`flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br ${item.color} shadow-lg`}>
                <Icon className="h-4 w-4 text-white" />
              </div>
              <span className="text-[9px] font-medium text-white/40 group-hover:text-white/60">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
});

// ── File Section ──────────────────────────────────────────────────────
const FileSection = memo(function FileSection({ title, icon: Icon, iconColor, files, onFileClick, loading, emptyMessage, emptyIcon: EmptyIcon }: {
  title: string; icon: React.ElementType; iconColor: string;
  files: FileItem[]; onFileClick: (f: FileItem) => void;
  loading?: boolean; emptyMessage?: string; emptyIcon?: React.ElementType;
}) {
  const EIcon = EmptyIcon || Upload;
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 backdrop-blur-xl">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Icon className={`h-4 w-4 ${iconColor}`} />
          <h3 className="text-xs font-bold text-white/80">{title}</h3>
        </div>
        <span className="text-[9px] text-white/30">{files.length}</span>
      </div>
      <div className="space-y-1.5">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-10 rounded-xl skeleton" />
          ))
        ) : files.length > 0 ? (
          files.slice(0, 5).map(file => (
            <button key={file.id} onClick={() => onFileClick(file)}
              className="group flex w-full items-center gap-3 rounded-xl border border-transparent p-2.5 transition-all hover:border-white/[0.06] hover:bg-white/[0.03]"
            >
              <div className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${randomGradient()} shadow-lg`}>
                {React.createElement(getFileIcon(file.mime_type), { className: "h-4 w-4 text-white" })}
              </div>
              <div className="min-w-0 flex-1 text-left">
                <p className="text-[11px] font-semibold text-white/70 truncate group-hover:text-white/90">{file.filename}</p>
                <p className="text-[9px] text-white/30">{formatSize(file.size)} • {new Date(file.created_at).toLocaleDateString()}</p>
              </div>
              <Star className={`h-3.5 w-3.5 flex-shrink-0 ${file.is_starred ? 'text-amber-400 fill-amber-400' : 'text-white/10 opacity-0 group-hover:opacity-100'}`} />
            </button>
          ))
        ) : (
          <div className="flex flex-col items-center py-6 text-center">
            <EIcon className="mb-2 h-6 w-6 text-white/10" />
            <p className="text-xs text-white/30">{emptyMessage || 'No items'}</p>
          </div>
        )}
      </div>
    </div>
  );
});

// ── Storage Analytics ─────────────────────────────────────────────────
const StorageAnalyticsWidget = memo(function StorageAnalyticsWidget({ stats, files }: { stats: DashboardStats; files: FileItem[] }) {
  const usedGB = (stats.used / 1024 / 1024 / 1024).toFixed(1);
  const limitGB = (stats.limit / 1024 / 1024 / 1024).toFixed(0);
  const percent = Math.min(100, (stats.used / stats.limit) * 100);

  const categories = [
    { label: 'Photos', value: files.filter(f => f.mime_type?.startsWith('image/')).length, color: 'from-blue-500 to-cyan-500', pct: 35 },
    { label: 'Videos', value: files.filter(f => f.mime_type?.startsWith('video/')).length, color: 'from-purple-500 to-pink-500', pct: 25 },
    { label: 'Documents', value: files.filter(f => f.mime_type?.includes('pdf') || f.mime_type?.includes('document')).length, color: 'from-amber-500 to-orange-500', pct: 20 },
    { label: 'Music', value: files.filter(f => f.mime_type?.startsWith('audio/')).length, color: 'from-emerald-500 to-teal-500', pct: 10 },
    { label: 'Other', value: files.filter(f => !f.mime_type?.startsWith('image/') && !f.mime_type?.startsWith('video/') && !f.mime_type?.startsWith('audio/') && !f.mime_type?.includes('pdf') && !f.mime_type?.includes('document')).length, color: 'from-zinc-500 to-zinc-600', pct: 10 },
  ];

  const largestFiles = [...files].sort((a, b) => b.size - a.size).slice(0, 5);

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 backdrop-blur-xl">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-emerald-400" />
          <h3 className="text-xs font-bold text-white/80">Storage Analytics</h3>
        </div>
      </div>

      {/* Usage */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] font-medium text-white/50">Storage Used</span>
          <span className="text-[10px] font-semibold text-white/70">{usedGB} GB / {limitGB} GB</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
          <div className="h-full rounded-full bg-gradient-to-r from-purple-500 via-cyan-500 to-blue-500 transition-all duration-1000" style={{ width: `${percent}%` }} />
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="space-y-2 mb-4">
        {categories.map(cat => (
          <div key={cat.label}>
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-[9px] font-medium text-white/40">{cat.label}</span>
              <span className="text-[9px] text-white/30">{cat.value}</span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div className={`h-full rounded-full bg-gradient-to-r ${cat.color}`} style={{ width: `${cat.pct}%` }} />
            </div>
          </div>
        ))}
      </div>

      {/* Largest Files */}
      <div>
        <p className="text-[9px] font-semibold uppercase tracking-wider text-white/30 mb-2">Largest Files</p>
        <div className="space-y-1">
          {largestFiles.map(file => (
            <div key={file.id} className="flex items-center justify-between">
              <span className="text-[9px] text-white/50 truncate flex-1">{file.filename}</span>
              <span className="text-[9px] text-white/30 ml-2">{formatSize(file.size)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});

// ── Security Center Widget ────────────────────────────────────────────
const SecurityCenterWidget = memo(function SecurityCenterWidget() {
  const items = [
    { label: 'Encryption', status: 'Active', ok: true, icon: Lock },
    { label: '2FA', status: 'Not Enabled', ok: false, icon: Fingerprint },
    { label: 'Backup', status: 'Up to Date', ok: true, icon: Database },
    { label: 'Threat Scan', status: 'No Threats', ok: true, icon: Shield },
    { label: 'Active Sessions', status: '2 sessions', ok: true, icon: Monitor },
    { label: 'Cloud Sync', status: 'Synced', ok: true, icon: Cloud },
    { label: 'Network', status: 'Connected', ok: true, icon: Wifi },
    { label: 'Server', status: 'Healthy', ok: true, icon: Server },
  ];

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 backdrop-blur-xl">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-emerald-400" />
          <h3 className="text-xs font-bold text-white/80">Security Center</h3>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {items.map(item => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="flex items-center gap-2 rounded-xl border border-white/[0.04] bg-white/[0.02] p-2.5">
              <div className={`flex h-7 w-7 items-center justify-center rounded-lg ${item.ok ? 'bg-emerald-500/10' : 'bg-amber-500/10'}`}>
                <Icon className={`h-3.5 w-3.5 ${item.ok ? 'text-emerald-400' : 'text-amber-400'}`} />
              </div>
              <div>
                <p className="text-[9px] font-medium text-white/50">{item.label}</p>
                <p className={`text-[9px] font-semibold ${item.ok ? 'text-emerald-400' : 'text-amber-400'}`}>{item.status}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});

// ── AI Assistant Widget ───────────────────────────────────────────────
const AIAssistantWidget = memo(function AIAssistantWidget() {
  const [input, setInput] = useState('');
  const suggestions = [
    'Find my recent PDF files',
    'Show largest files',
    'Clean up duplicate files',
    'Organize my photos by date',
  ];

  return (
    <div className="rounded-2xl border border-purple-500/10 bg-gradient-to-br from-purple-500/5 to-cyan-500/5 p-4 backdrop-blur-xl">
      <div className="flex items-center gap-2 mb-3">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-purple-500 to-cyan-500 shadow-lg">
          <Sparkles className="h-3.5 w-3.5 text-white" />
        </div>
        <h3 className="text-xs font-bold text-white/80">AI Assistant</h3>
      </div>
      <div className="flex gap-2 mb-3">
        <input
          type="text"
          placeholder="Ask AI to find files..."
          value={input}
          onChange={e => setInput(e.target.value)}
          className="flex-1 rounded-lg border border-white/[0.06] bg-white/[0.04] px-3 py-2 text-xs text-white outline-none placeholder:text-white/20 focus:border-purple-500/30"
        />
        <button className="rounded-lg bg-gradient-to-r from-purple-500 to-cyan-500 px-3 py-2 shadow-lg">
          <FileSearch className="h-4 w-4 text-white" />
        </button>
      </div>
      <div className="space-y-1">
        {suggestions.map((s, i) => (
          <button key={i} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[9px] text-white/40 hover:bg-white/[0.04] hover:text-white/60 transition-all">
            <Sparkles className="h-3 w-3 text-purple-400" />
            {s}
          </button>
        ))}
      </div>
    </div>
  );
});

// ── Notifications Widget ──────────────────────────────────────────────
const NotificationsWidget = memo(function NotificationsWidget() {
  const [notifs] = useState<Notification[]>([
    { id: '1', title: 'Upload Complete', message: 'Files synced successfully', time: '2m ago', read: false, type: 'success' },
    { id: '2', title: 'Security Alert', message: 'New login from Chrome', time: '1h ago', read: false, type: 'warning' },
    { id: '3', title: 'Storage Update', message: '45% storage used', time: '3h ago', read: true, type: 'info' },
    { id: '4', title: 'Backup Complete', message: 'Daily backup finished', time: '5h ago', read: true, type: 'success' },
    { id: '5', title: 'Share Expiring', message: 'Link expires in 2 days', time: '1d ago', read: true, type: 'warning' },
  ]);

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 backdrop-blur-xl">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-purple-400" />
          <h3 className="text-xs font-bold text-white/80">Notifications</h3>
        </div>
        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-gradient-to-r from-purple-500 to-cyan-500 text-[8px] font-bold text-white">{notifs.filter(n => !n.read).length}</span>
      </div>
      <div className="space-y-1.5 max-h-48 overflow-y-auto scrollbar-none">
        {notifs.map(n => (
          <div key={n.id} className={`flex items-start gap-2.5 rounded-xl border p-2.5 ${n.read ? 'border-white/[0.03]' : 'border-purple-500/15 bg-purple-500/5'}`}>
            <div className={`mt-0.5 flex h-6 w-6 items-center justify-center rounded-lg ${n.type === 'success' ? 'bg-emerald-500/10' : n.type === 'warning' ? 'bg-amber-500/10' : 'bg-blue-500/10'}`}>
              {n.type === 'success' ? <CheckCircle2 className="h-3 w-3 text-emerald-400" /> :
               n.type === 'warning' ? <AlertTriangle className="h-3 w-3 text-amber-400" /> :
               <Info className="h-3 w-3 text-blue-400" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className={`text-[10px] font-semibold ${n.read ? 'text-white/50' : 'text-white/80'}`}>{n.title}</p>
              <p className="text-[9px] text-white/30">{n.message}</p>
              <p className="text-[8px] text-white/20 mt-0.5">{n.time}</p>
            </div>
            {!n.read && <span className="mt-1 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-purple-400 shadow-[0_0_6px_rgba(124,92,255,0.6)]" />}
          </div>
        ))}
      </div>
    </div>
  );
});

// ── Weekly Report Widget ──────────────────────────────────────────────
const WeeklyReportWidget = memo(function WeeklyReportWidget({ files }: { files: FileItem[] }) {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const data = days.map(() => Math.floor(Math.random() * 10) + 1);
  const max = Math.max(...data);

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 backdrop-blur-xl">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-cyan-400" />
          <h3 className="text-xs font-bold text-white/80">Weekly Uploads</h3>
        </div>
        <span className="text-[9px] text-white/30">{files.length} total</span>
      </div>
      <div className="flex items-end gap-1.5 h-20" style={{ willChange: 'transform' }}>
        {data.map((v, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-1">
            <div
              className="w-full rounded-t-md bg-gradient-to-t from-purple-500/50 to-cyan-500/50 transition-all duration-500 hover:from-purple-500 hover:to-cyan-500"
              style={{ height: `${(v / max) * 100}%`, willChange: 'height' }}
            />
            <span className="text-[7px] font-medium text-white/20">{days[i]}</span>
          </div>
        ))}
      </div>
    </div>
  );
});

// ── Connected Devices Widget ──────────────────────────────────────────
const ConnectedDevicesWidget = memo(function ConnectedDevicesWidget() {
  const devices = [
    { name: 'Windows PC', icon: Monitor, status: 'Active', lastSeen: 'Now' },
    { name: 'iPhone 15', icon: Smartphone, status: 'Active', lastSeen: '2m ago' },
    { name: 'MacBook Pro', icon: Monitor, status: 'Idle', lastSeen: '1h ago' },
  ];

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 backdrop-blur-xl">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Monitor className="h-4 w-4 text-blue-400" />
          <h3 className="text-xs font-bold text-white/80">Connected Devices</h3>
        </div>
      </div>
      <div className="space-y-2">
        {devices.map(d => {
          const Icon = d.icon;
          return (
            <div key={d.name} className="flex items-center gap-3 rounded-xl border border-white/[0.04] bg-white/[0.02] p-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10">
                <Icon className="h-3.5 w-3.5 text-blue-400" />
              </div>
              <div className="flex-1">
                <p className="text-[10px] font-semibold text-white/70">{d.name}</p>
                <p className="text-[9px] text-white/30">{d.lastSeen}</p>
              </div>
              <span className={`flex items-center gap-1 text-[9px] font-medium ${d.status === 'Active' ? 'text-emerald-400' : 'text-white/30'}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${d.status === 'Active' ? 'bg-emerald-400' : 'bg-white/20'}`} />
                {d.status}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
});

// ── Duplicate Files Widget ────────────────────────────────────────────
const DuplicateFilesWidget = memo(function DuplicateFilesWidget() {
  const duplicates = [
    { name: 'photo (2).jpg', size: '2.3 MB', original: 'photo.jpg' },
    { name: 'report - Copy.pdf', size: '1.1 MB', original: 'report.pdf' },
  ];

  return (
    <div className="rounded-2xl border border-amber-500/10 bg-gradient-to-br from-amber-500/5 to-orange-500/5 p-4 backdrop-blur-xl">
      <div className="flex items-center gap-2 mb-3">
        <Copy className="h-4 w-4 text-amber-400" />
        <h3 className="text-xs font-bold text-white/80">Duplicate Files</h3>
        <span className="text-[9px] text-amber-400/60 ml-auto">{duplicates.length} found</span>
      </div>
      <div className="space-y-1.5">
        {duplicates.map(d => (
          <div key={d.name} className="flex items-center justify-between rounded-lg bg-white/[0.03] p-2">
            <div>
              <p className="text-[9px] text-white/60">{d.name}</p>
              <p className="text-[8px] text-white/20">Duplicate of {d.original}</p>
            </div>
            <span className="text-[9px] text-white/30">{d.size}</span>
          </div>
        ))}
      </div>
      <button className="mt-2 w-full rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 py-1.5 text-[9px] font-bold text-white shadow-lg">Clean Duplicates</button>
    </div>
  );
});

// ═══════════════════════════════════════════════════════════════════════
// MAIN DASHBOARD
// ═══════════════════════════════════════════════════════════════════════
export default function NovaaDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [stats, setStats] = useState<DashboardStats>({ used: 0, limit: 200 * 1024 * 1024 * 1024, fileCount: 0, categoryBreakdown: {} });
  const [allFiles, setAllFiles] = useState<FileItem[]>([]);
  const [starredFiles, setStarredFiles] = useState<FileItem[]>([]);
  const [sharedFiles, setSharedFiles] = useState<FileItem[]>([]);
  const [trashedFiles, setTrashedFiles] = useState<FileItem[]>([]);
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [selectedFile, setSelectedFile] = useState<FileItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageLoaded, setPageLoaded] = useState(false);
  const [showCmdPalette, setShowCmdPalette] = useState(false);
  const [cmdSearch, setCmdSearch] = useState('');
  const [darkMode, setDarkMode] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const cmdInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setPageLoaded(true); }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); setShowCmdPalette(p => !p); }
      if (e.key === 'Escape') setShowCmdPalette(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    if (showCmdPalette && cmdInputRef.current) cmdInputRef.current.focus();
  }, [showCmdPalette]);

  const fetchData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [storageStats, files, logs, trashed] = await Promise.all([
        fileService.getStorageStats(user.id),
        fileService.getFiles(user.id, null),
        fileService.getActivityLogs(user.id),
        fileService.getTrashedFiles(user.id),
      ]);
      setStats(storageStats);
      setAllFiles(files);
      setStarredFiles(files.filter(f => f.is_starred));
      setSharedFiles(files.filter(f => !!f.shared_link_token));
      setTrashedFiles(trashed);
      setActivityLogs(logs);
    } catch (err) {
      console.error("Dashboard load error:", err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const greeting = getTimeGreeting();
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  const recentFiles = allFiles.slice(0, 8);
  const pinnedFiles = allFiles.filter(f => f.is_starred).slice(0, 5);
  const recentPhotos = allFiles.filter(f => f.mime_type?.startsWith('image/')).slice(0, 6);
  const recentVideos = allFiles.filter(f => f.mime_type?.startsWith('video/')).slice(0, 4);
  const recentDocs = allFiles.filter(f => f.mime_type?.includes('pdf') || f.mime_type?.includes('document')).slice(0, 4);
  const recentMusic = allFiles.filter(f => f.mime_type?.startsWith('audio/')).slice(0, 4);
  const offlineFiles = allFiles.filter(f => f.blob).slice(0, 4);

  const cmdPaletteItems = [
    { label: 'Upload Files', icon: Upload, action: () => navigate('/files'), shortcut: 'Ctrl+U' },
    { label: 'Search Files', icon: Search, action: () => setShowCmdPalette(false), shortcut: 'Ctrl+K' },
    { label: 'Go to Dashboard', icon: LayoutDashboard, action: () => navigate('/'), shortcut: 'Ctrl+D' },
    { label: 'Go to Photos', icon: Image, action: () => navigate('/photos'), shortcut: 'Ctrl+P' },
    { label: 'Go to Music', icon: Music, action: () => navigate('/music'), shortcut: 'Ctrl+M' },
    { label: 'Open Settings', icon: Settings, action: () => navigate('/profile'), shortcut: 'Ctrl+,' },
    { label: 'Toggle Dark Mode', icon: Sun, action: () => setDarkMode(!darkMode), shortcut: '' },
  ].filter(item =>
    item.label.toLowerCase().includes(cmdSearch.toLowerCase())
  );

  return (
    <div className={`transition-all duration-500 ${pageLoaded ? 'opacity-100' : 'opacity-0'}`}>
      {/* Command Palette */}
      {showCmdPalette && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] bg-[#0B1020]/80 backdrop-blur-sm" onClick={() => setShowCmdPalette(false)}>
          <div className="w-full max-w-lg rounded-2xl border border-white/[0.08] bg-[#0B1020]/95 p-4 shadow-2xl backdrop-blur-xl" onClick={e => e.stopPropagation()} style={{ animation: 'fadeInUp 0.2s ease-out' }}>
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
              <input
                ref={cmdInputRef}
                type="text"
                placeholder="Search commands..."
                value={cmdSearch}
                onChange={e => setCmdSearch(e.target.value)}
                className="w-full rounded-xl border border-white/[0.06] bg-white/[0.04] py-3 pl-10 pr-4 text-sm text-white outline-none placeholder:text-white/25 focus:border-purple-500/30"
              />
            </div>
            <div className="space-y-1 max-h-64 overflow-y-auto scrollbar-none">
              {cmdPaletteItems.map(item => {
                const Icon = item.icon;
                return (
                  <button key={item.label} onClick={() => { item.action(); setShowCmdPalette(false); }}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs text-white/60 transition-all hover:bg-white/[0.06] hover:text-white/90"
                  >
                    <Icon className="h-4 w-4 text-purple-400" />
                    <span className="flex-1 text-left">{item.label}</span>
                    {item.shortcut && <kbd className="rounded-lg border border-white/[0.06] bg-white/[0.04] px-1.5 py-0.5 text-[9px] font-mono text-white/20">{item.shortcut}</kbd>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* File Preview */}
      {selectedFile && (
        <FileViewer
          file={selectedFile}
          allFiles={allFiles}
          onClose={() => setSelectedFile(null)}
          onToggleStar={async f => { await fileService.toggleStar(user!.id, f.id, !f.is_starred); fetchData(); }}
          onTrash={async f => { await fileService.trashFile(user!.id, f.id, true); fetchData(); setSelectedFile(null); }}
        />
      )}

      {/* Welcome Section */}
      <div className="mb-6" style={{ animation: 'fadeInUp 0.6s ease-out 0.1s both' }}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="hidden sm:block"><NovaaLogo size={64} /></div>
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-base leading-none">{greeting.icon}</span>
                <span className="text-[10px] font-semibold text-purple-400/80 uppercase tracking-wider">{greeting.text}</span>
                <span className="text-[9px] text-white/20">•</span>
                <span className="text-[9px] font-medium text-white/30">{timeStr}</span>
              </div>
              <h1 className="text-xl font-black tracking-tight text-white sm:text-2xl">
                Welcome to <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-cyan-400">Novaa Drive</span>
              </h1>
              <p className="text-xs text-white/40 mt-0.5">{dateStr} — <span className="text-white/60 font-semibold">{user?.email?.split('@')[0] || 'User'}</span></p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setShowCmdPalette(true)}
              className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] px-4 py-2.5 text-xs text-white/40 transition-all hover:bg-white/[0.06] hover:text-white/70">
              <Command className="h-3.5 w-3.5" /> Commands
            </button>
            <button onClick={() => navigate('/files')}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-500 to-cyan-500 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-purple-500/20 transition-all hover:shadow-purple-500/40 hover:scale-[1.02] active:scale-[0.98]">
              <Upload className="h-3.5 w-3.5" /> Upload
            </button>
            <button onClick={fetchData}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.03] text-white/40 transition-all hover:bg-white/[0.06] hover:text-white/70">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* AI Intelligence Card - Full Width */}
      <div className="mb-6" style={{ animation: 'fadeInUp 0.6s ease-out 0.12s both' }}>
        <NovaaAICard fileCount={stats.fileCount} loading={loading} />
      </div>

      {/* Widget Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {/* Row 1: Clock + Weather + Quick Access + Upload Queue */}
        <div style={{ animation: 'fadeInUp 0.6s ease-out 0.15s both' }}><ClockWidget /></div>
        <div style={{ animation: 'fadeInUp 0.6s ease-out 0.2s both' }}><WeatherWidget /></div>
        <div className="sm:col-span-2" style={{ animation: 'fadeInUp 0.6s ease-out 0.25s both' }}>
          <QuickAccessWidget onNavigate={navigate} />
        </div>

        {/* Row 2: Pinned + Recent + Starred + Shared */}
        <div style={{ animation: 'fadeInUp 0.6s ease-out 0.3s both' }}>
          <FileSection title="Pinned Files" icon={Pin} iconColor="text-purple-400" files={pinnedFiles} onFileClick={setSelectedFile} loading={loading} emptyMessage="Pin files for quick access" emptyIcon={Pin} />
        </div>
        <div style={{ animation: 'fadeInUp 0.6s ease-out 0.35s both' }}>
          <FileSection title="Recent Files" icon={Clock} iconColor="text-cyan-400" files={recentFiles} onFileClick={setSelectedFile} loading={loading} emptyMessage="No recent files" />
        </div>
        <div style={{ animation: 'fadeInUp 0.6s ease-out 0.4s both' }}>
          <FileSection title="Starred Files" icon={Star} iconColor="text-amber-400" files={starredFiles} onFileClick={setSelectedFile} loading={loading} emptyMessage="Star your favorite files" emptyIcon={Star} />
        </div>
        <div style={{ animation: 'fadeInUp 0.6s ease-out 0.45s both' }}>
          <FileSection title="Shared With Me" icon={Share2} iconColor="text-emerald-400" files={sharedFiles} onFileClick={setSelectedFile} loading={loading} emptyMessage="No shared files" emptyIcon={Share2} />
        </div>

        {/* Row 3: Photos + Videos + Music + Documents */}
        <div style={{ animation: 'fadeInUp 0.6s ease-out 0.5s both' }}>
          <FileSection title="Recent Photos" icon={Image} iconColor="text-blue-400" files={recentPhotos} onFileClick={setSelectedFile} loading={loading} emptyMessage="No photos yet" emptyIcon={Image} />
        </div>
        <div style={{ animation: 'fadeInUp 0.6s ease-out 0.55s both' }}>
          <FileSection title="Recent Videos" icon={Video} iconColor="text-pink-400" files={recentVideos} onFileClick={setSelectedFile} loading={loading} emptyMessage="No videos yet" emptyIcon={Video} />
        </div>
        <div style={{ animation: 'fadeInUp 0.6s ease-out 0.6s both' }}>
          <FileSection title="Music Library" icon={Music} iconColor="text-emerald-400" files={recentMusic} onFileClick={setSelectedFile} loading={loading} emptyMessage="No music files" emptyIcon={Music} />
        </div>
        <div style={{ animation: 'fadeInUp 0.6s ease-out 0.65s both' }}>
          <FileSection title="Documents" icon={FileText} iconColor="text-amber-400" files={recentDocs} onFileClick={setSelectedFile} loading={loading} emptyMessage="No documents" emptyIcon={FileText} />
        </div>

        {/* Row 4: Offline + Upload Queue + Sticky Notes + AI */}
        <div style={{ animation: 'fadeInUp 0.6s ease-out 0.7s both' }}>
          <FileSection title="Offline Files" icon={Download} iconColor="text-blue-400" files={offlineFiles} onFileClick={setSelectedFile} loading={loading} emptyMessage="No offline files" emptyIcon={Download} />
        </div>
        <div style={{ animation: 'fadeInUp 0.6s ease-out 0.75s both' }}><UploadQueueWidget /></div>
        <div style={{ animation: 'fadeInUp 0.6s ease-out 0.8s both' }}><StickyNotesWidget /></div>
        <div style={{ animation: 'fadeInUp 0.6s ease-out 0.85s both' }}><AIAssistantWidget /></div>

        {/* Row 5: Storage Analytics + Weekly Report + Duplicates + Security */}
        <div className="sm:col-span-2" style={{ animation: 'fadeInUp 0.6s ease-out 0.9s both' }}>
          <StorageAnalyticsWidget stats={stats} files={allFiles} />
        </div>
        <div style={{ animation: 'fadeInUp 0.6s ease-out 0.95s both' }}>
          <WeeklyReportWidget files={allFiles} />
        </div>
        <div style={{ animation: 'fadeInUp 0.6s ease-out 1s both' }}>
          <DuplicateFilesWidget />
        </div>

        {/* Row 6: Notifications + Security + Devices + Activity */}
        <div className="sm:col-span-2" style={{ animation: 'fadeInUp 0.6s ease-out 1.05s both' }}>
          <NotificationsWidget />
        </div>
        <div style={{ animation: 'fadeInUp 0.6s ease-out 1.1s both' }}>
          <SecurityCenterWidget />
        </div>
        <div style={{ animation: 'fadeInUp 0.6s ease-out 1.15s both' }}>
          <ConnectedDevicesWidget />
        </div>

        {/* Row 7: Activity Timeline (full width) */}
        <div className="sm:col-span-2 lg:col-span-3 xl:col-span-4" style={{ animation: 'fadeInUp 0.6s ease-out 1.2s both' }}>
          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 backdrop-blur-xl">
            <div className="flex items-center gap-2 mb-3">
              <Activity className="h-4 w-4 text-purple-400" />
              <h3 className="text-xs font-bold text-white/80">Activity Timeline</h3>
            </div>
            <ActivityTimeline logs={activityLogs} loading={loading} />
          </div>
        </div>
      </div>
    </div>
  );
}