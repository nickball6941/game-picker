import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Image,
  Keyboard,
  ScrollView,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { db, firebase } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import { useTheme, useThemedStyles, textStyles } from '../theme';
import { ScreenBackground, Card, GlowButton, Chip, GameArt } from '../components/ui';
import { MODE_FILTERS, extractGenres, extractModes, hasMeta, isStale, relativeDays } from '../utils/gameMeta';

// RAWG API — free key from https://rawg.io/apidocs
const RAWG_KEY = '02fb635ebccd43d5bbc7e6ad60a74844';
// PlayStation platform IDs: 18=PS4, 187=PS5
const PS_PLATFORMS = '18,187';

function useDebounce(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export default function GamePoolScreen() {
  const { user, profile } = useAuth();
  const [games, setGames] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const debouncedSearch = useDebounce(searchText, 400);
  const [modeFilters, setModeFilters] = useState([]);
  const [genreFilter, setGenreFilter] = useState(null);
  const [staleOnly, setStaleOnly] = useState(false);
  const [backfilling, setBackfilling] = useState(false);
  const theme = useTheme();
  const styles = useThemedStyles(makeStyles);

  useEffect(() => {
    const unsub = db.collection('gamePool').orderBy('addedAt', 'desc').onSnapshot((snap) => {
      setGames(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return unsub;
  }, []);

  // Search RAWG API when debounced text changes
  useEffect(() => {
    if (debouncedSearch.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const search = async () => {
      setSearching(true);
      try {
        const url = `https://api.rawg.io/api/games?key=${RAWG_KEY}&search=${encodeURIComponent(debouncedSearch.trim())}&page_size=5&search_precise=true`;
        const res = await fetch(url);
        const data = await res.json();
        if (!cancelled && data.results) {
          setSuggestions(
            data.results.map((g) => ({
              rawgId: g.id,
              title: g.name,
              thumbnail: g.background_image,
              rating: g.rating,
              released: g.released,
              platforms: g.platforms?.map((p) => p.platform.name).join(', '),
              genres: extractGenres(g),
              modes: extractModes(g),
            }))
          );
        }
      } catch (e) {
        console.error('RAWG search error:', e);
      }
      if (!cancelled) setSearching(false);
    };
    search();
    return () => { cancelled = true; };
  }, [debouncedSearch]);

  const addGameFromSuggestion = async (suggestion) => {
    if (games.some((g) => g.title.toLowerCase() === suggestion.title.toLowerCase())) {
      Alert.alert('Duplicate', 'This game is already in the pool.');
      return;
    }

    await db.collection('gamePool').add({
      title: suggestion.title,
      thumbnail: suggestion.thumbnail || null,
      rawgId: suggestion.rawgId,
      // Stored for Game Pool filters (see utils/gameMeta.js)
      genres: suggestion.genres || [],
      modes: suggestion.modes || [],
      addedBy: user.uid,
      addedByName: profile?.displayName || 'Unknown',
      addedAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
    setSearchText('');
    setSuggestions([]);
    Keyboard.dismiss();
  };

  const addGameManual = async () => {
    const title = searchText.trim();
    if (!title) return;

    if (games.some((g) => g.title.toLowerCase() === title.toLowerCase())) {
      Alert.alert('Duplicate', 'This game is already in the pool.');
      return;
    }

    await db.collection('gamePool').add({
      title,
      thumbnail: null,
      addedBy: user.uid,
      addedByName: profile?.displayName || 'Unknown',
      addedAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
    setSearchText('');
    setSuggestions([]);
  };

  // Fills in missing cover art and the genre/mode info used by the filters, for
  // games added before that info was stored. Runs only when the user taps it.
  const backfillThumbnails = async () => {
    const needsWork = games.filter((g) => !g.thumbnail || !hasMeta(g));
    const total = needsWork.length;
    if (total === 0) {
      Alert.alert('All Good', 'Every game already has art and info.');
      return;
    }
    Alert.alert(
      'Fetch Game Info',
      `Fetching cover art and genre/player info for ${total} game(s). This may take a moment.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Go',
          onPress: async () => {
            setBackfilling(true);
            let updated = 0;
            for (const game of needsWork) {
              try {
                let rawg = null;
                if (game.rawgId) {
                  // Detail endpoint includes genres + tags
                  const res = await fetch(`https://api.rawg.io/api/games/${game.rawgId}?key=${RAWG_KEY}`);
                  rawg = await res.json();
                } else {
                  // No rawgId: search by title
                  const res = await fetch(`https://api.rawg.io/api/games?key=${RAWG_KEY}&search=${encodeURIComponent(game.title)}&page_size=1&search_precise=true`);
                  const data = await res.json();
                  rawg = data.results?.[0] || null;
                }
                if (!rawg || !rawg.id) continue;
                const patch = {
                  genres: extractGenres(rawg),
                  modes: extractModes(rawg),
                };
                if (!game.rawgId) patch.rawgId = rawg.id;
                if (!game.thumbnail && rawg.background_image) patch.thumbnail = rawg.background_image;
                await db.collection('gamePool').doc(game.id).update(patch);
                updated++;
              } catch (e) { /* skip */ }
            }
            setBackfilling(false);
            Alert.alert('Done', `Updated ${updated} of ${total} games.`);
          },
        },
      ]
    );
  };

  const removeGame = (game) => {
    Alert.alert('Remove Game', `Remove "${game.title}" from the pool?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => db.collection('gamePool').doc(game.id).delete(),
      },
    ]);
  };

  // ---- Filters ----
  const genreOptions = useMemo(() => {
    const counts = {};
    games.forEach((g) => (g.genres || []).forEach((name) => { counts[name] = (counts[name] || 0) + 1; }));
    return Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 10);
  }, [games]);

  const toggleMode = (id) =>
    setModeFilters((prev) => (prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]));

  const metaFilterActive = modeFilters.length > 0 || !!genreFilter;
  const filteredGames = useMemo(() => {
    const now = Date.now();
    return games.filter((g) => {
      if (staleOnly && !isStale(g, now)) return false;
      // Games without stored info can't match a mode/genre filter; they're counted below.
      if (modeFilters.length > 0 && !modeFilters.some((m) => (g.modes || []).includes(m))) return false;
      if (genreFilter && !(g.genres || []).includes(genreFilter)) return false;
      return true;
    });
  }, [games, modeFilters, genreFilter, staleOnly]);
  const hiddenUnknown = metaFilterActive ? games.filter((g) => !hasMeta(g)).length : 0;
  const anyFilter = metaFilterActive || staleOnly;
  const needsInfo = games.some((g) => !g.thumbnail || !hasMeta(g));

  const header = (
    <View>
      {/* Search Input */}
      <View style={styles.addRow}>
        <View style={styles.inputWrap}>
          <Ionicons name="search" size={18} color={theme.colors.textMuted} />
          <TextInput
            style={styles.input}
            placeholder="Search PlayStation games..."
            placeholderTextColor={theme.colors.textMuted}
            value={searchText}
            onChangeText={setSearchText}
            onSubmitEditing={addGameManual}
            returnKeyType="done"
          />
        </View>
        <GlowButton icon="add" onPress={addGameManual} loading={searching} style={styles.addButton} />
      </View>

      {/* Suggestions Dropdown */}
      {suggestions.length > 0 && (
        <View style={styles.suggestionsContainer}>
          {suggestions.map((s) => (
            <TouchableOpacity
              key={s.rawgId}
              style={styles.suggestionItem}
              onPress={() => addGameFromSuggestion(s)}
            >
              <GameArt uri={s.thumbnail} width={52} height={52} />
              <View style={styles.suggestionInfo}>
                <Text style={styles.suggestionTitle} numberOfLines={1}>
                  {s.title}
                </Text>
                <Text style={styles.suggestionMeta} numberOfLines={1}>
                  {[s.released ? s.released.slice(0, 4) : null, s.rating ? `★ ${s.rating}` : null, s.genres?.slice(0, 2).join(', ')]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <Ionicons name="add-circle" size={28} color={theme.colors.primary} />
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Filters */}
      <View style={styles.filterBlock}>
        <View style={styles.chipRow}>
          <Chip
            label="Haven't played in a while"
            icon="time-outline"
            active={staleOnly}
            onPress={() => setStaleOnly((v) => !v)}
            color={theme.colors.secondary}
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
          {MODE_FILTERS.map((m) => (
            <Chip key={m.id} label={m.label} icon={m.icon} active={modeFilters.includes(m.id)} onPress={() => toggleMode(m.id)} />
          ))}
        </ScrollView>
        {genreOptions.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
            {genreOptions.map((name) => (
              <Chip
                key={name}
                label={name}
                active={genreFilter === name}
                onPress={() => setGenreFilter((cur) => (cur === name ? null : name))}
              />
            ))}
          </ScrollView>
        )}
      </View>

      <View style={styles.countRow}>
        <Text style={styles.count}>
          {anyFilter ? `${filteredGames.length} of ${games.length} games` : `${games.length} game(s) in the pool`}
        </Text>
        {anyFilter && (
          <TouchableOpacity
            onPress={() => { setModeFilters([]); setGenreFilter(null); setStaleOnly(false); }}
            style={styles.clearBtn}
          >
            <Ionicons name="close-circle" size={14} color={theme.colors.textSecondary} />
            <Text style={styles.clearText}>Clear</Text>
          </TouchableOpacity>
        )}
      </View>
      {hiddenUnknown > 0 && (
        <Text style={styles.hiddenNote}>
          {hiddenUnknown} older game(s) have no genre/player info yet, so they're hidden by these filters.
        </Text>
      )}
      {needsInfo && (
        <GlowButton
          title="Fetch missing art & info"
          icon="images-outline"
          size="sm"
          variant="outline"
          onPress={backfillThumbnails}
          loading={backfilling}
          style={styles.refreshBtn}
        />
      )}
    </View>
  );

  return (
    <ScreenBackground>
      <FlatList
        style={styles.container}
        contentContainerStyle={styles.listContent}
        data={filteredGames}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        renderItem={({ item }) => {
          const last = relativeDays(item.lastPickedAt);
          return (
            <Card padded={false} onLongPress={() => removeGame(item)} style={styles.gameCard}>
              <View style={[styles.gameBanner, { borderRadius: theme.radii.md }]}>
                {item.thumbnail ? (
                  <Image source={{ uri: item.thumbnail }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                ) : (
                  <View style={[StyleSheet.absoluteFill, styles.bannerPlaceholder]}>
                    <MaterialCommunityIcons name="gamepad-variant-outline" size={40} color={theme.colors.textMuted} />
                  </View>
                )}
                <LinearGradient colors={theme.gradients.artScrim} style={StyleSheet.absoluteFill} />
                <View style={styles.bannerText}>
                  <Text style={styles.gameTitle} numberOfLines={2}>{item.title}</Text>
                  <Text style={styles.addedBy} numberOfLines={1}>
                    Added by {item.addedByName}{last ? `  ·  Last picked ${last}` : ''}
                  </Text>
                  {(item.genres?.length || item.modes?.length) ? (
                    <View style={styles.tagRow}>
                      {(item.modes || []).map((m) => {
                        const def = MODE_FILTERS.find((f) => f.id === m);
                        return def ? (
                          <View key={m} style={styles.modeTag}>
                            <Ionicons name={def.icon} size={11} color={theme.colors.primary} />
                          </View>
                        ) : null;
                      })}
                      {(item.genres || []).slice(0, 3).map((name) => (
                        <View key={name} style={styles.tag}>
                          <Text style={styles.tagText}>{name}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              </View>
            </Card>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <MaterialCommunityIcons
              name={games.length ? 'filter-remove-outline' : 'controller-classic-outline'}
              size={56}
              color={theme.colors.textMuted}
            />
            <Text style={styles.emptyText}>{games.length ? 'No games match these filters.' : 'No games in the pool yet.'}</Text>
            <Text style={styles.emptySubtext}>{games.length ? 'Try clearing a filter.' : 'Search for PlayStation games above!'}</Text>
          </View>
        }
      />
    </ScreenBackground>
  );
}

const makeStyles = (t) => {
  const ts = textStyles(t);
  return StyleSheet.create({
    container: { flex: 1 },
    listContent: { padding: t.spacing.lg, paddingBottom: t.spacing.xxxl },
    addRow: { flexDirection: 'row', gap: 10, marginBottom: 6 },
    inputWrap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: t.colors.surface,
      borderRadius: t.radii.sm,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: t.colors.border,
    },
    input: { ...ts.body, flex: 1, paddingVertical: 13, paddingHorizontal: 8 },
    addButton: { width: 52 },
    suggestionsContainer: {
      backgroundColor: t.colors.surface,
      borderRadius: t.radii.sm,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: t.effects.glow ? t.colors.primary : t.colors.border,
      overflow: 'hidden',
    },
    suggestionItem: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: t.colors.border,
    },
    suggestionInfo: { flex: 1, marginLeft: 10, marginRight: 6 },
    suggestionTitle: { ...ts.bodySemi },
    suggestionMeta: { ...ts.tiny, marginTop: 2 },
    filterBlock: { marginTop: 10 },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap' },
    chipScroll: { paddingRight: 8 },
    countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 4, marginBottom: 6 },
    count: { ...ts.tiny, textAlign: 'center' },
    clearBtn: { flexDirection: 'row', alignItems: 'center', marginLeft: 10, gap: 3 },
    clearText: { ...ts.tiny, color: t.colors.textSecondary },
    hiddenNote: { ...ts.tiny, textAlign: 'center', marginBottom: 6, color: t.colors.warning },
    refreshBtn: { alignSelf: 'center', marginBottom: 12, marginTop: 4 },
    gameCard: { marginBottom: t.spacing.md },
    gameBanner: { height: 132, overflow: 'hidden', justifyContent: 'flex-end' },
    bannerPlaceholder: { backgroundColor: t.colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
    bannerText: { padding: t.spacing.md },
    gameTitle: { ...ts.title, fontSize: t.type.title.size - 2 },
    addedBy: { ...ts.tiny, color: t.colors.textSecondary, marginTop: 3 },
    tagRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 6, gap: 5 },
    modeTag: {
      width: 22,
      height: 22,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.primarySoft,
    },
    tag: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: t.radii.pill,
      backgroundColor: t.colors.overlay,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.colors.borderStrong,
    },
    tagText: { ...ts.tiny, color: t.colors.textSecondary },
    emptyContainer: { alignItems: 'center', marginTop: 50 },
    emptyText: { ...ts.bodySemi, color: t.colors.textSecondary, marginTop: 12 },
    emptySubtext: { ...ts.small, color: t.colors.textMuted, marginTop: 5 },
  });
};
