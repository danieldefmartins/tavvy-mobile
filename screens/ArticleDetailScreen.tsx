/** One article: read it, hear it when there is a recording, save it or share it. */
import React, { useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image, Share, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { AudioPlayer, ContentBlock, ContentBlockRenderer } from '../components/atlas';
import PlaceRow from '../components/PlaceRow';
import { Chip, Chips, Heading, Hint, Main, Note, Quiet, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { addReaction, AtlasArticle, getRelatedArticles, getUserReaction, isArticleSaved, removeReaction, saveArticle, unsaveArticle } from '../lib/atlas';
import { getCoverImageUrl, getThumbnailUrl } from '../lib/imageUtils';
import { supabase } from '../lib/supabaseClient';

type Article = Partial<AtlasArticle> & { id: string; title: string; audio_url?: string | null; audio_url_male?: string | null; audio_duration?: number | null };
const MODE_KEY = '@tavvy_atlas_reading_mode', SIZE_KEY = '@tavvy_atlas_font_size', NORMAL = 17, SMALLEST = 15, BIGGEST = 29;
const PAPER = { white: { bg: '#FFFFFF', text: '#202124' }, sepia: { bg: '#FBF5E6', text: '#5C4B37' }, dark: { bg: '#1D1A26', text: '#F5F3F7' } };
type Paper = keyof typeof PAPER;
const PAPERS: [Paper, string][] = [['white', 'Light'], ['sepia', 'Sepia'], ['dark', 'Dark']];
const plain = (html: string) => html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#0?39;|&rsquo;/g, '’').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
/** Older articles are one piece of web text. Show its words, never its tags. */
function olderBlocks(content?: string): ContentBlock[] {
  if (!content?.trim()) return [];
  if (!/<\/?[a-z][^>]*>/i.test(content)) return [{ type: 'paragraph', text: content }];
  return content.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').split(/<\/(?:p|div|li|blockquote|h[1-6])>/i).map((part): ContentBlock => { const text = plain(part); return /<h[1-6][\s>]/i.test(part) ? { type: 'heading', level: 2, text } : { type: 'paragraph', text: text && /<li[\s>]/i.test(part) ? `• ${text}` : text }; }).filter(block => !!block.text);
}

export default function ArticleDetailScreen() {
  const navigation = useNavigation<any>(), copy = useReleaseCopy(), c = useStepColors(), { user } = useAuth(), locale = useTranslation().i18n.language || 'en', params = useRoute<any>().params as { article?: Article; articleId?: string } | undefined, first = params?.article, id = first?.id || params?.articleId;
  const [article, setArticle] = useState<Article | null>(null), [state, setState] = useState<'loading' | 'ready' | 'error'>('loading'), [retry, setRetry] = useState(0), [related, setRelated] = useState<AtlasArticle[]>([]);
  const [saved, setSaved] = useState(false), [helped, setHelped] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  const [paper, setPaper] = useState<Paper | null>(null), [size, setSize] = useState(NORMAL), [options, setOptions] = useState(false);
  useEffect(() => { void AsyncStorage.multiGet([MODE_KEY, SIZE_KEY]).then(([[, mode], [, stored]]) => {
    // Older versions stored "light" and 16 for everyone, even people who never chose, so those mean "no choice".
    if (mode && mode in PAPER) setPaper(mode as Paper); const chosen = parseInt(stored || '', 10); if (chosen) setSize(Math.min(BIGGEST, Math.max(SMALLEST, chosen | 1)));
  }).catch(() => {}); }, []);
  useEffect(() => {
    let active = true; setState('loading'); setArticle(null); setRelated([]); setProblem(''); if (!id) { setState('ready'); return; }
    void (async () => {
      let found: Article | null = null;
      try { const { data, error } = await supabase.from('atlas_articles').select('*, category:atlas_categories(*), universe:atlas_universes(*)').eq('id', id).maybeSingle(); if (error) throw error; found = data as Article | null; }
      catch { if (!first?.content) { if (active) setState('error'); return; } found = first; }
      if (!active) return; setArticle(found); setState('ready'); if (!found) return;
      if (found.view_count != null) void supabase.from('atlas_articles').update({ view_count: found.view_count + 1 }).eq('id', found.id).then(() => {}, () => {});
      if (found.category_id) getRelatedArticles(found.id, found.category_id, 4).then(rows => { if (active) setRelated(rows); }).catch(() => {});
    })();
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, retry]);
  useEffect(() => {
    let active = true; setSaved(false); setHelped(false); if (!user?.id || !id) return;
    isArticleSaved(id, user.id).then(value => { if (active) setSaved(value); }).catch(() => {});
    getUserReaction(id, user.id).then(value => { if (active) setHelped(value?.reaction_type === 'love'); }).catch(() => {});
    return () => { active = false; };
  }, [id, user?.id]);
  const blocks = useMemo<ContentBlock[]>(() => article?.content_blocks?.length ? article.content_blocks as ContentBlock[] : olderBlocks(article?.content), [article]);
  const back = () => navigation.goBack();
  if (state !== 'ready') return <StepScreen step={0} of={0} onBack={back}>{!!first?.title && <Title>{first.title}</Title>}{state === 'loading' ? <Hint>{copy('Loading…')}</Hint> : <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={() => setRetry(value => value + 1)} /></>}</StepScreen>;
  if (!article) return <StepScreen step={0} of={0} onBack={back}><Title>{copy('This article is no longer here')}</Title><Main text={copy('See other articles')} onPress={() => navigation.navigate('AtlasMain')} /></StepScreen>;
  const change = async (on: boolean, set: (value: boolean) => void, save: (userId: string) => Promise<void>) => {
    if (!user) { navigation.navigate('Login', { returnTo: 'ArticleDetail', returnParams: { article: first || { id: article.id, title: article.title } } }); return; }
    if (busy) return; setBusy(true); setProblem(''); set(!on); try { await save(user.id); } catch { set(on); setProblem('That did not save. Check your internet and try again.'); } finally { setBusy(false); }
  };
  const share = () => { setProblem(''); Share.share({ message: `${article.title}\nhttps://tavvy.com/app/article/${article.slug || article.id}` }).catch(() => setProblem('The link could not be shared. Please try again.')); };
  const resize = (next: number) => { const value = Math.min(BIGGEST, Math.max(SMALLEST, next)); setSize(value); void AsyncStorage.setItem(SIZE_KEY, String(value)).catch(() => {}); }, recolor = (next: Paper) => { setPaper(next); void AsyncStorage.setItem(MODE_KEY, next).catch(() => {}); };
  const reset = () => { setPaper(null); setSize(NORMAL); void AsyncStorage.multiRemove([MODE_KEY, SIZE_KEY]).catch(() => {}); };
  const when = article.published_at ? new Date(article.published_at) : null, date = when && when.getFullYear() >= 2000 ? when.toLocaleDateString(locale, { month: 'long', day: 'numeric', year: 'numeric' }) : '', minutes = (count?: number) => count ? copy('{{count}} min read').replace('{{count}}', String(count)) : '';
  const look = paper ? PAPER[paper] : null, ink = look?.text || c.text, leading = Math.round(size * (size >= 21 ? 1.7 : 1.6));
  return <StepScreen step={0} of={0} onBack={back}>
    {!!article.cover_image_url && <Image source={{ uri: getCoverImageUrl(article.cover_image_url) }} style={{ width: '100%', height: 220, borderRadius: 22, marginBottom: article.cover_image_caption ? 8 : 20 }} />}{!!article.cover_image_url && !!article.cover_image_caption && <Text style={{ color: c.muted, fontSize: 15, lineHeight: 20, marginBottom: 20 }}>{article.cover_image_caption}</Text>}
    <View style={{ marginBottom: -8 }}><Title>{article.title}</Title></View>
    <Text style={{ color: c.muted, fontSize: 16, lineHeight: 23 }}>{[article.author_name && `${copy('By')} ${article.author_name}`, date, minutes(article.read_time_minutes)].filter(Boolean).join(' · ')}</Text>{!!article.author_bio && <Text style={{ color: c.muted, fontSize: 15, lineHeight: 21, marginTop: 4 }}>{article.author_bio}</Text>}
    <View style={{ marginTop: 16, marginBottom: 20 }}><Chips><Chip text={copy(saved ? 'Saved' : 'Save')} on={saved} onPress={() => void change(saved, setSaved, userId => saved ? unsaveArticle(article.id, userId) : saveArticle(article.id, userId))} /><Chip text={copy('Share')} onPress={share} /><Chip text={copy('Text size')} on={options} onPress={() => setOptions(!options)} /></Chips>
      {options && <View style={{ backgroundColor: c.soft, borderRadius: 20, padding: 16, marginTop: 14, gap: 12 }}><Chips><Chip text={copy('Smaller text')} onPress={() => resize(size - 2)} /><Chip text={copy('Bigger text')} onPress={() => resize(size + 2)} /></Chips><Chips>{PAPERS.map(([key, label]) => <Chip key={key} text={copy(label)} on={paper === key} onPress={() => recolor(key)} />)}</Chips>{(!!paper || size !== NORMAL) && <Quiet text={copy('Back to normal')} onPress={reset} />}</View>}
      {!!problem && <Note>{copy(problem)}</Note>}</View>
    {(!!article.audio_url || !!article.audio_url_male) && <AudioPlayer key={article.id} articleId={article.id} audioUrl={article.audio_url} audioDuration={article.audio_duration}
      maleUrl={article.audio_url_male}
      backgroundColor={c.panel} textColor={c.text} />}
    <View style={look && { backgroundColor: look.bg, borderRadius: 22, padding: 18 }}>
      {!!article.excerpt && <Text style={{ color: ink, fontSize: size + 1, lineHeight: leading + 2, fontWeight: '600', marginBottom: 10 }}>{article.excerpt}</Text>}
      {blocks.length ? <ContentBlockRenderer blocks={blocks} textColor={ink} fontSize={size} lineHeight={leading} /> : !article.excerpt && <Text style={{ color: ink, fontSize: 17, lineHeight: 25 }}>{copy('This article has no text yet.')}</Text>}
    </View>
    <Heading>{copy('Did you find this helpful?')}</Heading><Chips><Chip text={copy('Yes, it helped')} on={helped} onPress={() => void change(helped, setHelped, userId => helped ? removeReaction(article.id, userId) : addReaction(article.id, userId, 'love'))} /></Chips>
    {!!related.length && <><Heading>{copy('More to read')}</Heading>{related.map(item => <PlaceRow key={item.id} name={item.title} photo={getThumbnailUrl(item.cover_image_url)} line={minutes(item.read_time_minutes)} onPress={() => item.article_template_type === 'owner_spotlight' ? navigation.push('OwnerSpotlight', { article: item }) : navigation.push('ArticleDetail', { article: item })} />)}</>}
  </StepScreen>;
}
