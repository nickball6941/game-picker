import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Image,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import { db, firebase } from '../config/firebase';
import { useAuth } from '../context/AuthContext';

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

  const backfillThumbnails = async () => {
    const missing = games.filter((g) => !g.thumbnail && g.rawgId);
    const missingNoId = games.filter((g) => !g.thumbnail && !g.rawgId);
    const total = missing.length + missingNoId.length;
    if (total === 0) {
      Alert.alert('All Good', 'All games already have thumbnails.');
      return;
    }
    Alert.alert(
      'Refresh Thumbnails',
      `Fetching thumbnails for ${total} game(s). This may take a moment.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Go',
          onPress: async () => {
            let updated = 0;
            // Games with rawgId — fetch directly
            for (const game of missing) {
              try {
                const res = await fetch(`https://api.rawg.io/api/games/${game.rawgId}?key=${RAWG_KEY}`);
                const data = await res.json();
                if (data.background_image) {
                  await db.collection('gamePool').doc(game.id).update({ thumbnail: data.background_image });
                  updated++;
                }
              } catch (e) { /* skip */ }
            }
            // Games without rawgId — search by title
            for (const game of missingNoId) {
              try {
                const res = await fetch(`https://api.rawg.io/api/games?key=${RAWG_KEY}&search=${encodeURIComponent(game.title)}&page_size=1&search_precise=true`);
                const data = await res.json();
                const thumb = data.results?.[0]?.background_image;
                if (thumb) {
                  await db.collection('gamePool').doc(game.id).update({
                    thumbnail: thumb,
                    rawgId: data.results[0].id,
                  });
                  updated++;
                }
              } catch (e) { /* skip */ }
            }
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

  return (
    <View style={styles.container}>
      {/* Search Input */}
      <View style={styles.addRow}>
        <TextInput
          style={styles.input}
          placeholder="Search PlayStation games..."
          placeholderTextColor="#666"
          value={searchText}
          onChangeText={setSearchText}
          onSubmitEditing={addGameManual}
          returnKeyType="done"
        />
        {searching ? (
          <View style={styles.addButton}>
            <ActivityIndicator color="#fff" />
          </View>
        ) : (
          <TouchableOpacity style={styles.addButton} onPress={addGameManual}>
            <Text style={styles.addButtonText}>+</Text>
          </TouchableOpacity>
        )}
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
              {s.thumbnail ? (
                <Image source={{ uri: s.thumbnail }} style={styles.suggestionThumb} />
              ) : (
                <View style={[styles.suggestionThumb, styles.noThumb]}>
                  <Text style={styles.noThumbText}>🎮</Text>
                </View>
              )}
              <View style={styles.suggestionInfo}>
                <Text style={styles.suggestionTitle} numberOfLines={1}>
                  {s.title}
                </Text>
                <Text style={styles.suggestionMeta} numberOfLines={1}>
                  {s.released ? s.released.slice(0, 4) : ''}{s.rating ? ` · ⭐ ${s.rating}` : ''}
                </Text>
              </View>
              <Text style={styles.suggestionAdd}>+</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <Text style={styles.count}>{games.length} game(s) in the pool</Text>
      {games.some((g) => !g.thumbnail) && (
        <TouchableOpacity style={styles.refreshBtn} onPress={backfillThumbnails}>
          <Text style={styles.refreshBtnText}>🖼️ Refresh Thumbnails</Text>
        </TouchableOpacity>
      )}

      {/* Game List */}
      <FlatList
        data={games}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.gameItem}
            onLongPress={() => removeGame(item)}
          >
            {item.thumbnail ? (
              <Image source={{ uri: item.thumbnail }} style={styles.gameThumb} />
            ) : (
              <View style={[styles.gameThumb, styles.gameThumbPlaceholder]}>
                <Text style={{ fontSize: 20 }}>🎮</Text>
              </View>
            )}
            <View style={styles.gameInfo}>
              <Text style={styles.gameTitle}>{item.title}</Text>
              <Text style={styles.addedBy}>Added by {item.addedByName}</Text>
            </View>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyEmoji}>🕹️</Text>
            <Text style={styles.emptyText}>No games in the pool yet.</Text>
            <Text style={styles.emptySubtext}>Search for PlayStation games above!</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a2e',
    padding: 16,
  },
  addRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 4,
  },
  input: {
    flex: 1,
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 14,
    color: '#eee',
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#0f3460',
  },
  addButton: {
    backgroundColor: '#e94560',
    borderRadius: 12,
    width: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonText: {
    color: '#fff',
    fontSize: 28,
    fontWeight: 'bold',
  },
  suggestionsContainer: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#0f3460',
    overflow: 'hidden',
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#0f3460',
  },
  suggestionThumb: {
    width: 50,
    height: 50,
    borderRadius: 8,
    backgroundColor: '#0f3460',
  },
  noThumb: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  noThumbText: {
    fontSize: 22,
  },
  suggestionInfo: {
    flex: 1,
    marginLeft: 10,
  },
  suggestionTitle: {
    color: '#eee',
    fontSize: 14,
    fontWeight: '600',
  },
  suggestionMeta: {
    color: '#888',
    fontSize: 12,
    marginTop: 2,
  },
  suggestionAdd: {
    color: '#e94560',
    fontSize: 24,
    fontWeight: 'bold',
    paddingHorizontal: 10,
  },
  count: {
    color: '#666',
    fontSize: 13,
    marginBottom: 6,
    marginTop: 8,
    textAlign: 'center',
  },
  refreshBtn: {
    backgroundColor: '#0f3460',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 16,
    alignSelf: 'center',
    marginBottom: 10,
  },
  refreshBtnText: {
    color: '#eee',
    fontSize: 13,
    fontWeight: '600',
  },
  gameItem: {
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  gameThumb: {
    width: 60,
    height: 60,
    borderRadius: 8,
  },
  gameThumbPlaceholder: {
    backgroundColor: '#0f3460',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gameInfo: {
    flex: 1,
    marginLeft: 12,
  },
  gameTitle: {
    color: '#eee',
    fontSize: 16,
    fontWeight: '600',
  },
  addedBy: {
    color: '#666',
    fontSize: 12,
    marginTop: 3,
  },
  emptyContainer: {
    alignItems: 'center',
    marginTop: 60,
  },
  emptyEmoji: {
    fontSize: 50,
    marginBottom: 15,
  },
  emptyText: {
    color: '#888',
    fontSize: 16,
    fontWeight: '600',
  },
  emptySubtext: {
    color: '#555',
    fontSize: 13,
    marginTop: 5,
  },
});
