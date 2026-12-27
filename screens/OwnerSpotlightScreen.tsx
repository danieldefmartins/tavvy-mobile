/** Meet a business owner: who they are, their place, and what they have written. */
import React, { useEffect, useState } from 'react';
import { Image } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import PlaceRow from '../components/PlaceRow';
import { Heading, Hint, Main, Note, Quiet, StepScreen, Title } from '../components/steps/StepScreen';
import { useCatalogCopy } from '../hooks/useCatalogCopy';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { AtlasArticle } from '../lib/atlas';
import { categoryName } from '../lib/categoryName';
import { getCoverImageUrl, getThumbnailUrl } from '../lib/imageUtils';
import { supabase } from '../lib/supabaseClient';

export default function OwnerSpotlightScreen() {
  const navigation = useNavigation<any>(), copy = useReleaseCopy(), word = useCatalogCopy(), first = useRoute<any>().params?.article as AtlasArticle | undefined, id = first?.id;
  const [article, setArticle] = useState<AtlasArticle | null>(null), [place, setPlace] = useState<any>(null), [posts, setPosts] = useState<any[]>([]), [state, setState] = useState<'loading' | 'ready' | 'error'>('loading'), [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true; setState('loading'); setArticle(null); setPlace(null); setPosts([]); if (!id) { setState('ready'); return; }
    void (async () => { try {
      // The list only sends part of the article; the owner and their place are on the full one.
      const { data, error } = await supabase.from('atlas_articles').select('*').eq('id', id).maybeSingle(); if (error) throw error;
      const full = data as AtlasArticle | null, none = Promise.resolve({ data: null });
      const [theirs, others] = await Promise.all([full?.primary_place_id ? supabase.from('places').select('id,name,tavvy_category,street,city,cover_image_url').eq('id', full.primary_place_id).maybeSingle() : none, full?.author_id ? supabase.from('atlas_articles').select('id,title,slug,cover_image_url,author_name').eq('author_id', full.author_id).eq('status', 'published').neq('id', id).order('published_at', { ascending: false }).limit(12) : none]);
      if (active) { setArticle(full); setPlace(theirs.data); setPosts((others.data as any[] | null) || []); setState('ready'); }
    } catch { if (active) setState('error'); } })();
    return () => { active = false; };
  }, [id, retry]);
  const back = () => navigation.goBack();
  if (state !== 'ready') return <StepScreen step={0} of={0} onBack={back}>{!!first?.title && <Title>{first.title}</Title>}{state === 'loading' ? <Hint>{copy('Loading…')}</Hint> : <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={() => setRetry(value => value + 1)} /></>}</StepScreen>;
  if (!article) return <StepScreen step={0} of={0} onBack={back}><Title>{copy('This article is no longer here')}</Title><Main text={copy('See other articles')} onPress={() => navigation.navigate('AtlasMain')} /></StepScreen>;
  const photo = article.author_avatar_url;
  return <StepScreen step={0} of={0} onBack={back}>
    {photo ? <Image source={{ uri: getThumbnailUrl(photo) }} style={{ width: 96, height: 96, borderRadius: 48, marginBottom: 18 }} /> : !!article.cover_image_url && <Image source={{ uri: getCoverImageUrl(article.cover_image_url) }} style={{ width: '100%', height: 220, borderRadius: 22, marginBottom: 20 }} />}
    <Title kicker={article.author_name || undefined}>{article.title}</Title>
    {!!article.excerpt && <Hint>{article.excerpt}</Hint>}
    <Main text={copy('Read the story')} onPress={() => navigation.navigate('ArticleDetail', { article })} />
    {!!place && <><Heading>{copy('Their business')}</Heading><PlaceRow name={place.name} photo={getThumbnailUrl(place.cover_image_url)} line={[!!place.tavvy_category && word(categoryName(place.tavvy_category)), place.street, place.city].filter(Boolean).join(' · ')} onPress={() => navigation.navigate('PlaceDetails', { placeId: place.id })} /></>}
    {!!posts.length && <><Heading>{copy('More from {{name}}').replace('{{name}}', article.author_name || copy('this owner'))}</Heading>{posts.map(post => <PlaceRow key={post.id} name={post.title} photo={getThumbnailUrl(post.cover_image_url)} onPress={() => navigation.push('ArticleDetail', { article: post })} />)}</>}
  </StepScreen>;
}
