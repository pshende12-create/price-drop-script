import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Film,
  Flame,
  Globe,
  Newspaper,
  Play,
  Rss,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AutoBlogConfig,
  AutoBlogPost,
  AutoBlogState,
  BlogLanguageStyle,
  BlogSlotHour,
  BlogTopicId,
  SaleSeasonEvent,
} from '../types/market';
import {
  BLOG_SLOT_HOURS,
  BLOG_TOPIC_META,
  buildBloggerPostHtml,
  buildGoogleAppsScriptCode,
  detectSaleSeasons,
  getNextIstSlot,
  SLOT_HOUR_LABELS,
} from '../utils/autoBlogEngine';
import { generateCopyrightFreeDealVideo } from '../utils/dealVideoGenerator';
import { formatINR } from '../utils/pricing';

interface AutoBlogViewProps {
  onToast: (message: string) => void;
}

type AutoBlogSubTab = 'posts' | 'schedule' | 'blogger';

const ALL_TOPICS: BlogTopicId[] = [
  'price_drop',
  'top_10_products',
  'unique_products',
  'deals_offers',
  'coupons_offers',
  'one_rupee_loot',
  'seasonal_sale',
];

function formatHoursMinutesCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export function AutoBlogView({ onToast }: AutoBlogViewProps) {
  const [subTab, setSubTab] = useState<AutoBlogSubTab>('posts');
  const [state, setState] = useState<AutoBlogState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Generator controls
  const [genTopic, setGenTopic] = useState<BlogTopicId>('price_drop');
  const [genStyle, setGenStyle] = useState<BlogLanguageStyle>('hinglish');
  const [generatingMode, setGeneratingMode] = useState<'ai' | 'catalog' | null>(null);
  const [genError, setGenError] = useState<string | null>(null);

  // Preview & Video modal state
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [videoGeneratingId, setVideoGeneratingId] = useState<string | null>(null);
  const [videoProgress, setVideoProgress] = useState<number>(0);
  const [generatedVideos, setGeneratedVideos] = useState<
    Record<string, { objectUrl: string; filename: string }>
  >({});

  // Blogger config form state
  const [blogTitle, setBlogTitle] = useState('');
  const [blogTagline, setBlogTagline] = useState('');
  const [bloggerUrl, setBloggerUrl] = useState('');
  const [bloggerBlogId, setBloggerBlogId] = useState('');
  const [mail2BloggerEmail, setMail2BloggerEmail] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  const publicOrigin =
    typeof window !== 'undefined' ? window.location.origin : '';
  const liveBlogUrl = publicOrigin ? `${publicOrigin}/blog` : '/blog';
  const rssFeedUrl = publicOrigin
    ? `${publicOrigin}/api/autoblog/feed.xml`
    : '/api/autoblog/feed.xml';
  const jsonFeedUrl = publicOrigin
    ? `${publicOrigin}/api/autoblog/feed.json`
    : '/api/autoblog/feed.json';
  const bloggerImportUrl = '/api/autoblog/blogger-export.xml';

  const loadAutoBlog = useCallback(async () => {
    try {
      const res = await fetch('/api/autoblog');
      if (!res.ok) throw new Error('Unable to load Auto-Blogger studio.');
      const data = (await res.json()) as AutoBlogState;
      setState(data);
      setBlogTitle(data.config.blogTitle);
      setBlogTagline(data.config.blogTagline);
      setBloggerUrl(data.config.bloggerUrl);
      setBloggerBlogId(data.config.bloggerBlogId);
      setMail2BloggerEmail(data.config.mail2BloggerEmail);
      setWebhookUrl(data.config.webhookUrl);
      setGenStyle(data.config.languageStyle);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Auto-Blogger.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAutoBlog();
  }, [loadAutoBlog]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const nextSlot = useMemo(
    () => getNextIstSlot(nowMs, state?.config.slotTopics),
    [nowMs, state?.config.slotTopics]
  );

  const saleSeasons: SaleSeasonEvent[] = useMemo(
    () => detectSaleSeasons(nowMs),
    [nowMs]
  );

  const appsScriptCode = useMemo(
    () =>
      buildGoogleAppsScriptCode({
        publicBaseUrl: publicOrigin || 'https://your-app-url.run.app',
        mail2BloggerEmail: mail2BloggerEmail || state?.config.mail2BloggerEmail,
        bloggerBlogId: bloggerBlogId || state?.config.bloggerBlogId,
      }),
    [
      publicOrigin,
      mail2BloggerEmail,
      bloggerBlogId,
      state?.config.mail2BloggerEmail,
      state?.config.bloggerBlogId,
    ]
  );

  const copyText = async (text: string, key: string, toastMsg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onToast(toastMsg);
      setTimeout(() => setCopiedKey(null), 2400);
    } catch {
      onToast('Copy failed — please select and copy manually.');
    }
  };

  const handleGeneratePost = async (useAi: boolean) => {
    setGeneratingMode(useAi ? 'ai' : 'catalog');
    setGenError(null);
    try {
      const res = await fetch('/api/autoblog/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicId: genTopic,
          languageStyle: genStyle,
          useAi,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Failed to generate blog post.');
      }
      setState(body.state as AutoBlogState);
      onToast(
        useAi
          ? `AI post published to live blog: "${body.post?.title ?? 'New post'}"`
          : `New deal post published: "${body.post?.title ?? 'New post'}"`
      );
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Unable to generate post.');
    } finally {
      setGeneratingMode(null);
    }
  };

  const handleDeletePost = async (postId: string) => {
    const res = await fetch(`/api/autoblog/posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const next = (await res.json()) as AutoBlogState;
      setState(next);
      onToast('Post removed from Auto-Blogger feed.');
    }
  };

  const handleUpdateConfig = async (
    patch: Partial<AutoBlogConfig>,
    successMsg: string
  ) => {
    setSavingConfig(true);
    try {
      const res = await fetch('/api/autoblog/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Unable to save Blogger settings.');
      }
      setState(body as AutoBlogState);
      onToast(successMsg);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save config.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveBloggerForm = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleUpdateConfig(
      {
        blogTitle: blogTitle.trim(),
        blogTagline: blogTagline.trim(),
        bloggerUrl: bloggerUrl.trim(),
        bloggerBlogId: bloggerBlogId.trim(),
        mail2BloggerEmail: mail2BloggerEmail.trim(),
        webhookUrl: webhookUrl.trim(),
      },
      'Blogger.com auto-publish settings saved.'
    );
  };

  const handleSlotTopicChange = async (slot: BlogSlotHour, topicId: BlogTopicId) => {
    if (!state) return;
    const nextMap = { ...state.config.slotTopics, [slot]: topicId };
    await handleUpdateConfig(
      { slotTopics: nextMap },
      `Updated ${SLOT_HOUR_LABELS[slot]} slot to ${BLOG_TOPIC_META[topicId].shortLabel}.`
    );
  };

  const handleRenderDealVideo = async (post: AutoBlogPost) => {
    setVideoGeneratingId(post.id);
    setVideoProgress(5);
    try {
      const result = await generateCopyrightFreeDealVideo(post, (pct) =>
        setVideoProgress(pct)
      );
      setGeneratedVideos((prev) => ({ ...prev, [post.id]: result }));
      onToast(`Copyright-free HD promo video ready for "${post.topicLabel}"!`);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Unable to generate HD deal video.'
      );
    } finally {
      setVideoGeneratingId(null);
      setVideoProgress(0);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-28 rounded-lg border border-slate-200 bg-white animate-pulse" />
        <div className="h-80 rounded-lg border border-slate-200 bg-white animate-pulse" />
      </div>
    );
  }

  if (error || !state) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-red-200 bg-red-50 p-5 flex items-center justify-between gap-3 text-sm text-red-800"
      >
        <span>{error || 'Auto-Blogger state unavailable.'}</span>
        <button
          type="button"
          onClick={loadAutoBlog}
          className="text-xs font-semibold underline"
        >
          Retry
        </button>
      </div>
    );
  }

  const topSeason = saleSeasons[0];

  return (
    <section
      aria-label="Automatic 3-hour Blogger.com publishing engine"
      data-testid="autoblog-view"
      className="space-y-5"
    >
      {/* Hero Banner: Live Public Blog Link + Next 3-Hour IST Slot */}
      <div className="rounded-lg border border-orange-200 bg-white p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Newspaper className="h-5 w-5 text-[#EA580C]" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Blogger.com 3-Hour Auto-Post Engine &amp; Live Deals Blog
              </h2>
              <span className="text-xs font-semibold text-[#15803D]">
                {state.config.autoPublishEnabled ? '24/7 Scheduler ON' : 'Paused'}
              </span>
            </div>
            <p className="text-xs text-slate-600 max-w-2xl">
              Auto-publishes every 3 hours (12 AM, 3 AM, 6 AM, 9 AM, 12 PM, 3 PM, 6 PM, 9 PM IST) across Price Drops, Top 10 Products, Unique Finds, Deals, Coupons, ₹1 Loot &amp; Offer Seasons — with 100% copyright-free studio visuals &amp; HD video reels.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {state.config.bloggerUrl && (
              <a
                href={state.config.bloggerUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="open-blogger-com-btn"
                className="inline-flex h-10 items-center gap-1.5 rounded-md bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
                <span>Open Blogger.com</span>
              </a>
            )}
            <a
              href={liveBlogUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="open-live-blog-btn"
              className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#EA580C] px-4 text-xs font-semibold text-white hover:bg-[#C2410C] transition-colors whitespace-nowrap"
            >
              <Globe className="h-4 w-4" aria-hidden="true" />
              <span>Open Live Blog</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={() =>
                copyText(
                  liveBlogUrl,
                  'live-blog-link',
                  'Live shareable blog link copied!'
                )
              }
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              {copiedKey === 'live-blog-link' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                  <span>Link Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Blog Link</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Status Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-slate-200 border border-slate-200 rounded-md overflow-hidden text-xs">
          <div className="bg-slate-50/70 px-3.5 py-2.5">
            <p className="text-[11px] text-slate-500">Next 3-Hour IST Auto-Post</p>
            <p className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900">
              {nextSlot.nextSlotLabel} · in{' '}
              <span className="text-[#EA580C]">
                {formatHoursMinutesCountdown(nextSlot.msRemaining)}
              </span>
            </p>
            <p className="text-[11px] text-slate-600 truncate">
              Topic: {nextSlot.nextTopicLabel}
            </p>
          </div>
          <div className="bg-slate-50/70 px-3.5 py-2.5">
            <p className="text-[11px] text-slate-500">Offer Season Auto-Detector</p>
            <p className="mt-0.5 font-semibold text-slate-900 truncate">
              {topSeason.name}
            </p>
            <p className="text-[11px] font-medium text-[#15803D]">
              {topSeason.status === 'live'
                ? 'LIVE NOW · Auto-featured in posts'
                : `Starts in ${topSeason.daysUntilStart} days`}
            </p>
          </div>
          <div className="bg-slate-50/70 px-3.5 py-2.5">
            <p className="text-[11px] text-slate-500">Published Posts &amp; Media License</p>
            <p className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900">
              {state.posts.length} Ready Posts · 8 Slots/Day
            </p>
            <p className="text-[11px] text-slate-600">
              100% Copyright-Free Original Images &amp; HD Reels
            </p>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex items-center gap-2 border-t border-slate-100 pt-3 overflow-x-auto">
          <button
            type="button"
            onClick={() => setSubTab('posts')}
            aria-pressed={subTab === 'posts'}
            className={`h-9 px-3.5 rounded-md text-xs font-medium whitespace-nowrap ${
              subTab === 'posts'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Published Posts &amp; Video Reels ({state.posts.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('schedule')}
            aria-pressed={subTab === 'schedule'}
            className={`h-9 px-3.5 rounded-md text-xs font-medium whitespace-nowrap ${
              subTab === 'schedule'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            3-Hour Daily Schedule &amp; Sale Seasons
          </button>
          <button
            type="button"
            onClick={() => setSubTab('blogger')}
            aria-pressed={subTab === 'blogger'}
            data-testid="tab-connect-blogger"
            className={`h-9 px-3.5 rounded-md text-xs font-medium whitespace-nowrap ${
              subTab === 'blogger'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Connect Blogger.com (XML + 24/7 Auto-Sync)
          </button>
        </div>
      </div>

      {/* SUB-TAB 1: Posts & Generator */}
      {subTab === 'posts' && (
        <div className="space-y-4">
          {/* Instant Post Generator Toolbar */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[200px] flex-1">
                <label
                  htmlFor="autoblog-topic-select"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Post Topic
                </label>
                <select
                  id="autoblog-topic-select"
                  value={genTopic}
                  onChange={(e) => setGenTopic(e.target.value as BlogTopicId)}
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900"
                >
                  {ALL_TOPICS.map((t) => (
                    <option key={t} value={t}>
                      {BLOG_TOPIC_META[t].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="w-44">
                <label
                  htmlFor="autoblog-lang-select"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Writing Style
                </label>
                <select
                  id="autoblog-lang-select"
                  value={genStyle}
                  onChange={(e) =>
                    setGenStyle(e.target.value as BlogLanguageStyle)
                  }
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900"
                >
                  <option value="hinglish">Hinglish + English SEO</option>
                  <option value="english">Clean English SEO</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={generatingMode !== null}
                  onClick={() => handleGeneratePost(true)}
                  data-testid="generate-ai-post-btn"
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#EA580C] px-3.5 text-xs font-semibold text-white hover:bg-[#C2410C] disabled:opacity-60 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {generatingMode === 'ai'
                      ? 'Writing AI Post...'
                      : 'Generate AI Post Now'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={generatingMode !== null}
                  onClick={() => handleGeneratePost(false)}
                  data-testid="generate-catalog-post-btn"
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                >
                  <Flame className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
                  <span>
                    {generatingMode === 'catalog'
                      ? 'Publishing...'
                      : 'Publish Live Deals Post'}
                  </span>
                </button>
              </div>
            </div>

            {genError && (
              <p className="text-xs font-medium text-red-600" role="alert">
                {genError}
              </p>
            )}
          </div>

          {/* Posts Feed */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" data-testid="autoblog-posts-grid">
            {state.posts.map((post) => {
              const isExpanded = expandedPostId === post.id;
              const videoAsset = generatedVideos[post.id];
              const isRenderingVideo = videoGeneratingId === post.id;
              const bloggerHtml = buildBloggerPostHtml(post, publicOrigin);
              const postLiveUrl = `${liveBlogUrl}/${encodeURIComponent(post.slug)}`;

              return (
                <article
                  key={post.id}
                  data-testid="autoblog-post-card"
                  className="rounded-lg border border-slate-200 bg-white overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="relative aspect-video bg-slate-100 overflow-hidden border-b border-slate-200">
                      <img
                        src={post.imagePath}
                        alt={post.imageAlt}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                        <span className="rounded bg-slate-900/90 px-2 py-0.5 text-[11px] font-semibold text-white">
                          {post.slotLabelIst}
                        </span>
                        <span className="rounded bg-[#EA580C]/95 px-2 py-0.5 text-[11px] font-semibold text-white">
                          {BLOG_TOPIC_META[post.topicId].shortLabel}
                        </span>
                      </div>
                      <span className="absolute bottom-2 right-2 rounded bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-[#15803D]">
                        No-Copyright Studio Visual
                      </span>
                    </div>

                    <div className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>
                          {post.generatedBy === 'ai_gemini'
                            ? 'AI-Written SEO Post'
                            : 'Auto-Generated from Live Catalog'}
                        </span>
                        <span className="font-mono tabular-nums">
                          {new Intl.DateTimeFormat('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          }).format(new Date(post.publishedAt))}
                        </span>
                      </div>

                      <h3 className="font-display text-base font-semibold text-slate-900 leading-snug">
                        {post.title}
                      </h3>

                      <p className="text-xs text-slate-600 leading-relaxed">
                        {post.excerpt}
                      </p>

                      {/* Featured Deal Highlight */}
                      {post.featuredDeals[0] && (
                        <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 truncate">
                              {post.featuredDeals[0].title}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {post.featuredDeals[0].platformName}
                              {post.featuredDeals[0].couponCode
                                ? ` · Code ${post.featuredDeals[0].couponCode}`
                                : ''}
                            </p>
                          </div>
                          <div className="text-right shrink-0 font-mono tabular-nums">
                            <p className="font-bold text-[#15803D]">
                              {formatINR(post.featuredDeals[0].dealPrice)}
                            </p>
                            <p className="text-[11px] text-slate-400 line-through">
                              {formatINR(post.featuredDeals[0].mrp)}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Generated Copyright-Free HD Video Player */}
                      {videoAsset && (
                        <div className="rounded-md border border-orange-200 bg-slate-950 p-2 space-y-2">
                          <video
                            src={videoAsset.objectUrl}
                            controls
                            playsInline
                            className="w-full rounded aspect-video bg-black"
                          />
                          <div className="flex items-center justify-between gap-2 px-1">
                            <span className="text-[11px] text-orange-200 font-medium">
                              720p HD No-Copyright Deal Reel Ready
                            </span>
                            <a
                              href={videoAsset.objectUrl}
                              download={videoAsset.filename}
                              className="inline-flex h-7 items-center gap-1 rounded bg-[#EA580C] px-2.5 text-[11px] font-semibold text-white hover:bg-[#C2410C]"
                            >
                              <Download className="h-3 w-3" aria-hidden="true" />
                              <span>Download .webm</span>
                            </a>
                          </div>
                        </div>
                      )}

                      {/* Expandable Blogger HTML Preview */}
                      {isExpanded && (
                        <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-slate-700">
                              Blogger.com Ready HTML Code
                            </span>
                            <span className="text-[11px] text-slate-500">
                              Labels: {post.labels.join(', ')}
                            </span>
                          </div>
                          <pre className="max-h-44 overflow-auto rounded bg-slate-900 p-2.5 text-[11px] text-slate-100 font-mono whitespace-pre-wrap break-all">
                            {bloggerHtml}
                          </pre>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/40 flex flex-wrap items-center gap-1.5">
                    <a
                      href={postLiveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1 rounded-md bg-slate-900 px-2.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      <span>View Live</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>

                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          bloggerHtml,
                          `html-${post.id}`,
                          'Blogger HTML copied! Paste into Blogger.com HTML view.'
                        )
                      }
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      {copiedKey === `html-${post.id}` ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                          <span>HTML Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copy Blogger HTML</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isRenderingVideo}
                      onClick={() => handleRenderDealVideo(post)}
                      data-testid="render-video-reel-btn"
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-orange-200 bg-orange-50 px-2.5 text-xs font-semibold text-[#C2410C] hover:bg-orange-100 disabled:opacity-60 whitespace-nowrap"
                    >
                      {isRenderingVideo ? (
                        <>
                          <Film className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
                          <span>Rendering {videoProgress}%</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>HD Video Reel</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPostId(isExpanded ? null : post.id)
                      }
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isExpanded ? 'Hide Code' : 'HTML'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeletePost(post.id)}
                      aria-label={`Delete post ${post.title}`}
                      className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: 3-Hour Daily Schedule & Sale Seasons */}
      {subTab === 'schedule' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* 8-Slot Daily 3-Hour Timetable */}
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <CalendarClock className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
                  <span>Daily 3-Hour Auto-Posting Timetable (IST)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Customize which topic auto-publishes at 12am, 3am, 6am, 9am, 12pm, 3pm, 6pm, and 9pm IST.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={state.config.autoPublishEnabled}
                aria-label="Toggle automatic 3-hour blog publishing"
                onClick={() =>
                  handleUpdateConfig(
                    { autoPublishEnabled: !state.config.autoPublishEnabled },
                    state.config.autoPublishEnabled
                      ? 'Automatic 3-hour blog scheduler paused.'
                      : 'Automatic 3-hour blog scheduler enabled!'
                  )
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  state.config.autoPublishEnabled ? 'bg-[#EA580C]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    state.config.autoPublishEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="divide-y divide-slate-200">
              {BLOG_SLOT_HOURS.map((slot) => {
                const isNext = nextSlot.nextSlotHour === slot;
                return (
                  <div
                    key={slot}
                    className={`px-5 py-3 flex items-center justify-between gap-3 ${
                      isNext ? 'bg-orange-50/50' : 'bg-white'
                    }`}
                  >
                    <div>
                      <p className="font-mono tabular-nums text-xs font-semibold text-slate-900">
                        {SLOT_HOUR_LABELS[slot]}
                        {isNext && (
                          <span className="ml-2 font-sans text-[11px] font-semibold text-[#EA580C]">
                            Next Up
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Auto-runs daily every 24h
                      </p>
                    </div>
                    <select
                      aria-label={`Topic for ${SLOT_HOUR_LABELS[slot]}`}
                      value={state.config.slotTopics[slot]}
                      disabled={savingConfig}
                      onChange={(e) =>
                        handleSlotTopicChange(slot, e.target.value as BlogTopicId)
                      }
                      className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800"
                    >
                      {ALL_TOPICS.map((topicId) => (
                        <option key={topicId} value={topicId}>
                          {BLOG_TOPIC_META[topicId].label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Indian Offer Season Auto-Trigger Calendar */}
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Flame className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
                <span>Indian Offer Season Auto-Alert Calendar</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Whenever a major sale season is live or within 14 days, Secret Deals automatically publishes sale guides, bank card hacks &amp; flash loot alerts.
              </p>
            </div>
            <div className="divide-y divide-slate-200">
              {saleSeasons.map((season) => (
                <div
                  key={season.id}
                  className={`px-5 py-3 flex items-start justify-between gap-3 ${
                    season.status === 'live' ? 'bg-emerald-50/40' : 'bg-white'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      {season.name}
                    </p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      {season.expectedDiscount}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {season.platforms}
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                      season.status === 'live'
                        ? 'text-[#15803D]'
                        : season.status === 'starting_soon'
                          ? 'text-[#EA580C]'
                          : 'text-slate-500'
                    }`}
                  >
                    {season.status === 'live'
                      ? 'LIVE NOW'
                      : `In ${season.daysUntilStart}d`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: Connect Blogger.com & Share Links */}
      {subTab === 'blogger' && (
        <div className="space-y-5">
          {/* Step 1: Instant Shareable Live Blog & 1-Click Blogger XML Import */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-lg border border-emerald-200 bg-white p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  1. Your Live Public Deals Blog (Ready Now)
                </h3>
              </div>
              <p className="text-xs text-slate-600">
                Your standalone SEO blog with all auto-published posts, copyright-free HD studio banners, and direct buy links is live immediately:
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={liveBlogUrl}
                  aria-label="Live blog URL"
                  className="flex-1 h-9 rounded-md border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-800"
                />
                <button
                  type="button"
                  onClick={() =>
                    copyText(liveBlogUrl, 'share-url', 'Live Blog URL copied!')
                  }
                  className="inline-flex h-9 items-center gap-1 rounded-md bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={bloggerImportUrl}
                  download="secret-deals-blogger-import.xml"
                  data-testid="download-blogger-xml-btn"
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#EA580C] px-3.5 text-xs font-semibold text-white hover:bg-[#C2410C] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download Blogger.com Import XML</span>
                </a>
                <a
                  href={rssFeedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Rss className="h-3.5 w-3.5 text-[#EA580C]" aria-hidden="true" />
                  <span>Open RSS Feed</span>
                </a>
              </div>
              <p className="text-[11px] text-slate-500">
                Tip: Upload the downloaded XML inside{' '}
                <span className="font-semibold text-slate-700">
                  Blogger.com → Settings → Manage Blog → Import content
                </span>{' '}
                to publish all {state.posts.length} posts with images &amp; labels in 5 seconds!
              </p>
            </div>

            {/* Step 2: Save Blogger.com Destination Settings */}
            <form
              onSubmit={handleSaveBloggerForm}
              className="rounded-lg border border-slate-200 bg-white p-5 space-y-3"
            >
              <h3 className="font-display text-sm font-semibold text-slate-900">
                2. Your Blogger.com Blog Details
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="blogger-title-input"
                    className="block text-[11px] font-medium text-slate-600 mb-1"
                  >
                    Blog Title
                  </label>
                  <input
                    id="blogger-title-input"
                    type="text"
                    value={blogTitle}
                    onChange={(e) => setBlogTitle(e.target.value)}
                    className="w-full h-9 rounded-md border border-slate-200 px-3 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="blogger-url-input"
                    className="block text-[11px] font-medium text-slate-600 mb-1"
                  >
                    Your Blogger.com URL
                  </label>
                  <input
                    id="blogger-url-input"
                    type="url"
                    value={bloggerUrl}
                    onChange={(e) => setBloggerUrl(e.target.value)}
                    placeholder="https://secretdealsforme.blogspot.com/"
                    className="w-full h-9 rounded-md border border-slate-200 px-3 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="blogger-blog-id-input"
                    className="block text-[11px] font-medium text-slate-600 mb-1"
                  >
                    Blogger Blog ID (Auto-Detected)
                  </label>
                  <input
                    id="blogger-blog-id-input"
                    type="text"
                    value={bloggerBlogId}
                    onChange={(e) => setBloggerBlogId(e.target.value)}
                    placeholder="3193761505608237144"
                    className="w-full h-9 rounded-md border border-slate-200 px-3 font-mono text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="mail2blogger-input"
                    className="block text-[11px] font-medium text-slate-600 mb-1"
                  >
                    Secret Mail2Blogger Email
                  </label>
                  <input
                    id="mail2blogger-input"
                    type="email"
                    value={mail2BloggerEmail}
                    onChange={(e) => setMail2BloggerEmail(e.target.value)}
                    placeholder="yourname.secret@blogger.com"
                    className="w-full h-9 rounded-md border border-slate-200 px-3 font-mono text-xs text-slate-900"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="blogger-webhook-input"
                    className="block text-[11px] font-medium text-slate-600 mb-1"
                  >
                    Automation Webhook (IFTTT / Make / Zapier)
                  </label>
                  <input
                    id="blogger-webhook-input"
                    type="url"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://hook.eu1.make.com/..."
                    className="w-full h-9 rounded-md border border-slate-200 px-3 text-xs text-slate-900"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingConfig}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{savingConfig ? 'Saving...' : 'Save Blogger Settings'}</span>
              </button>
            </form>
          </div>

          {/* Step 3: FIXED V2 24/7 Zero-Failure Google Apps Script for Blogger.com */}
          <div className="rounded-lg border border-orange-200 bg-white p-5 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    3. FIXED V2 Zero-Failure Auto-Poster Script (Direct Blogger API v3 + Built-In Deals Fallback)
                  </h3>
                  <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-[#15803D]">
                    100% Reliable Fix
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  Previously, Google Apps Script skipped posting if the cloud preview server returned a login redirect or if Mail2Blogger was empty. This fixed <strong className="text-slate-900">V2 Script</strong> publishes directly to <span className="font-mono text-slate-900">secretdealsforme.blogspot.com</span> via Google&apos;s official <strong className="text-slate-900">Blogger API v3</strong> (Blog ID <span className="font-mono">{bloggerBlogId || '3193761505608237144'}</span>) AND includes a built-in Amazon (<span className="font-mono">gja-21</span>) &amp; Flipkart (<span className="font-mono">manojbond</span>) deals generator so posts NEVER fail!
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      `{\n  "timeZone": "Asia/Kolkata",\n  "oauthScopes": [\n    "https://www.googleapis.com/auth/blogger",\n    "https://www.googleapis.com/auth/script.external_request",\n    "https://www.googleapis.com/auth/script.scriptapp"\n  ]\n}`,
                      'appsscript-manifest',
                      'appsscript.json OAuth manifest copied! Paste in Project Settings -> appsscript.json.'
                    )
                  }
                  data-testid="copy-manifest-btn"
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                >
                  {copiedKey === 'appsscript-manifest' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                      <span>Manifest Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy appsscript.json</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      appsScriptCode,
                      'apps-script',
                      'Fixed V2 Auto-Poster Script copied! Replace code at script.google.com & run publishTestPostNow.'
                    )
                  }
                  data-testid="copy-apps-script-btn"
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#EA580C] px-3.5 text-xs font-semibold text-white hover:bg-[#C2410C] whitespace-nowrap"
                >
                  {copiedKey === 'apps-script' ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>V2 Script Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Fixed V2 Script</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <ol className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px] text-slate-700">
              <li className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5">
                <strong className="text-slate-900">Step A (1-Min):</strong> Open{' '}
                <span className="font-mono font-semibold">script.google.com</span> → open Project Settings → check{' '}
                <strong>Show &ldquo;appsscript.json&rdquo;</strong> → replace it with <strong>Copy appsscript.json</strong>.
              </li>
              <li className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5">
                <strong className="text-slate-900">Step B (Code):</strong> Open <span className="font-mono">Code.gs</span> → paste <strong>Fixed V2 Script</strong> → Save (Ctrl+S).
              </li>
              <li className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5">
                <strong className="text-slate-900">Step C (Go Live):</strong> Select{' '}
                <span className="font-mono font-semibold">publishTestPostNow</span> → click <strong>Run</strong> (first post appears immediately!), then Run{' '}
                <span className="font-mono font-semibold">install3HourTrigger</span>.
              </li>
            </ol>

            <pre className="max-h-72 overflow-auto rounded-md bg-slate-950 p-4 text-[11px] leading-relaxed text-slate-100 font-mono">
              {appsScriptCode}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
