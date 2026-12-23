import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  MessageCircle,
  Mic,
  MicOff,
  Pause,
  Phone,
  PhoneOff,
  RotateCcw,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PauseModal, VictoryModal } from './components/GameModals';
import {
  ActiveHopAnimation,
  BoardBurst,
  BoardPopup,
  LudoBoard,
} from './components/LudoBoard';
import { OnlineHubModal } from './components/OnlineHubModal';
import { OnlineWaitingRoom } from './components/OnlineWaitingRoom';
import { PlayerCornerCard } from './components/PlayerCornerCard';
import { RoomChatDrawer } from './components/RoomChatDrawer';
import { TitleScreen } from './components/TitleScreen';
import { getGridPointForProgress, OUTER_TRACK } from './game/boardGeometry';
import {
  advanceTurnMessage,
  applyTokenMove,
  chooseBotTokenId,
  createInitialState,
  getActivePlayer,
  rollDice,
} from './game/ludoEngine';
import {
  formatBubblePreview,
  type OnlineRoom,
  type OnlineUserProfile,
  type RoomInvite,
  type RoomMessage,
} from './game/onlineTypes';
import { soundEngine } from './game/sound';
import {
  loadConfig,
  loadMuted,
  loadStats,
  recordMatchResult,
  saveConfig,
  saveMuted,
} from './game/storage';
import {
  GameState,
  GridPoint,
  MatchConfig,
  PersistedStats,
  PLAYER_META,
  PlayerColor,
  ScreenState,
} from './game/types';
import {
  resolveVoiceStatusForPeer,
  type VoicePeerInfo,
} from './game/voiceUtils';
import { auth } from './lib/firebase';
import {
  ensureUserProfile,
  findColorForUid,
  leaveOnlineRoom,
  pushOnlineMove,
  pushOnlineReaction,
  recordOnlineOutcome,
  sendRoomMessage,
  signInWithGoogle,
  signOutUser,
  startOnlineRoom,
  subscribeToPendingInvites,
  subscribeToRoom,
  subscribeToRoomMessages,
} from './lib/onlineService';
import {
  RoomVoiceController,
  subscribeToVoicePeers,
} from './lib/voiceService';

const QUICK_PHRASES = [
  'Nice roll!',
  'Lucky 6!',
  'Good move!',
  'Watch out!',
  'So close!',
];

function makeInitialScreen(): ScreenState {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return 'playing';
    }
  }
  return 'title';
}

export default function App() {
  const [screen, setScreen] = useState<ScreenState>(makeInitialScreen);
  const [config, setConfig] = useState<MatchConfig>(() => loadConfig());
  const [stats, setStats] = useState<PersistedStats>(() => loadStats());
  const [muted, setMuted] = useState<boolean>(() => {
    const m = loadMuted();
    soundEngine.setMuted(m);
    return m;
  });

  // Online multiplayer & Friendship ID state
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [onlineProfile, setOnlineProfile] = useState<OnlineUserProfile | null>(null);
  const [onlineHubOpen, setOnlineHubOpen] = useState(false);
  const [invites, setInvites] = useState<RoomInvite[]>([]);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoom | null>(null);
  const [onlineSyncError, setOnlineSyncError] = useState<string | null>(null);
  const [roomMessages, setRoomMessages] = useState<RoomMessage[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  // WebRTC Voice Call state
  const [voicePeers, setVoicePeers] = useState<VoicePeerInfo[]>([]);
  const [voiceJoined, setVoiceJoined] = useState(false);
  const [voiceJoining, setVoiceJoining] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [speakingUids, setSpeakingUids] = useState<Set<string>>(new Set());
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const [gameState, setGameState] = useState<GameState>(() =>
    createInitialState(loadConfig()),
  );
  const [rolling, setRolling] = useState(false);
  const [displayDice, setDisplayDice] = useState<number | null>(null);
  const [animating, setAnimating] = useState(false);
  const [hopAnim, setHopAnim] = useState<ActiveHopAnimation | null>(null);
  const [popup, setPopup] = useState<BoardPopup | null>(null);
  const [burst, setBurst] = useState<BoardBurst | null>(null);
  const [shaking, setShaking] = useState(false);
  const [speechBubble, setSpeechBubble] = useState<{
    color: PlayerColor;
    text: string;
  } | null>(null);
  const [chatPickerColor, setChatPickerColor] = useState<PlayerColor | null>(null);

  const timersRef = useRef<number[]>([]);
  const effectIdRef = useRef(0);
  const recordedWinRef = useRef(false);
  const reactionSeqRef = useRef(0);
  const lastSeenReactionSeqRef = useRef(0);

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const animatingRef = useRef(animating);
  animatingRef.current = animating;
  const rollingRef = useRef(rolling);
  rollingRef.current = rolling;
  const onlineRoomRef = useRef(onlineRoom);
  onlineRoomRef.current = onlineRoom;
  const onlineProfileRef = useRef(onlineProfile);
  onlineProfileRef.current = onlineProfile;
  const chatOpenRef = useRef(chatOpen);
  chatOpenRef.current = chatOpen;
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const chatInitializedRef = useRef(false);
  const voiceControllerRef = useRef<RoomVoiceController | null>(null);

  const clearScheduledTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    return () => clearScheduledTimers();
  }, [clearScheduledTimers]);

  useEffect(() => {
    document.body.dataset.state = screen;
  }, [screen]);

  // Auth listener & Friendship ID profile loader
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setOnlineProfile(null);
        setInvites([]);
        setAuthReady(true);
        return;
      }
      try {
        const prof = await ensureUserProfile(user);
        setOnlineProfile(prof);
        setAuthError(null);
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : 'Could not load player profile.',
        );
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, []);

  // Pending friend room invites live listener
  useEffect(() => {
    if (!authReady || !onlineProfile?.uid) return;
    return subscribeToPendingInvites(onlineProfile.uid, setInvites);
  }, [authReady, onlineProfile?.uid]);

  const showBoardEffect = useCallback(
    (text: string, point: GridPoint, color: string, withBurst = false) => {
      const id = ++effectIdRef.current;
      setPopup({ id, text, point, color });
      if (withBurst) {
        setBurst({ id, point, color });
        schedule(() => setBurst((b) => (b?.id === id ? null : b)), 520);
      }
      schedule(() => setPopup((p) => (p?.id === id ? null : p)), 1150);
    },
    [schedule],
  );

  // Active online room real-time sync
  const activeRoomCode = onlineRoom?.roomCode ?? null;
  useEffect(() => {
    if (!authReady || !onlineProfile?.uid || !activeRoomCode) return;
    return subscribeToRoom(
      activeRoomCode,
      (room) => {
        if (!room) {
          setOnlineRoom(null);
          setRoomMessages([]);
          setChatOpen(false);
          setUnreadChatCount(0);
          setScreen('title');
          return;
        }
        setOnlineRoom(room);

        if (room.lastReaction && room.lastReaction.seq > lastSeenReactionSeqRef.current) {
          lastSeenReactionSeqRef.current = room.lastReaction.seq;
          setSpeechBubble({
            color: room.lastReaction.color,
            text: room.lastReaction.text,
          });
          schedule(() => {
            setSpeechBubble((cur) =>
              cur?.color === room.lastReaction?.color &&
              cur?.text === room.lastReaction?.text
                ? null
                : cur,
            );
          }, 2200);
        }

        if (room.status === 'playing' && room.gameState) {
          const isRemoteUpdate = room.updatedByUid !== onlineProfileRef.current?.uid;
          setGameState(room.gameState);
          setDisplayDice(room.gameState.diceValue);
          if (screenRef.current !== 'playing') {
            recordedWinRef.current = false;
            setScreen('playing');
          }
          if (isRemoteUpdate && room.gameState.lastEvent) {
            const ev = room.gameState.lastEvent;
            if (ev.type === 'capture') soundEngine.playCapture();
            else if (ev.type === 'home') soundEngine.playHome();
            else if (ev.type === 'boost') soundEngine.playPowerTile('boost');
            else if (ev.type === 'reroll') soundEngine.playPowerTile('reroll');
            else if (ev.hopPath?.length) soundEngine.playHop(0);
          }
        }

        if (room.status === 'finished' && room.gameState) {
          setGameState(room.gameState);
          if (!recordedWinRef.current && room.gameState.winner) {
            recordedWinRef.current = true;
            const myColor = findColorForUid(room, onlineProfileRef.current!.uid);
            const didWin = myColor !== null && room.gameState.winner === myColor;
            soundEngine.playVictory();
            if (onlineProfileRef.current) {
              void recordOnlineOutcome(onlineProfileRef.current, didWin)
                .then(setOnlineProfile)
                .catch(() => {});
            }
            schedule(() => {
              setScreen('gameover');
            }, 650);
          }
        }
      },
      (err) => {
        setOnlineSyncError(err instanceof Error ? err.message : 'Connection lost.');
      },
    );
  }, [authReady, onlineProfile?.uid, activeRoomCode, schedule]);

  const handleSignIn = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled.');
    } finally {
      setSigningIn(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    if (onlineRoom && onlineProfile) {
      await leaveOnlineRoom(onlineRoom, onlineProfile.uid).catch(() => {});
    }
    setOnlineRoom(null);
    await signOutUser().catch(() => {});
    setOnlineProfile(null);
  }, [onlineRoom, onlineProfile]);

  const handleEnterRoom = useCallback((room: OnlineRoom) => {
    clearScheduledTimers();
    recordedWinRef.current = false;
    lastSeenReactionSeqRef.current = room.lastReaction?.seq ?? 0;
    setOnlineSyncError(null);
    setOnlineHubOpen(false);
    setOnlineRoom(room);
    if (room.status === 'playing' && room.gameState) {
      setGameState(room.gameState);
      setScreen('playing');
    } else {
      setScreen('playing');
    }
  }, [clearScheduledTimers]);

  const handleLeaveOnlineRoom = useCallback(async () => {
    clearScheduledTimers();
    if (onlineRoom && onlineProfile) {
      await leaveOnlineRoom(onlineRoom, onlineProfile.uid).catch(() => {});
    }
    setOnlineRoom(null);
    setOnlineSyncError(null);
    setScreen('title');
  }, [clearScheduledTimers, onlineRoom, onlineProfile]);

  const handleStartOnlineMatch = useCallback(async () => {
    if (!onlineRoom || !onlineProfile) return;
    try {
      await startOnlineRoom(onlineRoom, onlineProfile.uid);
    } catch (err) {
      setOnlineSyncError(err instanceof Error ? err.message : 'Could not start match.');
    }
  }, [onlineRoom, onlineProfile]);

  const sendQuickPhrase = useCallback(
    (color: PlayerColor, text: string) => {
      setChatPickerColor(null);
      setSpeechBubble({ color, text });
      schedule(() => {
        setSpeechBubble((cur) =>
          cur?.color === color && cur?.text === text ? null : cur,
        );
      }, 2200);
      if (onlineRoomRef.current && onlineProfileRef.current) {
        const nextSeq = ++reactionSeqRef.current + Date.now();
        lastSeenReactionSeqRef.current = nextSeq;
        void pushOnlineReaction(
          onlineRoomRef.current.roomCode,
          { color, text, seq: nextSeq },
          onlineProfileRef.current.uid,
        ).catch(() => {});
      }
    },
    [schedule],
  );

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      saveMuted(next);
      return next;
    });
  }, []);

  const handleUpdateConfig = useCallback((next: MatchConfig) => {
    setConfig(next);
    saveConfig(next);
    if (screenRef.current === 'title') {
      setGameState(createInitialState(next));
    }
  }, []);

  const startFreshMatch = useCallback(
    (matchConfig?: MatchConfig) => {
      clearScheduledTimers();
      setOnlineRoom(null);
      setOnlineSyncError(null);
      const targetConfig = matchConfig ?? config;
      recordedWinRef.current = false;
      setRolling(false);
      setAnimating(false);
      setHopAnim(null);
      setPopup(null);
      setBurst(null);
      setShaking(false);
      setDisplayDice(null);
      setSpeechBubble(null);
      setChatPickerColor(null);
      setGameState(createInitialState(targetConfig));
      setScreen('playing');
      document.body.dataset.state = 'playing';
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    [clearScheduledTimers, config],
  );

  const handleRoll = useCallback(() => {
    if (
      screenRef.current !== 'playing' ||
      rollingRef.current ||
      animatingRef.current
    ) {
      return;
    }
    const current = gameStateRef.current;
    if (current.phase !== 'roll' || current.winner !== null) {
      return;
    }
    const room = onlineRoomRef.current;
    const profile = onlineProfileRef.current;
    if (room && profile) {
      const myColor = findColorForUid(room, profile.uid);
      if (getActivePlayer(current).color !== myColor) return;
    }

    setRolling(true);
    setChatPickerColor(null);
    soundEngine.playDiceRoll();

    const tumbleValues = [2, 5, 3, 6, 1, 4];
    tumbleValues.forEach((v, idx) => {
      schedule(() => setDisplayDice(v), idx * 55);
    });

    schedule(() => {
      const latest = gameStateRef.current;
      if (screenRef.current !== 'playing' || latest.phase !== 'roll') {
        setRolling(false);
        return;
      }
      const finalValue = Math.floor(Math.random() * 6) + 1;
      setDisplayDice(finalValue);
      setRolling(false);

      const nextState = rollDice(latest, finalValue);
      setGameState(nextState);

      if (onlineRoomRef.current && onlineProfileRef.current) {
        void pushOnlineMove(
          onlineRoomRef.current.roomCode,
          nextState,
          onlineProfileRef.current.uid,
        ).catch(() => {});
      }

      if (nextState.lastEvent?.type === 'tripleSix') {
        soundEngine.playInvalid();
        setShaking(true);
        schedule(() => setShaking(false), 300);
        showBoardEffect('Three 6s · Skip!', { x: 7, y: 7 }, '#C62828', false);
        schedule(() => setGameState((s) => advanceTurnMessage(s)), 950);
      } else if (nextState.lastEvent?.type === 'skip') {
        schedule(() => setGameState((s) => advanceTurnMessage(s)), 720);
      }
    }, 360);
  }, [schedule, showBoardEffect]);

  const handleMoveToken = useCallback(
    (tokenId: number) => {
      if (
        screenRef.current !== 'playing' ||
        rollingRef.current ||
        animatingRef.current
      ) {
        return;
      }
      const current = gameStateRef.current;
      if (
        current.phase !== 'move' ||
        !current.validTokenIds.includes(tokenId) ||
        current.winner !== null
      ) {
        return;
      }
      const room = onlineRoomRef.current;
      const profile = onlineProfileRef.current;
      if (room && profile) {
        const myColor = findColorForUid(room, profile.uid);
        if (getActivePlayer(current).color !== myColor) return;
      }

      const active = getActivePlayer(current);
      const nextState = applyTokenMove(current, tokenId);
      const ev = nextState.lastEvent;

      if (!ev || ev.hopPath.length === 0) {
        setGameState(nextState);
        if (room && profile) {
          void pushOnlineMove(room.roomCode, nextState, profile.uid).catch(() => {});
        }
        return;
      }

      setAnimating(true);
      const stepMs = ev.hopPath.length > 5 ? 95 : 120;

      ev.hopPath.forEach((pt, idx) => {
        schedule(() => {
          soundEngine.playHop(idx);
          setHopAnim({
            color: active.color,
            tokenId,
            point: pt,
            stepKey: idx,
          });
        }, idx * stepMs);
      });

      const totalMs = ev.hopPath.length * stepMs + 85;
      schedule(() => {
        setHopAnim(null);
        setAnimating(false);
        setGameState(nextState);

        if (onlineRoomRef.current && onlineProfileRef.current) {
          void pushOnlineMove(
            onlineRoomRef.current.roomCode,
            nextState,
            onlineProfileRef.current.uid,
          ).catch(() => {});
        }

        const finalPt = ev.hopPath[ev.hopPath.length - 1];
        if (ev.type === 'capture' && ev.captured) {
          soundEngine.playCapture();
          setShaking(true);
          schedule(() => setShaking(false), 280);
          showBoardEffect(
            'Capture! +Roll',
            OUTER_TRACK[ev.captured.atTrackIndex] ?? finalPt,
            PLAYER_META[active.color].primary,
            true,
          );
        } else if (ev.type === 'home') {
          soundEngine.playHome();
          showBoardEffect(
            'Home!',
            getGridPointForProgress(active.color, 56, tokenId),
            '#D49A00',
            true,
          );
        } else if (ev.type === 'boost') {
          soundEngine.playPowerTile('boost');
          showBoardEffect('Boost +2!', finalPt, '#D07200', true);
        } else if (ev.type === 'reroll') {
          soundEngine.playPowerTile('reroll');
          showBoardEffect('Bonus Roll!', finalPt, '#0F63AA', true);
        } else if (ev.type === 'yard') {
          showBoardEffect('Out!', finalPt, PLAYER_META[active.color].primary, false);
        }

        // Local match finish recording (online finish recorded by room listener)
        if (!onlineRoomRef.current && nextState.winner !== null && !recordedWinRef.current) {
          recordedWinRef.current = true;
          const winnerObj = nextState.players.find((p) => p.color === nextState.winner);
          const totalCap = nextState.players.reduce((s, p) => s + p.captures, 0);
          const updatedStats = recordMatchResult(
            nextState.winner,
            winnerObj ? !winnerObj.isBot : false,
            totalCap,
          );
          setStats(updatedStats);
          soundEngine.playVictory();
          schedule(() => {
            if (screenRef.current === 'playing') {
              setScreen('gameover');
            }
          }, 720);
        }
      }, totalMs);
    },
    [schedule, showBoardEffect],
  );

  // Automatic Bot Turn Driver (disabled during online matches!)
  useEffect(() => {
    if (
      onlineRoom ||
      screen !== 'playing' ||
      rolling ||
      animating ||
      gameState.winner !== null
    ) {
      return;
    }
    const active = getActivePlayer(gameState);
    if (!active.isBot) {
      return;
    }

    if (gameState.phase === 'roll') {
      const id = window.setTimeout(() => {
        if (screenRef.current === 'playing' && !onlineRoomRef.current) {
          handleRoll();
        }
      }, 580);
      return () => window.clearTimeout(id);
    }

    if (gameState.phase === 'move') {
      const chosen = chooseBotTokenId(gameState);
      if (chosen !== null) {
        const id = window.setTimeout(() => {
          if (screenRef.current === 'playing' && !onlineRoomRef.current) {
            handleMoveToken(chosen);
          }
        }, 460);
        return () => window.clearTimeout(id);
      }
    }
  }, [onlineRoom, screen, rolling, animating, gameState, handleRoll, handleMoveToken]);

  // Real-time room chat messages subscription
  useEffect(() => {
    if (!authReady || !onlineProfile?.uid || !activeRoomCode) {
      setRoomMessages([]);
      setChatOpen(false);
      setUnreadChatCount(0);
      seenMsgIdsRef.current.clear();
      chatInitializedRef.current = false;
      return;
    }
    seenMsgIdsRef.current.clear();
    chatInitializedRef.current = false;
    return subscribeToRoomMessages(activeRoomCode, (messages) => {
      setRoomMessages(messages);
      if (!chatInitializedRef.current) {
        chatInitializedRef.current = true;
        for (const m of messages) {
          seenMsgIdsRef.current.add(m.id);
        }
        return;
      }
      let newFromOthers = 0;
      let latestFromOther: RoomMessage | null = null;
      const myUid = onlineProfileRef.current?.uid;
      for (const m of messages) {
        if (!seenMsgIdsRef.current.has(m.id)) {
          seenMsgIdsRef.current.add(m.id);
          if (m.senderUid !== myUid) {
            newFromOthers += 1;
            latestFromOther = m;
          }
        }
      }
      if (newFromOthers > 0 && !chatOpenRef.current) {
        setUnreadChatCount((c) => c + newFromOthers);
      }
      if (latestFromOther && screenRef.current === 'playing') {
        const preview = formatBubblePreview(latestFromOther.text);
        const bubbleColor = latestFromOther.senderColor;
        setSpeechBubble({ color: bubbleColor, text: preview });
        schedule(() => {
          setSpeechBubble((cur) =>
            cur?.color === bubbleColor && cur?.text === preview ? null : cur,
          );
        }, 2800);
      }
    });
  }, [activeRoomCode, authReady, onlineProfile?.uid, schedule]);

  const handleOpenChat = useCallback(() => {
    setChatOpen(true);
    setUnreadChatCount(0);
  }, []);

  const handleSendRoomMessage = useCallback(
    async (text: string) => {
      const room = onlineRoomRef.current;
      const profile = onlineProfileRef.current;
      if (!room || !profile) return;
      const myColor = findColorForUid(room, profile.uid) ?? 'red';
      await sendRoomMessage(room.roomCode, profile, myColor, text);
      if (screenRef.current === 'playing') {
        const preview = formatBubblePreview(text);
        setSpeechBubble({ color: myColor, text: preview });
        schedule(() => {
          setSpeechBubble((cur) =>
            cur?.color === myColor && cur?.text === preview ? null : cur,
          );
        }, 2200);
      }
    },
    [schedule],
  );

  // Voice Call peer list & WebRTC cleanup when room changes
  const teardownVoice = useCallback(async () => {
    const ctrl = voiceControllerRef.current;
    voiceControllerRef.current = null;
    setVoiceJoined(false);
    setVoiceJoining(false);
    setMicMuted(false);
    setSpeakingUids(new Set());
    if (ctrl) {
      await ctrl.destroy();
    }
  }, []);

  useEffect(() => {
    if (!authReady || !onlineProfile?.uid || !activeRoomCode) {
      setVoicePeers([]);
      setVoiceError(null);
      void teardownVoice();
      return;
    }
    const unsub = subscribeToVoicePeers(activeRoomCode, (peers) => {
      setVoicePeers(peers);
      voiceControllerRef.current?.syncPeers(peers);
    });
    return () => {
      unsub();
      void teardownVoice();
    };
  }, [activeRoomCode, authReady, onlineProfile?.uid, teardownVoice]);

  const handleToggleVoice = useCallback(async () => {
    const room = onlineRoomRef.current;
    const profile = onlineProfileRef.current;
    if (!room || !profile) return;
    if (voiceControllerRef.current || voiceJoined) {
      setVoiceError(null);
      await teardownVoice();
      return;
    }
    if (voiceJoining) return;
    setVoiceError(null);
    setVoiceJoining(true);
    const myColor = findColorForUid(room, profile.uid) ?? 'red';
    const ctrl = new RoomVoiceController({
      roomCode: room.roomCode,
      profile,
      myColor,
      onSpeakingChange: (uids) => setSpeakingUids(new Set(uids)),
      onError: (msg) => setVoiceError(msg),
    });
    voiceControllerRef.current = ctrl;
    try {
      await ctrl.start();
      if (voiceControllerRef.current === ctrl) {
        setVoiceJoined(true);
        setMicMuted(false);
        ctrl.syncPeers(voicePeers);
      }
    } catch (err) {
      voiceControllerRef.current = null;
      await ctrl.destroy();
      setVoiceJoined(false);
      setVoiceError(
        err instanceof Error ? err.message : 'Could not start voice call.',
      );
    } finally {
      setVoiceJoining(false);
    }
  }, [teardownVoice, voiceJoined, voiceJoining, voicePeers]);

  const handleToggleMicMute = useCallback(() => {
    const ctrl = voiceControllerRef.current;
    if (!ctrl) return;
    setMicMuted((prev) => {
      const next = !prev;
      ctrl.setMicMuted(next);
      return next;
    });
  }, []);

  // Unified Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || onlineHubOpen) return;
      const key = e.key;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';

      if (chatOpen) {
        if (key === 'Escape') {
          e.preventDefault();
          setChatOpen(false);
        }
        return;
      }

      if (isTyping) return;

      if (key === 'm' || key === 'M') {
        handleToggleMute();
        return;
      }

      if (screenRef.current === 'title') {
        if (key === 'Enter' || key === ' ') {
          const target = e.target as HTMLElement | null;
          if (target?.tagName === 'BUTTON' || target?.tagName === 'INPUT') return;
          e.preventDefault();
          startFreshMatch();
        }
        return;
      }

      if (screenRef.current === 'playing') {
        if (onlineRoomRef.current?.status === 'waiting') return;
        if (key === 'Escape' || key === 'p' || key === 'P') {
          e.preventDefault();
          clearScheduledTimers();
          setRolling(false);
          setAnimating(false);
          setHopAnim(null);
          setChatPickerColor(null);
          setScreen('paused');
          return;
        }
        if (!onlineRoomRef.current && (key === 'r' || key === 'R')) {
          e.preventDefault();
          startFreshMatch();
          return;
        }
        const active = getActivePlayer(gameStateRef.current);
        const myOnlineColor =
          onlineRoomRef.current && onlineProfileRef.current
            ? findColorForUid(onlineRoomRef.current, onlineProfileRef.current.uid)
            : null;
        const canAct =
          !active.isBot &&
          (!onlineRoomRef.current || active.color === myOnlineColor) &&
          !rollingRef.current &&
          !animatingRef.current;

        if (canAct) {
          if (key === ' ' || key === 'Enter') {
            if (gameStateRef.current.phase === 'roll') {
              e.preventDefault();
              handleRoll();
            } else if (
              gameStateRef.current.phase === 'move' &&
              gameStateRef.current.validTokenIds.length === 1
            ) {
              e.preventDefault();
              handleMoveToken(gameStateRef.current.validTokenIds[0]);
            }
          } else if (['1', '2', '3', '4'].includes(key)) {
            const idx = Number(key) - 1;
            if (gameStateRef.current.validTokenIds.includes(idx)) {
              e.preventDefault();
              handleMoveToken(idx);
            }
          }
        }
        return;
      }

      if (screenRef.current === 'paused') {
        if (key === 'Escape' || key === 'p' || key === 'P') {
          e.preventDefault();
          setScreen('playing');
        }
        return;
      }

      if (screenRef.current === 'gameover' && !onlineRoomRef.current) {
        if (key === 'Enter' || key === ' ') {
          e.preventDefault();
          startFreshMatch();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chatOpen, clearScheduledTimers, handleMoveToken, handleRoll, handleToggleMute, onlineHubOpen, startFreshMatch]);

  const previewState = useMemo(() => {
    const base = createInitialState(config);
    if (base.players[0]) {
      base.players[0].tokens[0].progress = 4;
      base.players[0].tokens[1].progress = 18;
    }
    if (base.players[1]) {
      base.players[1].tokens[0].progress = 7;
    }
    if (base.players[2]) {
      base.players[2].tokens[0].progress = 12;
      base.players[2].tokens[1].progress = 52;
    }
    if (base.players[3]) {
      base.players[3].tokens[0].progress = 26;
    }
    return base;
  }, [config]);

  const playerByColor = useMemo(() => {
    const map = new Map<PlayerColor, (typeof gameState.players)[number]>();
    for (const p of gameState.players) {
      map.set(p.color, p);
    }
    return map;
  }, [gameState.players]);

  const activePlayer = getActivePlayer(gameState);
  const myOnlineColor =
    onlineRoom && onlineProfile ? findColorForUid(onlineRoom, onlineProfile.uid) : null;
  const isMyOnlineTurn = !onlineRoom || (myOnlineColor !== null && activePlayer.color === myOnlineColor);

  const humanCanRoll =
    screen === 'playing' &&
    (!onlineRoom || onlineRoom.status === 'playing') &&
    !activePlayer.isBot &&
    isMyOnlineTurn &&
    gameState.phase === 'roll' &&
    !rolling &&
    !animating &&
    gameState.winner === null;
  const humanCanMove =
    screen === 'playing' &&
    (!onlineRoom || onlineRoom.status === 'playing') &&
    !activePlayer.isBot &&
    isMyOnlineTurn &&
    gameState.phase === 'move' &&
    !rolling &&
    !animating &&
    gameState.winner === null;

  const renderCornerCard = (color: PlayerColor, side: 'left' | 'right', isTop: boolean) => {
    const p = playerByColor.get(color);
    const isActive = Boolean(p) && activePlayer.color === color && gameState.winner === null;
    const isMe = onlineRoom ? myOnlineColor === color : Boolean(p && !p.isBot && isActive);
    const seatUid = onlineRoom?.seats[color]?.uid;
    const voicePeer = seatUid
      ? voicePeers.find((vp) => vp.uid === seatUid)
      : undefined;
    const voiceStatus = seatUid
      ? resolveVoiceStatusForPeer(voicePeer, speakingUids.has(seatUid))
      : 'off';

    return (
      <PlayerCornerCard
        color={color}
        player={p}
        side={side}
        isActive={isActive}
        isTop={isTop}
        diceValue={displayDice ?? gameState.diceValue}
        rolling={isActive && rolling}
        canRoll={isActive && humanCanRoll}
        onRoll={handleRoll}
        speechText={speechBubble?.color === color ? speechBubble.text : null}
        showChatButton={isMe}
        voiceStatus={voiceStatus}
        onOpenQuickChat={() =>
          setChatPickerColor((cur) => (cur === color ? null : color))
        }
      />
    );
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden royal-arena-bg text-white">
      <div className="relative z-10 min-h-screen flex flex-col">
        {screen === 'title' ? (
          <TitleScreen
            config={config}
            previewState={previewState}
            stats={stats}
            muted={muted}
            friendId={onlineProfile?.friendId ?? null}
            inviteCount={invites.length}
            onChangeConfig={handleUpdateConfig}
            onToggleMute={handleToggleMute}
            onStart={() => startFreshMatch()}
            onOpenOnline={() => setOnlineHubOpen(true)}
          />
        ) : onlineRoom && onlineRoom.status === 'waiting' && onlineProfile ? (
          <OnlineWaitingRoom
            room={onlineRoom}
            profile={onlineProfile}
            unreadChatCount={unreadChatCount}
            voicePeers={voicePeers}
            voiceJoined={voiceJoined}
            voiceJoining={voiceJoining}
            micMuted={micMuted}
            voiceError={voiceError}
            onToggleVoice={() => void handleToggleVoice()}
            onToggleMicMute={handleToggleMicMute}
            onOpenChat={handleOpenChat}
            onStartMatch={() => void handleStartOnlineMatch()}
            onLeave={() => void handleLeaveOnlineRoom()}
          />
        ) : (
          <main className="flex-1 w-full max-w-[680px] mx-auto px-2 py-2.5 sm:px-4 sm:py-3 flex flex-col items-center justify-center gap-2 sm:gap-2.5">
            {/* Compact Top Utility Strip */}
            <div className="w-full flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-display text-lg sm:text-xl font-bold leading-none text-white whitespace-nowrap shrink-0">
                  Ludo <span className="text-[#FFD74E]">Plus</span>
                </span>
                <span className="text-[11px] sm:text-xs text-[#CFE4FF] whitespace-nowrap tabular-nums">
                  {onlineRoom ? (
                    <>
                      <span className="hidden sm:inline">· Room </span>
                      <span className={voiceJoined ? 'hidden sm:inline' : 'sm:hidden'}>
                        {voiceJoined ? '' : '· '}
                      </span>
                      <span className={voiceJoined ? 'hidden sm:inline' : ''}>
                        {onlineRoom.roomCode}
                      </span>
                      <span className="hidden sm:inline">{` · Turn ${gameState.turnNumber}`}</span>
                    </>
                  ) : (
                    <>
                      <span className="hidden sm:inline">{`· ${gameState.mode === 'plus' ? 'Power Tiles' : 'Classic'} `}</span>
                      {`· Turn ${gameState.turnNumber}`}
                    </>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                {onlineRoom && (
                  <>
                    {!voiceJoined ? (
                      <button
                        type="button"
                        tabIndex={-1}
                        disabled={voiceJoining}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          void handleToggleVoice();
                        }}
                        aria-label="Join voice call"
                        title="Voice Call"
                        className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#119E43] hover:bg-[#17B34E] border border-[#F5CE62]/80 text-white flex items-center justify-center shadow-md active:scale-95 transition-colors disabled:opacity-60"
                      >
                        <Phone className="w-4 h-4" />
                        {voicePeers.length > 0 && (
                          <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#FFD23F] text-[10px] font-bold text-[#0B254A] flex items-center justify-center border border-white tabular-nums">
                            {voicePeers.length}
                          </span>
                        )}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            handleToggleMicMute();
                          }}
                          aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
                          title={micMuted ? 'Unmute Mic' : 'Mute Mic'}
                          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg border text-white flex items-center justify-center shadow-md active:scale-95 transition-colors ${
                            micMuted
                              ? 'bg-[#C92A2A] hover:bg-[#E03131] border-[#FF9A9C]'
                              : 'bg-[#119E43] hover:bg-[#17B34E] border-[#8CF5B1]'
                          }`}
                        >
                          {micMuted ? (
                            <MicOff className="w-4 h-4" />
                          ) : (
                            <Mic className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            void handleToggleVoice();
                          }}
                          aria-label="Leave voice call"
                          title="End Voice Call"
                          className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#8E1E1B] hover:bg-[#A82723] border border-[#FF9A9C]/70 text-white flex items-center justify-center shadow-md active:scale-95 transition-colors"
                        >
                          <PhoneOff className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        handleOpenChat();
                      }}
                      aria-label="Open room chat"
                      title="Room Chat"
                      className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#FFD23F] hover:bg-[#FFDD6B] border border-white/70 text-[#0B254A] flex items-center justify-center shadow-md active:scale-95 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      {unreadChatCount > 0 && (
                        <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#E5262B] text-[10px] font-bold text-white flex items-center justify-center border border-white tabular-nums">
                          {unreadChatCount > 9 ? '9+' : unreadChatCount}
                        </span>
                      )}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setOnlineHubOpen(true);
                  }}
                  aria-label="Open friends and online lobby"
                  title="Friends & ID"
                  className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#119E43]/95 hover:bg-[#17B34E] border border-[#F5CE62]/75 text-white flex items-center justify-center shadow-md active:scale-95 transition-colors"
                >
                  <Users className="w-4 h-4" />
                  {invites.length > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#E5262B] text-[10px] font-bold flex items-center justify-center border border-white">
                      {invites.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleToggleMute();
                  }}
                  aria-label={muted ? 'Unmute sound' : 'Mute sound'}
                  title="Mute [M]"
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0D4C96]/90 hover:bg-[#1460B8] border border-[#F5CE62]/65 text-white flex items-center justify-center shadow-md active:scale-95 transition-colors"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                {!onlineRoom && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      startFreshMatch();
                    }}
                    aria-label="Restart match"
                    title="Restart [R]"
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0D4C96]/90 hover:bg-[#1460B8] border border-[#F5CE62]/65 text-white flex items-center justify-center shadow-md active:scale-95 transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    clearScheduledTimers();
                    setRolling(false);
                    setAnimating(false);
                    setScreen('paused');
                  }}
                  aria-label="Pause game"
                  title="Pause [Esc]"
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0D4C96]/90 hover:bg-[#1460B8] border border-[#F5CE62]/65 text-white flex items-center justify-center shadow-md active:scale-95 transition-colors"
                >
                  <Pause className="w-4 h-4" />
                </button>
              </div>
            </div>

            {(onlineSyncError || voiceError) && (
              <div className="w-full px-3 py-1.5 rounded-lg bg-[#8E1E1B]/90 text-xs text-white text-center border border-[#FF9A9C]/50">
                {voiceError ?? onlineSyncError}
              </div>
            )}

            {/* Top Corner Player Cards */}
            <div className="w-full flex items-center justify-between gap-2">
              {renderCornerCard('red', 'left', true)}
              {renderCornerCard('green', 'right', true)}
            </div>

            {/* Centerpiece Bright Classic Ludo Board */}
            <div className="w-full max-w-[min(96vw,580px,calc(100vh-270px))]">
              <LudoBoard
                state={gameState}
                interactive={humanCanMove}
                hopAnim={hopAnim}
                popup={popup}
                burst={burst}
                shaking={shaking}
                onTokenClick={handleMoveToken}
              />
            </div>

            {/* Bottom Corner Player Cards */}
            <div className="w-full flex items-center justify-between gap-2">
              {renderCornerCard('blue', 'left', false)}
              {renderCornerCard('yellow', 'right', false)}
            </div>

            {chatPickerColor && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#08346C]/95 border border-[#F5CE62]/70 shadow-xl">
                {QUICK_PHRASES.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => sendQuickPhrase(chatPickerColor, phrase)}
                    className="px-2.5 py-1 rounded-lg bg-white text-[#0B3C7A] text-xs font-bold hover:bg-[#FFE37A] transition-colors"
                  >
                    {phrase}
                  </button>
                ))}
              </div>
            )}

            {/* Quiet Status + Plus Legend Footer */}
            <div className="w-full flex flex-col items-center gap-0.5 text-center px-2">
              <p
                className="text-xs sm:text-[13px] font-semibold text-white/95 drop-shadow"
                aria-live="polite"
                data-testid="turn-message"
              >
                {gameState.lastMessage}
              </p>
              {gameState.mode === 'plus' && (
                <p className="text-[11px] text-[#CBE2FF]">
                  ▲ +2 Boost · ↻ 1× Bonus Roll · ☆ Safe
                </p>
              )}
            </div>
          </main>
        )}
      </div>

      {onlineHubOpen && (
        <OnlineHubModal
          profile={onlineProfile}
          authReady={authReady}
          signingIn={signingIn}
          authError={authError}
          invites={invites}
          defaultMode={config.mode}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
          onProfileUpdated={setOnlineProfile}
          onEnterRoom={handleEnterRoom}
          onClose={() => setOnlineHubOpen(false)}
        />
      )}

      {chatOpen && onlineRoom && onlineProfile && (
        <RoomChatDrawer
          roomCode={onlineRoom.roomCode}
          playerCount={onlineRoom.playerUids.length}
          myUid={onlineProfile.uid}
          messages={roomMessages}
          onSend={handleSendRoomMessage}
          onClose={() => setChatOpen(false)}
        />
      )}

      {screen === 'paused' && (
        <PauseModal
          onResume={() => setScreen('playing')}
          onRestart={() => {
            if (onlineRoom) {
              setScreen('playing');
              setOnlineHubOpen(true);
            } else {
              startFreshMatch();
            }
          }}
          onMainMenu={() => {
            clearScheduledTimers();
            setRolling(false);
            setAnimating(false);
            setHopAnim(null);
            if (onlineRoom) {
              void handleLeaveOnlineRoom();
            } else {
              setScreen('title');
            }
          }}
        />
      )}

      {screen === 'gameover' && (
        <VictoryModal
          state={gameState}
          stats={stats}
          onPlayAgain={() => {
            if (onlineRoom) {
              setOnlineRoom(null);
              setScreen('title');
              setOnlineHubOpen(true);
            } else {
              startFreshMatch();
            }
          }}
          onMainMenu={() => {
            clearScheduledTimers();
            setRolling(false);
            setAnimating(false);
            setHopAnim(null);
            setOnlineRoom(null);
            setScreen('title');
          }}
        />
      )}
    </div>
  );
}
