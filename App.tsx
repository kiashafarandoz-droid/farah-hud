import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as Speech from 'expo-speech';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Modal,
  PanResponder,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

type Language = 'fa' | 'en';
type AgentId = 'farah' | 'markets' | 'research' | 'organizer' | 'security' | 'social';
type Agent = {
  id: AgentId;
  title: string;
  subtitle: string;
  symbol: string;
  side: 'left' | 'right';
  prompt: string;
};

const AGENTS: Agent[] = [
  { id: 'farah', title: 'FARAH', subtitle: 'AI COMPANION', symbol: '✦', side: 'left', prompt: 'You are FARAH, a concise bilingual personal assistant. Answer safely and clearly.' },
  { id: 'markets', title: 'MARKETS', subtitle: 'MARKET ANALYST', symbol: '⌁', side: 'left', prompt: 'You are a market research assistant. Explain that live prices require a verified source; never invent current quotes.' },
  { id: 'research', title: 'RESEARCH', subtitle: 'RESEARCH AGENT', symbol: '⌕', side: 'left', prompt: 'You are a research assistant. Separate verified facts from uncertainty and cite no sources you did not consult.' },
  { id: 'organizer', title: 'PLANNER', subtitle: 'TASK ORGANIZER', symbol: '◷', side: 'right', prompt: 'You are a planning assistant. Turn the request into clear, realistic next steps.' },
  { id: 'security', title: 'SECURITY', subtitle: 'SAFETY REVIEW', symbol: '⛨', side: 'right', prompt: 'You are a privacy and security assistant. Do not claim to verify biometrics or access device data you cannot access.' },
  { id: 'social', title: 'SOCIAL', subtitle: 'SOCIAL HUB', symbol: '◉', side: 'right', prompt: 'You are a social media helper. Do not claim to connect or control accounts without an authorized integration.' },
];

const COPY = {
  en: {
    connected: 'SYSTEM READY',
    subtitle: 'PERSONAL AI COMPANION',
    listen: 'TAP TO SPEAK',
    type: 'Ask FARAH anything…',
    send: 'SEND',
    settings: 'SETTINGS',
    modules: 'HUD MODULES',
    enabled: 'Enabled',
    apiTitle: 'Gemini connection',
    apiHint: 'Paste your Google AI Studio API key. It is stored only on this device.',
    save: 'SAVE KEY',
    language: 'LANGUAGE',
    close: 'CLOSE',
    working: 'Thinking…',
    missingKey: 'Add your Gemini API key in Settings to use AI replies.',
    micDenied: 'Microphone access is required for voice input.',
    voiceError: 'Voice input could not start on this device.',
    noPersianVoice: 'No Persian speech voice is installed. Install a Persian text-to-speech voice in Android settings.',
    details: 'Agent workspace',
    available: 'Assistant ready',
    liveNote: 'Live integrations appear here when securely connected.',
    saved: 'Saved securely on this device.',
    failed: 'Request failed. Check your connection and Gemini API key.',
  },
  fa: {
    connected: 'سامانه آماده است',
    subtitle: 'دستیار هوشمند شخصی',
    listen: 'برای صحبت لمس کنید',
    type: 'از فرح چیزی بپرسید…',
    send: 'ارسال',
    settings: 'تنظیمات',
    modules: 'پنل‌های HUD',
    enabled: 'فعال',
    apiTitle: 'اتصال Gemini',
    apiHint: 'کلید Google AI Studio را وارد کنید؛ فقط روی همین دستگاه ذخیره می‌شود.',
    save: 'ذخیره کلید',
    language: 'زبان',
    close: 'بستن',
    working: 'در حال فکر کردن…',
    missingKey: 'برای پاسخ هوشمند، کلید Gemini را در تنظیمات وارد کنید.',
    micDenied: 'برای ورودی صوتی باید دسترسی میکروفون داده شود.',
    voiceError: 'شروع ورودی صوتی در این دستگاه ممکن نشد.',
    noPersianVoice: 'صدای فارسی روی دستگاه نصب نیست؛ صدای فارسی را از تنظیمات اندروید نصب کنید.',
    details: 'فضای کار ایجنت',
    available: 'دستیار آماده است',
    liveNote: 'اتصال‌های زنده پس از اتصال امن در این بخش نمایش داده می‌شوند.',
    saved: 'کلید به‌صورت امن روی همین دستگاه ذخیره شد.',
    failed: 'درخواست انجام نشد؛ اتصال اینترنت و کلید Gemini را بررسی کنید.',
  },
} as const;

const PREFS_KEY = 'farah-hud-preferences-v1';
const GEMINI_KEY = 'farah-gemini-api-key';
const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

type Preferences = {
  language: Language;
  enabledAgents: AgentId[];
};

const DEFAULT_PREFS: Preferences = {
  language: 'en',
  enabledAgents: AGENTS.map((agent) => agent.id),
};

export default function App() {
  const [preferences, setPreferences] = useState(DEFAULT_PREFS);
  const [loaded, setLoaded] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeAgent, setActiveAgent] = useState<Agent | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [draftKey, setDraftKey] = useState('');
  const [prompt, setPrompt] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const pulse = useRef(new Animated.Value(1)).current;

  const language = preferences.language;
  const copy = COPY[language];
  const isRtl = language === 'fa';
  const visibleAgents = useMemo(
    () => AGENTS.filter((agent) => preferences.enabledAgents.includes(agent.id)),
    [preferences.enabledAgents]
  );

  useEffect(() => {
    let active = true;
    void Promise.all([
      AsyncStorage.getItem(PREFS_KEY),
      SecureStore.getItemAsync(GEMINI_KEY),
    ]).then(([savedPrefs, savedKey]) => {
      if (!active) return;
      if (savedPrefs) {
        try {
          const parsed = JSON.parse(savedPrefs) as Partial<Preferences>;
          const validIds = AGENTS.map((agent) => agent.id);
          const enabled = parsed.enabledAgents?.filter((id): id is AgentId =>
            validIds.includes(id as AgentId)
          );
          setPreferences({
            language: parsed.language === 'fa' ? 'fa' : 'en',
            enabledAgents: enabled ?? DEFAULT_PREFS.enabledAgents,
          });
        } catch {
          setPreferences(DEFAULT_PREFS);
        }
      }
      setApiKey(savedKey ?? '');
      setDraftKey(savedKey ?? '');
      setLoaded(true);
    }).catch(() => {
      if (active) setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: listening ? 1.12 : 1.04, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [listening, pulse]);

  const persistPrefs = useCallback(async (next: Preferences) => {
    setPreferences(next);
    try {
      await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      Alert.alert('FARAH', 'Could not save preferences on this device.');
    }
  }, []);

  const saveKey = useCallback(async () => {
    const trimmed = draftKey.trim();
    try {
      if (trimmed) await SecureStore.setItemAsync(GEMINI_KEY, trimmed);
      else await SecureStore.deleteItemAsync(GEMINI_KEY);
      setApiKey(trimmed);
      Alert.alert('FARAH', copy.saved);
    } catch {
      Alert.alert('FARAH', 'Secure storage is unavailable on this device.');
    }
  }, [copy.saved, draftKey]);

  const speak = useCallback(async (text: string) => {
    const voices = await Speech.getAvailableVoicesAsync();
    if (language === 'fa' && !voices.some((voice) => voice.language.toLowerCase().startsWith('fa'))) {
      Alert.alert('FARAH', copy.noPersianVoice);
      return;
    }
    Speech.stop();
    Speech.speak(text, { language: language === 'fa' ? 'fa-IR' : 'en-US', rate: 0.94, pitch: 1.0 });
  }, [copy.noPersianVoice, language]);

  const askGemini = useCallback(async (text: string, agent: Agent) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (!apiKey) {
      Alert.alert('FARAH', copy.missingKey, [
        { text: copy.close, style: 'cancel' },
        { text: copy.settings, onPress: () => setSettingsOpen(true) },
      ]);
      return;
    }
    setBusy(true);
    setReply('');
    try {
      const response = await fetch(GEMINI_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: `${agent.prompt}\nRespond in ${language === 'fa' ? 'Persian' : 'English'}.` }],
          },
          contents: [{ role: 'user', parts: [{ text: trimmed }] }],
          generationConfig: { temperature: 0.6, maxOutputTokens: 700 },
        }),
      });
      const data = await response.json() as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        error?: { message?: string };
      };
      if (!response.ok) throw new Error(data.error?.message ?? copy.failed);
      const answer = data.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? '')
        .join('')
        .trim();
      if (!answer) throw new Error(copy.failed);
      setReply(answer);
      setPrompt('');
      await speak(answer);
    } catch (error) {
      Alert.alert('FARAH', error instanceof Error ? error.message : copy.failed);
    } finally {
      setBusy(false);
    }
  }, [apiKey, copy, language, speak]);

  const openVoiceInput = useCallback(async () => {
    const { PermissionsAndroid, Platform, NativeModules } = await import('react-native');
    if (Platform.OS !== 'android' || !NativeModules.FarahVoice) {
      Alert.alert('FARAH', copy.voiceError);
      return;
    }
    const permission = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
      Alert.alert('FARAH', copy.micDenied);
      return;
    }
    try {
      const { NativeEventEmitter } = await import('react-native');
      const voiceEvents = new NativeEventEmitter(NativeModules.FarahVoice);
      const transcriptSubscription = voiceEvents.addListener('farahVoiceTranscript', (event: { text?: string }) => {
        transcriptSubscription.remove();
        errorSubscription.remove();
        setListening(false);
        const spoken = event.text?.trim();
        if (spoken) void askGemini(spoken, activeAgent ?? AGENTS[0]);
      });
      const errorSubscription = voiceEvents.addListener('farahVoiceError', () => {
        transcriptSubscription.remove();
        errorSubscription.remove();
        setListening(false);
        Alert.alert('FARAH', copy.voiceError);
      });
      setListening(true);
      await NativeModules.FarahVoice.startListening(language === 'fa' ? 'fa-IR' : 'en-US');
    } catch {
      setListening(false);
      Alert.alert('FARAH', copy.voiceError);
    }
  }, [activeAgent, askGemini, copy.micDenied, copy.voiceError, language]);

  if (!loaded) {
    return <View style={styles.loading}><ActivityIndicator color="#77E7FF" /></View>;
  }

  const leftAgents = visibleAgents.filter((agent) => agent.side === 'left');
  const rightAgents = visibleAgents.filter((agent) => agent.side === 'right');

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="light-content" backgroundColor="#050A13" />
        <View style={styles.screen}>
          <View pointerEvents="none" style={styles.ambientOne} />
          <View pointerEvents="none" style={styles.ambientTwo} />
          <View style={styles.top}>
            <View>
              <Text style={styles.brand}>FARAH</Text>
              <Text style={styles.tagline}>{copy.subtitle}</Text>
            </View>
            <Pressable onPress={() => setSettingsOpen(true)} style={styles.settingsButton}>
              <Text style={styles.settingsGlyph}>⚙</Text>
              <Text style={styles.settingsLabel}>{copy.settings}</Text>
            </Pressable>
          </View>
          <View style={styles.statusLine}>
            <View style={styles.statusDot} />
            <Text style={styles.statusText}>{copy.connected}</Text>
            <View style={styles.statusRule} />
            <Text style={styles.statusTextSmall}>SECURE · LOCAL</Text>
          </View>

          <View style={[styles.hud, isRtl && styles.hudRtl]}>
            <View style={styles.agentColumn}>
              {leftAgents.map((agent) => (
                <AgentOrb key={agent.id} agent={agent} onPress={() => setActiveAgent(agent)} />
              ))}
            </View>
            <View style={styles.hero}>
              <View style={styles.outerOrbit} />
              <View style={styles.middleOrbit} />
              <Animated.View style={[styles.avatarCore, { transform: [{ scale: pulse }] }]}>
                <View style={styles.avatarHalo}>
                  <Text style={styles.avatarGlyph}>F</Text>
                </View>
              </Animated.View>
              <Text style={styles.heroName}>FARAH</Text>
              <Text style={styles.heroCaption}>{listening ? 'LISTENING…' : copy.available}</Text>
              <View style={styles.wave}>
                {[12, 22, 34, 20, 42, 28, 16, 38, 18, 30, 12].map((height, index) => (
                  <View key={index} style={[styles.waveBar, { height, opacity: 0.45 + (index % 4) * 0.12 }]} />
                ))}
              </View>
            </View>
            <View style={styles.agentColumn}>
              {rightAgents.map((agent) => (
                <AgentOrb key={agent.id} agent={agent} onPress={() => setActiveAgent(agent)} />
              ))}
            </View>
          </View>

          <View style={styles.interaction}>
            {reply ? <Text style={styles.replyPreview} numberOfLines={2}>{reply}</Text> : null}
            <View style={styles.composer}>
              <TextInput
                value={prompt}
                onChangeText={setPrompt}
                placeholder={copy.type}
                placeholderTextColor="#8293A4"
                style={[styles.promptInput, isRtl && styles.rtlText]}
                returnKeyType="send"
                onSubmitEditing={() => void askGemini(prompt, activeAgent ?? AGENTS[0])}
              />
              <Pressable style={styles.sendButton} onPress={() => void askGemini(prompt, activeAgent ?? AGENTS[0])} disabled={busy}>
                {busy ? <ActivityIndicator size="small" color="#06101C" /> : <Text style={styles.sendText}>{copy.send}</Text>}
              </Pressable>
            </View>
            <Animated.View style={{ transform: [{ scale: pulse }] }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.listen}
                onPress={() => void openVoiceInput()}
                style={[styles.micButton, listening && styles.micListening]}
              >
                <Text style={styles.micSymbol}>{listening ? '◉' : '⌁'}</Text>
              </Pressable>
            </Animated.View>
            <Text style={styles.micHint}>{copy.listen}</Text>
          </View>

          <View style={styles.bottomBar}>
            <Text style={styles.bottomText}>FARAH · HUD</Text>
            <Text style={styles.bottomText}>6 MODULES</Text>
            <Text style={styles.bottomText}>v1.0</Text>
          </View>
        </View>
      </SafeAreaView>

      <Modal visible={settingsOpen} transparent animationType="fade" onRequestClose={() => setSettingsOpen(false)}>
        <View style={styles.modalScrim}>
          <View style={styles.panelModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{copy.settings}</Text>
              <Pressable onPress={() => setSettingsOpen(false)}><Text style={styles.closeText}>{copy.close} ×</Text></Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.sectionTitle}>{copy.language}</Text>
              <View style={styles.languageRow}>
                <LanguageButton label="ENGLISH" selected={language === 'en'} onPress={() => void persistPrefs({ ...preferences, language: 'en' })} />
                <LanguageButton label="فارسی" selected={language === 'fa'} onPress={() => void persistPrefs({ ...preferences, language: 'fa' })} />
              </View>
              <Text style={styles.sectionTitle}>{copy.modules}</Text>
              {AGENTS.map((agent) => {
                const enabled = preferences.enabledAgents.includes(agent.id);
                return (
                  <Pressable key={agent.id} onPress={() => {
                    const next = enabled
                      ? preferences.enabledAgents.filter((id) => id !== agent.id)
                      : [...preferences.enabledAgents, agent.id];
                    void persistPrefs({ ...preferences, enabledAgents: next });
                  }} style={styles.moduleRow}>
                    <View style={styles.moduleSymbol}><Text style={styles.moduleSymbolText}>{agent.symbol}</Text></View>
                    <View style={styles.moduleCopy}><Text style={styles.moduleName}>{agent.title}</Text><Text style={styles.moduleSub}>{agent.subtitle}</Text></View>
                    <View style={[styles.toggle, enabled && styles.toggleOn]}><View style={[styles.toggleKnob, enabled && styles.toggleKnobOn]} /></View>
                  </Pressable>
                );
              })}
              <Text style={styles.sectionTitle}>{copy.apiTitle}</Text>
              <Text style={styles.hint}>{copy.apiHint}</Text>
              <TextInput
                value={draftKey}
                onChangeText={setDraftKey}
                placeholder="AIza…"
                placeholderTextColor="#718294"
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                style={styles.keyInput}
              />
              <Pressable onPress={() => void saveKey()} style={styles.primaryAction}><Text style={styles.primaryActionText}>{copy.save}</Text></Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={activeAgent !== null} transparent animationType="fade" onRequestClose={() => setActiveAgent(null)}>
        <View style={styles.modalScrim}>
          <View style={styles.agentModal}>
            <Pressable onPress={() => setActiveAgent(null)} style={styles.agentClose}><Text style={styles.closeText}>{copy.close} ×</Text></Pressable>
            {activeAgent ? (
              <>
                <Text style={styles.agentDetailSymbol}>{activeAgent.symbol}</Text>
                <Text style={styles.modalTitle}>{activeAgent.title}</Text>
                <Text style={styles.agentDetailSubtitle}>{activeAgent.subtitle}</Text>
                <Text style={styles.hint}>{copy.liveNote}</Text>
                <TextInput
                  value={prompt}
                  onChangeText={setPrompt}
                  placeholder={copy.type}
                  placeholderTextColor="#718294"
                  style={[styles.keyInput, isRtl && styles.rtlText]}
                  multiline
                />
                <Pressable onPress={() => void askGemini(prompt, activeAgent)} style={styles.primaryAction} disabled={busy}>
                  <Text style={styles.primaryActionText}>{busy ? copy.working : copy.send}</Text>
                </Pressable>
                {reply ? <Text style={[styles.replyDetail, isRtl && styles.rtlText]}>{reply}</Text> : null}
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </GestureHandlerRootView>
  );
}

function AgentOrb({ agent, onPress }: { agent: Agent; onPress: () => void }) {
  const offset = useRef({ x: 0, y: 0 });
  const pan = useRef(new Animated.ValueXY()).current;
  const responder = useRef(PanResponder.create({
    onPanResponderGrant: () => {
      pan.setValue({ x: 0, y: 0 });
      pan.setOffset(offset.current);
    },
    onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dx) + Math.abs(gesture.dy) > 8,
    onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], { useNativeDriver: false }),
    onPanResponderRelease: (_event, gesture) => {
      offset.current = { x: offset.current.x + gesture.dx, y: offset.current.y + gesture.dy };
      pan.flattenOffset();
    },
  })).current;
  return (
    <Animated.View style={{ transform: [{ translateX: pan.x }, { translateY: pan.y }] }} {...responder.panHandlers}>
      <Pressable onPress={onPress} style={styles.agentOrb}>
        <Text style={styles.agentSymbol}>{agent.symbol}</Text>
        <Text style={styles.agentTitle} numberOfLines={1}>{agent.title}</Text>
        <Text style={styles.agentSubtitle} numberOfLines={1}>{agent.subtitle}</Text>
      </Pressable>
    </Animated.View>
  );
}

function LanguageButton({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.languageButton, selected && styles.languageSelected]}>
      <Text style={[styles.languageText, selected && styles.languageTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#050A13' },
  safe: { flex: 1, backgroundColor: '#050A13' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#050A13' },
  screen: { flex: 1, overflow: 'hidden', paddingHorizontal: 18, paddingTop: 16, paddingBottom: 8, justifyContent: 'space-between' },
  ambientOne: { position: 'absolute', width: 340, height: 340, borderRadius: 200, top: '21%', alignSelf: 'center', backgroundColor: 'rgba(0, 130, 180, 0.08)' },
  ambientTwo: { position: 'absolute', width: 240, height: 240, borderRadius: 200, top: '29%', alignSelf: 'center', borderWidth: 1, borderColor: 'rgba(74, 204, 237, 0.08)' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 1 },
  brand: { color: '#E8F8FF', fontSize: 28, fontWeight: '800', letterSpacing: 7 },
  tagline: { color: '#70CFE8', fontSize: 9, letterSpacing: 2, marginTop: 2 },
  settingsButton: { alignItems: 'center', justifyContent: 'center', width: 56, height: 48 },
  settingsGlyph: { color: '#A8E8F6', fontSize: 22 },
  settingsLabel: { color: '#8AA8B8', fontSize: 8, letterSpacing: 1 },
  statusLine: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 2 },
  statusDot: { width: 6, height: 6, borderRadius: 4, backgroundColor: '#69F5C2' },
  statusText: { color: '#78D9E7', fontSize: 9, letterSpacing: 1.4 },
  statusTextSmall: { color: '#6A8194', fontSize: 8, letterSpacing: 1 },
  statusRule: { height: 1, flex: 1, backgroundColor: 'rgba(107, 210, 232, 0.14)' },
  hud: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: -8 },
  hudRtl: { flexDirection: 'row-reverse' },
  agentColumn: { width: 94, alignItems: 'center', justifyContent: 'center', gap: 22, zIndex: 2 },
  hero: { flex: 1, height: '78%', alignItems: 'center', justifyContent: 'center' },
  outerOrbit: { position: 'absolute', width: 226, height: 226, borderRadius: 130, borderWidth: 1, borderColor: 'rgba(92, 207, 238, 0.18)' },
  middleOrbit: { position: 'absolute', width: 188, height: 188, borderRadius: 100, borderWidth: 1, borderColor: 'rgba(92, 207, 238, 0.3)', borderStyle: 'dashed' },
  avatarCore: { width: 146, height: 146, borderRadius: 90, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(9, 29, 46, 0.8)', borderWidth: 1, borderColor: 'rgba(109, 223, 247, 0.75)', shadowColor: '#52D8F7', shadowOpacity: 0.35, shadowRadius: 30, elevation: 18 },
  avatarHalo: { width: 126, height: 126, borderRadius: 80, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(106, 228, 250, 0.25)', backgroundColor: 'rgba(16, 50, 70, 0.52)' },
  avatarGlyph: { color: '#B9F2FF', fontSize: 68, fontWeight: '200', textShadowColor: '#5BDCFB', textShadowRadius: 18 },
  heroName: { color: '#E5F8FF', fontSize: 16, fontWeight: '700', letterSpacing: 6, marginTop: 22 },
  heroCaption: { color: '#70D1E6', fontSize: 9, letterSpacing: 2, marginTop: 6 },
  wave: { flexDirection: 'row', height: 50, alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 18 },
  waveBar: { width: 3, borderRadius: 4, backgroundColor: '#7DEBFA' },
  agentOrb: { width: 90, minHeight: 82, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, backgroundColor: 'rgba(8, 24, 39, 0.7)', borderRadius: 22, borderWidth: 1, borderColor: 'rgba(81, 183, 212, 0.14)' },
  agentSymbol: { color: '#8FE7F6', fontSize: 22, marginBottom: 2 },
  agentTitle: { color: '#DBF7FE', fontSize: 8, fontWeight: '700', letterSpacing: 1 },
  agentSubtitle: { color: '#7396A6', fontSize: 6, letterSpacing: 0.7, marginTop: 3 },
  interaction: { alignItems: 'center', gap: 10, paddingBottom: 8 },
  replyPreview: { color: '#CAEAF1', fontSize: 12, textAlign: 'center', lineHeight: 18, maxHeight: 40, paddingHorizontal: 12 },
  composer: { width: '100%', minHeight: 48, borderRadius: 18, flexDirection: 'row', alignItems: 'center', padding: 5, backgroundColor: 'rgba(13, 30, 45, 0.95)', borderWidth: 1, borderColor: 'rgba(95, 205, 230, 0.24)' },
  promptInput: { flex: 1, color: '#F0FAFF', paddingHorizontal: 12, paddingVertical: 8, fontSize: 13 },
  rtlText: { textAlign: 'right', writingDirection: 'rtl' },
  sendButton: { minWidth: 58, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#7BE4F2' },
  sendText: { color: '#07121D', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  micButton: { width: 58, height: 58, borderRadius: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#74E3F7', backgroundColor: 'rgba(10, 52, 72, 0.8)', shadowColor: '#50DBF8', shadowOpacity: 0.6, shadowRadius: 18, elevation: 12 },
  micListening: { backgroundColor: 'rgba(51, 105, 121, 0.94)' },
  micSymbol: { color: '#CCF7FF', fontSize: 31, fontWeight: '300' },
  micHint: { color: '#6FAEBB', fontSize: 8, letterSpacing: 2 },
  bottomBar: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderColor: 'rgba(111, 190, 213, 0.13)', paddingTop: 9 },
  bottomText: { color: '#587889', fontSize: 8, letterSpacing: 1 },
  modalScrim: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(1, 5, 11, 0.86)', padding: 20 },
  panelModal: { maxHeight: '90%', borderRadius: 26, padding: 20, backgroundColor: '#091522', borderWidth: 1, borderColor: 'rgba(109, 219, 239, 0.25)' },
  agentModal: { borderRadius: 26, padding: 24, backgroundColor: '#091522', borderWidth: 1, borderColor: 'rgba(109, 219, 239, 0.25)', alignItems: 'center' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  modalTitle: { color: '#E7FAFF', fontSize: 20, fontWeight: '700', letterSpacing: 2 },
  closeText: { color: '#82DDEC', fontSize: 12 },
  sectionTitle: { color: '#7BD7E7', fontSize: 10, fontWeight: '700', letterSpacing: 1.6, marginTop: 16, marginBottom: 10 },
  languageRow: { flexDirection: 'row', gap: 10 },
  languageButton: { flex: 1, alignItems: 'center', padding: 12, borderRadius: 14, backgroundColor: '#0C1C2A', borderWidth: 1, borderColor: '#192D3C' },
  languageSelected: { borderColor: '#76DDED', backgroundColor: '#123041' },
  languageText: { color: '#8DA6B3', fontSize: 11 },
  languageTextSelected: { color: '#D5F9FF', fontWeight: '700' },
  moduleRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: 'rgba(120, 173, 194, 0.09)' },
  moduleSymbol: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#10293A', alignItems: 'center', justifyContent: 'center' },
  moduleSymbolText: { color: '#8EEAF7', fontSize: 17 },
  moduleCopy: { flex: 1, marginLeft: 12 },
  moduleName: { color: '#D7F2F9', fontSize: 11, fontWeight: '700' },
  moduleSub: { color: '#6D8E9D', fontSize: 8, marginTop: 3, letterSpacing: 0.8 },
  toggle: { width: 38, height: 22, borderRadius: 15, backgroundColor: '#243541', justifyContent: 'center', padding: 3 },
  toggleOn: { backgroundColor: '#23677A' },
  toggleKnob: { width: 16, height: 16, borderRadius: 9, backgroundColor: '#8EA2AA' },
  toggleKnobOn: { alignSelf: 'flex-end', backgroundColor: '#A1F0FC' },
  hint: { color: '#879EAA', fontSize: 11, lineHeight: 17, marginBottom: 10 },
  keyInput: { minHeight: 46, width: '100%', color: '#E8FAFF', backgroundColor: '#0B1C2A', borderRadius: 14, borderWidth: 1, borderColor: '#203746', paddingHorizontal: 13, paddingVertical: 11, marginVertical: 7 },
  primaryAction: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#77DFEF', marginTop: 8 },
  primaryActionText: { color: '#07131D', fontWeight: '800', fontSize: 11, letterSpacing: 1.2 },
  agentClose: { alignSelf: 'flex-end' },
  agentDetailSymbol: { color: '#93EAF8', fontSize: 40, marginTop: 12 },
  agentDetailSubtitle: { color: '#7B9AA7', fontSize: 10, letterSpacing: 1.4, marginTop: 5, marginBottom: 20 },
  replyDetail: { color: '#D7F5FA', fontSize: 13, lineHeight: 21, alignSelf: 'stretch', marginTop: 14 },
});
