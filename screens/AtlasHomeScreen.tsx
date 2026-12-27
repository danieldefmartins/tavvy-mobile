/** Atlas: guides and stories about places. Search looks in the title, the text and the writer's name. */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import PlaceRow from '../components/PlaceRow';
import { Chip, Field, Hint, Main, Note, Quiet, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { AtlasArticle, getSavedArticles } from '../lib/atlas';
import { atlasCategoryName } from '../lib/atlasCategoryCopy';
import { getCoverImageUrl, getThumbnailUrl } from '../lib/imageUtils';
import { supabase } from '../lib/supabaseClient';

type Category = { id: string; name: string; slug: string };
const SAVED = 'saved';
export default function AtlasHomeScreen() {
  const navigation = useNavigation<any>(), copy = useReleaseCopy(), c = useStepColors(), { user } = useAuth();
  const [articles, setArticles] = useState<AtlasArticle[] | null>(null), [categories, setCategories] = useState<Category[]>([]), [mine, setMine] = useState<AtlasArticle[]>([]), [failed, setFailed] = useState(false), [retry, setRetry] = useState(0);
  const [text, setText] = useState(''), [selected, setSelected] = useState(''), [shown, setShown] = useState(20);
  useEffect(() => {
    let active = true; setFailed(false); setArticles(null);
    void (async () => { try {
      const [kinds, rows] = await Promise.all([supabase.from('atlas_categories').select('id, name, slug').order('display_order', { ascending: true }), supabase.from('atlas_articles').select('id, title, slug, excerpt, content, cover_image_url, author_name, author_avatar_url, read_time_minutes, category_id, published_at, article_template_type').eq('status', 'published').order('published_at', { ascending: false })]);
      if (rows.error) throw rows.error; if (!active) return; setCategories((kinds.data || []) as Category[]); setArticles((rows.data || []) as unknown as AtlasArticle[]);
    } catch { if (active) setFailed(true); } })();
    return () => { active = false; };
  }, [retry]);
  useFocusEffect(useCallback(() => { let active = true; if (!user?.id) setMine([]); else getSavedArticles(user.id).then(rows => { if (active) setMine(rows); }).catch(() => {}); return () => { active = false; }; }, [user?.id]));
  // Only offer subjects that have something to read.
  const kinds = useMemo(() => categories.filter(category => articles?.some(article => article.category_id === category.id)), [categories, articles]);
  const picked = selected === SAVED && !mine.length ? '' : selected, query = text.trim().toLowerCase();
  const visible = useMemo(() => (picked === SAVED ? mine : (articles || []).filter(article => !picked || article.category_id === picked)).filter(article => !query || [article.title, article.excerpt, article.content, article.author_name].some(value => value?.toLowerCase().includes(query))), [articles, mine, picked, query]);
  const handleCategorySelect = (id: string) => { setSelected(picked === id ? '' : id); setShown(20); }, open = (article: AtlasArticle) => navigation.navigate(article.article_template_type === 'owner_spotlight' ? 'OwnerSpotlight' : 'ArticleDetail', { article });
  const line = (article: AtlasArticle) => [article.author_name && `${copy('By')} ${article.author_name}`, article.read_time_minutes && copy('{{count}} min read').replace('{{count}}', String(article.read_time_minutes))].filter(Boolean).join(' · ');
  const featuredArticle = !query && visible[0]?.cover_image_url ? visible[0] : null, rest = featuredArticle ? visible.slice(1) : visible;
  return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}>
    <Title kicker={copy('Atlas')}>{copy('Guides and stories about places')}</Title>
    {failed ? <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={() => setRetry(value => value + 1)} /></>
      : !articles ? <Hint>{copy('Loading…')}</Hint>
      : !articles.length ? <Note>{copy('There is nothing to read here yet.')}</Note>
      : <><Field accessibilityLabel={copy('Search')} placeholder={copy("Search articles...")} value={text} onChangeText={value => { setText(value); setShown(20); }} returnKeyType="search" />
        {(kinds.length > 1 || !!mine.length) && <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -20, marginBottom: 18, flexGrow: 0 }} contentContainerStyle={{ gap: 9, paddingHorizontal: 20 }}>{!!mine.length && <Chip text={copy('Saved')} on={picked === SAVED} onPress={() => handleCategorySelect(SAVED)} />}{kinds.map(category => <Chip key={category.id} text={atlasCategoryName(category, copy)} on={picked === category.id} onPress={() => handleCategorySelect(category.id)} />)}</ScrollView>}
        {featuredArticle && <TouchableOpacity accessibilityRole="button" onPress={() => open(featuredArticle)} style={{ backgroundColor: c.panel, borderRadius: 22, overflow: 'hidden', marginBottom: 14 }}><Image source={{ uri: getCoverImageUrl(featuredArticle.cover_image_url) }} style={{ width: '100%', height: 200 }} /><View style={{ padding: 18 }}><Text style={{ color: c.text, fontSize: 21, lineHeight: 27, fontWeight: '700' }}>{featuredArticle.title}</Text>{!!featuredArticle.excerpt && <Text numberOfLines={3} style={{ color: c.text, fontSize: 16, lineHeight: 23, marginTop: 6 }}>{featuredArticle.excerpt}</Text>}{!!line(featuredArticle) && <Text style={{ color: c.muted, fontSize: 15, lineHeight: 21, marginTop: 8 }}>{line(featuredArticle)}</Text>}</View></TouchableOpacity>}
        {rest.slice(0, shown).map(article => <PlaceRow key={article.id} name={article.title} photo={getThumbnailUrl(article.cover_image_url)} line={line(article)} onPress={() => open(article)} />)}
        {rest.length > shown && <Quiet text={copy('Show more')} onPress={() => setShown(shown + 20)} />}
        {!visible.length && <><Note>{copy('Nothing matches that. Try another word.')}</Note><Main text={copy('Show all articles')} onPress={() => { setText(''); setSelected(''); }} /></>}</>}
  </StepScreen>;
}
