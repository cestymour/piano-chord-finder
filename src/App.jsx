import { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo, useId, createContext, useContext, useSyncExternalStore } from "react";
import { createPortal, flushSync } from "react-dom";
import './App.css';
import useBluetoothMIDI from "./useBluetoothMIDI";
import useMicrophone, { MIC_DEFAULT_ENGINE } from "./useMicrophone";
import useWakeLock from "./useWakeLock";
import { DEV_TOOLS } from "./devTools.js";
import { createSimRecording, saveSimFile, simFileBase } from "./simRecorder";
import { dispatchMidiMessage } from "./midiMessages";
import { createBackNav } from "./backNav.js";
import {
  playPianoNote,
  playPianoArpeggio,
  playPianoChord,
  stopPianoNote,
  stopAllPianoNotes,
  setPianoSoundEnabled,
  subscribePianoNotes,
} from "./pianoSound";
import {
  ACCIDENTALS,
  BLACK_KEY_PCS,
  CHORD_TEMPLATES,
  DEFAULT_ACCIDENTALS,
  DEFAULT_ROMAN_NOTATION,
  MAX_SIGNATURE,
  ROMAN_NOTATIONS,
  buildChordVoicing,
  buildPendingNotePairs,
  describeVoicing,
  identifyChords,
  inversionCount,
  makeKey,
  rankForKey,
  romanNumeral,
  romanText,
  scaleDegrees,
} from "./chords";
import {
  EMPTY_KEY_PICKER,
  EMPTY_PROGRESSION,
  EMPTY_SEEN,
  addToProgression,
  buildsOn,
  chordKey,
  defaultSignature,
  historyEntry,
  notesKey,
  pcsKey,
  pickerKey,
  releaseBlocked,
  restProgression,
  seeNotes,
  setKeyMode,
  stepSignature,
  tapTonic,
  tonicFromPlayed,
} from "./tonality.js";
import { buildScoreNotes, chooseStaves } from "./score.js";
import { drawChordScore, drawKeySignature, loadVexFlow } from "./scoreRenderer.js";
import { ALTERED_COLUMNS, ALTERED_ROWS, MATRIX_COLUMNS, MATRIX_ROWS } from "./explorerLayout.js";
import {
  DEFAULT_LANGUAGE,
  I18nContext,
  LANGUAGES,
  LANGUAGE_CODES,
  createI18n,
  useI18n,
} from "./i18n";
import {
  ACCENT_STORAGE_KEY,
  DEFAULT_ACCENT_HUE,
  DEFAULT_THEME,
  THEMES,
  THEME_STORAGE_KEY,
  accentColor,
  applyAppearance,
  normalizeHue,
  resolveTheme,
} from "./theme.js";

// ─────────────────────────────────────────────
// MIDI CONNECTION HOOK
// ─────────────────────────────────────────────

// Ports MIDI virtuels du système (« Midi Through » sous Linux) : ce ne sont pas des instruments.
const VIRTUAL_MIDI_PORT = /\bthrough\b/i;

/**
 * Entrées Web MIDI : câble USB, ou piano Bluetooth jumelé au niveau du système.
 * Chaque callback reçoit d'abord la source (`midi:<id du port>`), pour que les notes
 * et la pédale de chaque instrument restent séparées. onRelease(source) signale un port
 * disparu : ses touches tenues ne recevront plus de note off.
 *
 * L'accès n'est demandé tout seul que s'il est déjà accordé (permissions.query) :
 * sinon, la demande du navigateur arriverait à l'ouverture, sans explication.
 * requestAccess() la déclenche sur un geste de l'utilisateur (bouton « Autoriser »).
 *
 * Retourne { status, devices, requestAccess } :
 * - status : "pending" | "prompt" (accès à demander) | "connected" | "disconnected"
 *   | "denied" (accès refusé) | "unsupported"
 * - devices : noms des instruments écoutés
 */
function useMIDI(callbacks) {
  const [midiState, setMidiState] = useState(() => ({
    status: navigator.requestMIDIAccess ? "pending" : "unsupported",
    devices: [],
  }));

  // Callbacks lus au moment du message : l'accès MIDI n'est demandé qu'une fois.
  const callbacksRef = useRef(callbacks);
  useEffect(() => {
    callbacksRef.current = callbacks;
  }, [callbacks]);

  // Demande d'accès, fournie par l'effet ci-dessous (appelée sur un geste de l'utilisateur)
  const requestRef = useRef(() => {});
  const requestAccess = useCallback(() => requestRef.current(), []);

  useEffect(() => {
    if (!navigator.requestMIDIAccess) return; // état initial "unsupported"

    let cancelled = false;
    let access = null;
    let requested = false; // demande en cours ou accordée
    let permission = null; // PermissionStatus "midi", si le navigateur le fournit
    let inputs = new Map(); // source → port écouté

    const handleMidiMessage = (event) => {
      const [status, data1 = 0, data2 = 0] = event.data;
      const source = `midi:${event.currentTarget?.id ?? event.target?.id}`;
      const { onNoteOn, onNoteOff, onSustain } = callbacksRef.current;
      dispatchMidiMessage(status, data1, data2, {
        onNoteOn: (note, velocity) => onNoteOn(source, note, velocity),
        onNoteOff: (note) => onNoteOff(source, note),
        onSustain: (down) => onSustain(source, down),
      });
    };

    const attachListeners = () => {
      const next = new Map();
      const names = new Set();
      access.inputs.forEach(input => {
        if (input.state === "disconnected" || VIRTUAL_MIDI_PORT.test(input.name ?? "")) return;
        input.onmidimessage = handleMidiMessage;
        next.set(`midi:${input.id}`, input);
        names.add(input.name || "MIDI");
      });
      // Ports disparus : on ne les écoute plus, et seules leurs notes sont relâchées
      // (brancher ou débrancher un autre instrument ne touche pas à l'accord en cours).
      inputs.forEach((input, source) => {
        if (next.has(source)) return;
        input.onmidimessage = null;
        callbacksRef.current.onRelease(source);
      });
      inputs = next;

      const devices = [...names];
      setMidiState(prev =>
        prev.devices.join("\n") === devices.join("\n") && prev.status !== "pending"
          ? prev
          : { status: devices.length > 0 ? "connected" : "disconnected", devices }
      );
    };

    const request = () => {
      if (requested || cancelled) return;
      requested = true;
      setMidiState({ status: "pending", devices: [] });
      navigator.requestMIDIAccess()
        .then(midiAccess => {
          if (cancelled) return;
          access = midiAccess;
          attachListeners();
          access.onstatechange = attachListeners;
        })
        .catch(() => {
          if (cancelled) return;
          requested = false;
          // Demande fermée sans répondre : on la propose de nouveau. Sinon, accès refusé.
          const state = permission?.state === "prompt" ? "prompt" : "denied";
          setMidiState({ status: state, devices: [] });
        });
    };
    requestRef.current = request;

    // Autorisation déjà accordée : écoute immédiate. À demander : bouton « Autoriser ».
    // Un changement dans les paramètres du site est suivi (onchange).
    const applyPermission = (state) => {
      if (cancelled || requested) return;
      if (state === "granted") request();
      else setMidiState({ status: state === "denied" ? "denied" : "prompt", devices: [] });
    };

    void (async () => {
      try {
        permission = await navigator.permissions.query({ name: "midi" });
      } catch {
        permission = null; // autorisation "midi" inconnue de ce navigateur
      }
      if (cancelled) return;
      if (!permission) {
        applyPermission("prompt");
        return;
      }
      permission.onchange = () => applyPermission(permission.state);
      applyPermission(permission.state);
    })();

    return () => {
      cancelled = true;
      if (permission) permission.onchange = null;
      if (access) access.onstatechange = null;
      inputs.forEach((input, source) => {
        input.onmidimessage = null;
        callbacksRef.current.onRelease(source);
      });
      inputs = new Map();
    };
  }, []);

  return { ...midiState, requestAccess };
}

// ─────────────────────────────────────────────
// BLUETOOTH MIDI BUTTON COMPONENT
// ─────────────────────────────────────────────

function BluetoothIcon({ className }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="6.5 6.5 17.5 17.5" />
      <polyline points="6.5 17.5 17.5 6.5" />
      <polyline points="12 2 17.5 6.5 12 11 17.5 17.5 12 22" />
      <line x1="12" y1="2" x2="12" y2="22" />
    </svg>
  );
}

/**
 * Petite ligne sous le libellé d'un rond : « MIDI » sous Bluetooth et USB (ce n'est pas
 * le Bluetooth audio : jumeler le piano comme une enceinte ne marche pas, il faut un
 * piano avec une sortie MIDI), « BÊTA » sous Micro, ou le problème de la source
 * (`state`, texte de l'interface : autre police). Hors du flux, sous le libellé : les
 * libellés de tous les ronds restent à la même hauteur.
 */
function RoundSub({ children = "MIDI", state = false }) {
  return <span className={`round-sub${state ? " round-sub--state" : ""}`}>{children}</span>;
}

// ─────────────────────────────────────────────
// ÉTAT DES SOURCES (ronds de l'accueil et de la ligne d'état)
// Deux aspects seulement : utilisable, même après un échec (un toucher réessaie), ou
// indisponible (gris : impossible sans changer de navigateur ou de réglage ; un toucher
// explique). La petite ligne sous le nom dit le problème précis. Résultat :
// { unavailable: clé du message, sub: clé de la petite ligne, retry: "bt" | "mic" }.
// ─────────────────────────────────────────────

function bluetoothState(btStatus, btError) {
  if (btStatus === "unsupported") return { unavailable: "bt.unsupported", sub: "sub.unsupported" };
  if (btStatus === "lost") return { sub: "sub.lost" };
  if (btStatus !== "error") return {};
  if (btError === "denied") return { unavailable: "bt.error.denied", sub: "sub.denied", retry: "bt" };
  if (btError === "failed") return { sub: "sub.failed" };
  if (btError === "adapterOff") return { sub: "sub.adapterOff" };
  return {}; // sélecteur fermé sans choix : un simple conseil
}

function microphoneState(mic, usbConnected) {
  const on = mic.micStatus === "listening" || mic.micStatus === "starting";
  if (mic.micStatus === "unsupported") return { unavailable: "mic.unsupported", sub: "sub.unsupported" };
  if (MIC_EXCLUSIVE && usbConnected && !on) return { unavailable: "mic.usbBlocked", sub: "mic.usbBlocked" };
  if (mic.micStatus !== "error") return {};
  if (mic.micError === "denied") return { unavailable: "mic.error.denied", sub: "sub.denied", retry: "mic" };
  if (mic.micError === "noDevice") return { unavailable: "mic.error.noDevice", sub: "sub.noMic", retry: "mic" };
  return { sub: "sub.micFailed" };
}

// USB : son rond ouvre toujours son explication (UsbPopup), indisponible ou non
function usbState(midi) {
  if (midi.status === "unsupported") return { unavailable: "usb", sub: "sub.unsupported" };
  if (midi.status === "denied") return { unavailable: "usb", sub: "sub.denied" };
  return {};
}

/** Message d'un échec Bluetooth ou micro qui vient d'arriver (clé), ou null. */
function freshNoticeKeys(btStatus, btError, mic) {
  return {
    bt: btStatus === "lost" ? "bt.lost" : btStatus === "error" && btError ? `bt.error.${btError}` : null,
    mic: mic.micStatus === "error" && mic.micError ? `mic.error.${mic.micError}` : null,
  };
}

/**
 * Fenêtre des messages des sources, une par écran (accueil, ligne d'état) : explication
 * d'une source indisponible, ouverte au toucher de son rond (`explain`), ou d'un échec
 * qui vient d'arriver, ouverte d'elle-même une fois. Avec « Réessayer » quand un nouvel
 * essai peut marcher (accès refusé puis autorisé, micro branché). Renvoie
 * { noticeId, explain, node } ; node va dans le rendu.
 */
function useSourceNotice(popup, { btStatus, btError, mic, onRetryBt, onRetryMic }) {
  const { t } = useI18n();
  const noticeId = useId();
  const [notice, setNotice] = useState(null);

  const show = useCallback((next) => {
    setNotice(next);
    popup.open(noticeId);
  }, [popup, noticeId]);

  // Nouvel échec : affiché une fois, à son apparition (ajusté pendant le rendu)
  const keys = freshNoticeKeys(btStatus, btError, mic);
  const [seen, setSeen] = useState(keys);
  if (seen.bt !== keys.bt || seen.mic !== keys.mic) {
    setSeen(keys);
    if (keys.bt && keys.bt !== seen.bt) {
      // Sélecteur fermé sans choix : pas une erreur, le conseil « Votre piano n'apparaît pas ? »
      const hint = btStatus === "error" && btError === "cancelled";
      show({ key: keys.bt, tone: hint ? undefined : "warn", retry: bluetoothState(btStatus, btError).retry });
    } else if (keys.mic && keys.mic !== seen.mic) {
      show({ key: keys.mic, tone: "warn", retry: microphoneState(mic, false).retry });
    }
  }

  // Toucher un rond indisponible : ouvre son explication, ou la referme
  const explain = (key, retry) => {
    if (popup.openId === noticeId && notice?.key === key) popup.close();
    else show({ key, tone: "warn", retry });
  };

  const retry = () => {
    popup.close();
    (notice.retry === "bt" ? onRetryBt : onRetryMic)();
  };
  const node = popup.openId === noticeId && notice && popup.render(
    <Popup id={noticeId} tone={notice.tone} title={t(notice.key)}>
      <p className="popup__text">{t(`${notice.key}.help`)}</p>
      {notice.retry && <button type="button" className="usb-allow" onClick={retry}>{t("source.retry")}</button>}
    </Popup>
  );
  return { noticeId, explain, node };
}

const BT_LOADING_LABELS = {
  scanning: "bt.scanning",
  connecting: "bt.connecting",
  reconnecting: "bt.reconnecting",
};

/**
 * Gros bouton rond de connexion Bluetooth. Quand un piano est déjà connu (choisi avant
 * une coupure, une déconnexion, ou retrouvé à l'ouverture), il propose de s'y reconnecter
 * sans sélecteur, avec un lien pour choisir un autre piano. Indisponible (navigateur sans
 * Web Bluetooth, accès refusé) : grisé, un toucher explique pourquoi (`onExplain`).
 */
function BluetoothMIDIButton({
  btStatus, btError, knownDevice, onConnect, onReconnect, onUsePiano, onExplain, noticeId, aside,
}) {
  const { t } = useI18n();
  const loadingLabel = BT_LOADING_LABELS[btStatus];
  const isLoading = Boolean(loadingLabel);
  // Déjà connecté (retour à l'accueil) : rond allumé, qui ramène à l'écran Piano
  const connected = btStatus === "connected";
  const state = bluetoothState(btStatus, btError);
  const offerReconnect = knownDevice && !isLoading && !connected && !state.unavailable;

  let onClick = connected ? onUsePiano : offerReconnect ? onReconnect : onConnect;
  let ariaLabel = connected
    ? [t("bt.connect"), knownDevice?.name, t("connect.resume")].filter(Boolean).join(" : ")
    : offerReconnect
      ? [t("bt.reconnect"), knownDevice.name, state.sub && t(state.sub)].filter(Boolean).join(" ")
      : t("bt.connectAria");
  if (state.unavailable) {
    onClick = () => onExplain(state.unavailable, state.retry);
    ariaLabel = `${t("bt.connect")} : ${t(state.sub)}`;
  } else if (!offerReconnect && state.sub) {
    ariaLabel = `${ariaLabel} : ${t(state.sub)}`;
  }

  return (
    <div className="bt-connect-container">
      <div className="bt-connect-row">
      <div className="bt-connect-btn-wrap" style={{ viewTransitionName: "vt-src-bt" }}>
      <button
        className={`bt-connect-btn${isLoading ? " bt-connect-btn--loading" : ""}${connected ? " bt-connect-btn--ready" : ""}${state.unavailable ? " round--unavailable" : ""}`}
        onClick={onClick}
        disabled={isLoading}
        aria-label={isLoading ? undefined : ariaLabel}
        aria-disabled={state.unavailable ? true : undefined}
        aria-controls={state.unavailable ? noticeId : undefined}
      >
        <BluetoothIcon className="bt-connect-icon" />

        {/* Même libellé court que les autres ronds ; dessous, le problème, sinon le nom
            du piano connu, sinon « MIDI » */}
        <span className="bt-connect-label">
          {isLoading ? (
            t(loadingLabel)
          ) : (
            <>
              {t("bt.connect")}
              {state.sub ? <RoundSub state>{t(state.sub)}</RoundSub>
                : (offerReconnect || connected) && knownDevice?.name
                  ? <span className="bt-connect-device">{knownDevice.name}</span>
                  : <RoundSub />}
            </>
          )}
        </span>
      </button>
      </div>
      {aside}
      </div>

      {offerReconnect && (
        <button className="bt-connect-other" onClick={onConnect}>
          {t("bt.other")}
        </button>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// BULLES D'INFORMATION : les longues explications restent cachées
// derrière un bouton ⓘ, pour garder des écrans épurés.
// ─────────────────────────────────────────────

function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="11" x2="12" y2="17" />
      <circle cx="12" cy="7.5" r="0.6" fill="currentColor" />
    </svg>
  );
}

/** Bouton ⓘ seul (ouvre ou ferme la bulle associée, identifiée par bubbleId). */
function InfoButton({ open, onToggle, bubbleId }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className={`info-btn${open ? " info-btn--open" : ""}`}
      aria-expanded={open}
      aria-controls={bubbleId}
      aria-label={t("info.more")}
      title={t("info.more")}
      onClick={onToggle}
    >
      <InfoIcon />
    </button>
  );
}

// Bouton retour du téléphone (et « précédent » du navigateur) : voir backNav.js
const backNav = typeof window === "undefined" ? null : createBackNav(window);

/** Fenêtre ouverte (`open`) : un retour la ferme en appelant `close`. */
function useBackClose(open, close) {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    if (!open || !backNav) return;
    const token = backNav.openOverlay(() => closeRef.current());
    return () => backNav.releaseOverlay(token);
  }, [open]);
}

/**
 * Écran affiché (`view`) suivi dans l'historique ; un retour appelle `applyView` avec
 * l'écran précédent.
 */
function useViewHistory(view, applyView) {
  const applyRef = useRef(applyView);
  useEffect(() => {
    applyRef.current = applyView;
  });
  const initialView = useRef(view);
  useEffect(() => {
    backNav?.start(initialView.current, (v) => applyRef.current(v));
  }, []);
  useEffect(() => {
    backNav?.setView(view);
  }, [view]);
}

/**
 * Fenêtres d'information (écran de connexion, paramètres) : au lieu de s'ouvrir sous leur
 * bouton (ce qui décale l'écran), elles s'affichent dans une zone flottante (portail).
 * Valeur : { openId, toggle(id), close(), render(node) }, créée par usePopupZone.
 */
const PopupContext = createContext(null);

/**
 * Zone de fenêtres d'information : une seule ouverte à la fois. Un toucher hors de la
 * fenêtre (et hors de son bouton) ou Échap la referme. Renvoie { popup, slotRef } :
 * popup va dans PopupContext, slotRef sur l'élément `.popup-zone` qui les accueille.
 * `keepOpen` : sélecteur CSS des zones dont un toucher ne referme pas la fenêtre
 * (le clavier à l'écran, pour jouer la tonique pendant le choix de la tonalité).
 */
function usePopupZone(keepOpen = null) {
  const [openId, setOpenId] = useState(null);
  const [slot, setSlot] = useState(null);
  const close = useCallback(() => setOpenId(null), []);

  const popup = useMemo(() => ({
    openId,
    toggle: (id) => setOpenId((o) => (o === id ? null : id)),
    open: setOpenId,
    close,
    render: (node) => slot && createPortal(node, slot),
  }), [openId, slot, close]);

  // Retour : ferme la fenêtre ouverte (passer d'une fenêtre à l'autre garde la même entrée)
  useBackClose(openId !== null, close);

  useEffect(() => {
    if (!openId) return;
    const onPointerDown = (e) => {
      if (slot?.contains(e.target)) return;
      if (e.target.closest?.(`[aria-controls="${CSS.escape(openId)}"]`)) return;
      if (keepOpen && e.target.closest?.(keepOpen)) return;
      setOpenId(null);
    };
    const onKeyDown = (e) => {
      if (e.key !== "Escape") return;
      // Dans les paramètres, Échap ferme la fenêtre d'information, pas les paramètres
      e.preventDefault();
      setOpenId(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openId, slot, keepOpen]);

  return { popup, slotRef: setSlot };
}

/** Croix en haut à droite d'une petite fenêtre (un toucher dehors la ferme aussi). */
function PopupClose({ onClose }) {
  const { t } = useI18n();
  return (
    <button type="button" className="popup__close" onClick={onClose} aria-label={t("popup.close")} title={t("popup.close")}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );
}

function Popup({ id, tone, title, children }) {
  const popup = useContext(PopupContext);
  return (
    <div id={id} className={`popup${tone ? ` popup--${tone}` : ""}`}>
      {popup && <PopupClose onClose={popup.close} />}
      {title && <p className="popup__title">{title}</p>}
      {children}
    </div>
  );
}

/** Bouton ⓘ dont l'explication s'ouvre dans la zone des fenêtres d'information. */
function PopupInfoButton({ title, tone, children }) {
  const popup = useContext(PopupContext);
  const id = useId();
  const open = popup.openId === id;
  return (
    <>
      <InfoButton open={open} onToggle={() => popup.toggle(id)} bubbleId={id} />
      {open && popup.render(
        <Popup id={id} tone={tone} title={title}>
          <p className="popup__text">{children}</p>
        </Popup>
      )}
    </>
  );
}

/** Puce de légende « symbole = sens » : le symbole (avant le premier « = ») ressort. */
function LegendItem({ text }) {
  const at = text.indexOf(" = ");
  if (at < 0) return text;
  return (
    <>
      <span className="help-text__sym">{text.slice(0, at)}</span>
      {" = "}
      {text.slice(at + 3)}
    </>
  );
}

/**
 * Texte d'aide : chaque ligne (« \n » dans la traduction) est un paragraphe, sauf
 * celles qui commencent par « • », regroupées en liste à puces. Les puces sont
 * réservées aux vraies énumérations : trop de puces se lisent aussi mal qu'un bloc.
 */
function HelpText({ text }) {
  const blocks = [];
  for (const line of text.split("\n")) {
    const item = line.startsWith("• ") ? line.slice(2) : null;
    const last = blocks[blocks.length - 1];
    if (item === null) blocks.push(line);
    else if (Array.isArray(last)) last.push(item);
    else blocks.push([item]);
  }
  if (blocks.length === 1 && !Array.isArray(blocks[0])) return <p className="popup__text">{text}</p>;
  return (
    <div className="help-text">
      {blocks.map((block, i) => (Array.isArray(block)
        ? (
          <ul key={i} className="popup__text popup__list">
            {block.map((item, j) => <li key={j}><LegendItem text={item} /></li>)}
          </ul>
        )
        : <p key={i} className="popup__text">{block}</p>))}
    </div>
  );
}

/** Interrupteur marche/arrêt (son, accords incomplets). */
function Switch({ checked, onChange, labelledBy }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      className={`switch${checked ? " switch--on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className="switch__thumb" />
    </button>
  );
}

/**
 * Choix entre 2 ou 3 positions : un rail en pilule, des options de même largeur,
 * et une pilule (le choix) qui glisse sous l'option choisie.
 * options : [{ value, content, label?, lang? }] ; label sert d'aria-label et de
 * title quand content n'est pas du texte (icône, symbole, drapeau).
 * columns : options par ligne (toutes sur une ligne par défaut) ; sur plusieurs
 * lignes, la pilule se déplace aussi d'une ligne à l'autre.
 * Sans option choisie (value absente des options), la pilule s'efface sur place,
 * et repart de là quand une option est choisie.
 */
function PillSwitch({
  options, value, onChange, labelledBy, label, variant = "text", className = "", columns = options.length,
}) {
  const index = options.findIndex((opt) => opt.value === value);
  // Dernière position choisie, gardée pendant qu'il n'y a pas de choix
  const [shownIndex, setShownIndex] = useState(Math.max(0, index));
  if (index >= 0 && index !== shownIndex) setShownIndex(index);
  const empty = index < 0;
  return (
    <div
      className={`pill-switch pill-switch--${variant}${empty ? " pill-switch--empty" : ""}${className ? ` ${className}` : ""}`}
      style={{
        "--pill-cols": columns,
        "--pill-rows": Math.ceil(options.length / columns),
        "--pill-col": shownIndex % columns,
        "--pill-row": Math.floor(shownIndex / columns),
      }}
      role="group"
      aria-labelledby={labelledBy}
      aria-label={label}
    >
      <span className="pill-switch__thumb" aria-hidden="true" />
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          lang={opt.lang}
          className={`pill-switch__option${opt.value === value ? " pill-switch__option--active" : ""}`}
          aria-pressed={opt.value === value}
          aria-label={opt.label}
          title={opt.label}
          onClick={() => onChange(opt.value)}
        >
          {opt.content}
        </button>
      ))}
    </div>
  );
}

const USB_TEXT_KEYS = { denied: "usb.denied", unsupported: "usb.unsupported", prompt: "usb.prompt" };

/** Symbole USB (trident) : rond à la base, flèche au centre, branches rond et carré. */
function UsbIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="12" y1="4.5" x2="12" y2="18.5" />
      <polygon points="12,1.5 9.6,5.3 14.4,5.3" fill="currentColor" />
      <circle cx="12" cy="20.2" r="2" fill="currentColor" />
      <polyline points="12,15.5 6.5,12 6.5,9.2" />
      <circle cx="6.5" cy="7.6" r="1.6" fill="currentColor" />
      <polyline points="12,13 17.5,9.6 17.5,7.4" />
      <rect x="16" y="4.4" width="3" height="3" fill="currentColor" />
    </svg>
  );
}

// Main de l'écran d'attente, vue de la place du pianiste (poignet en bas, doigts vers
// les touches noires) : main droite, pouce sur Do, majeur sur Mi, auriculaire sur Sol.
// Chaque doigt est dessiné dans son propre repère : base en (0, 0), doigt vers le haut.
const IDLE_KEY_WIDTH = 16;
const IDLE_WHITE_KEYS = [0, 1, 2, 3, 4, 5, 6];
const IDLE_BLACK_KEYS = [0, 1, 3, 4, 5];
const IDLE_LIT_KEYS = [["c", 0], ["e", 2], ["g", 4]];
const IDLE_FINGERS = [
  { press: "c", x: 21.2, y: 120, angle: -18, length: 38.9, base: 12, tip: 11, thumb: true }, // pouce (Do)
  { press: null, x: 37, y: 96, angle: -12.7, length: 41, base: 13, tip: 10.5 }, // index (Ré)
  { press: "e", x: 49, y: 93, angle: -7, length: 41.3, base: 13.5, tip: 11 }, // majeur (Mi)
  { press: null, x: 61, y: 94, angle: -1.5, length: 39, base: 12.5, tip: 10 }, // annulaire (Fa)
  { press: "g", x: 72, y: 98, angle: 6.5, length: 35, base: 11, tip: 9 }, // auriculaire (Sol)
];
// Paume. À gauche, le creux en U entre le pouce et l’index : la paume descend le long
// de l’index, s’arrondit (arc), puis remonte en suivant le bord intérieur du pouce et
// passe sous le pouce jusqu’au poignet.
const IDLE_PALM =
  "M30 98 C30 92 37 90 44 89 L67 89 C75 89 80 94 79 102 L77 118 C76 124 74 130 74 142 " +
  "L26 142 L16 104 L20 104 L23.2 107.5 A3.4 3.4 0 0 0 30 107.5 Z";

/** Contour d'un doigt : bout arrondi, base prolongée sous la paume. */
function idleFingerPath({ length, base, tip, thumb }) {
  const r = tip / 2;
  const under = thumb ? 24 : 8; // le pouce file jusqu’au poignet
  return `M${-base / 2} ${under} L${-base / 2} 0 L${-r} ${r - length} ` +
    `A${r} ${r} 0 0 1 ${r} ${r - length} L${base / 2} 0 L${base / 2} ${under} Z`;
}

const idleFingerClass = (f) => (f.press ? `idle-icon__finger idle-press--${f.press}` : "idle-icon__finger");

/** Silhouette de la main ; dessinée deux fois (contour épais, puis remplissage) pour n'en garder que le bord extérieur. */
function IdleHandShape({ className }) {
  return (
    <g className={className}>
      {IDLE_FINGERS.map((f, i) => (
        <g key={i} transform={`translate(${f.x} ${f.y}) rotate(${f.angle})`}>
          <path className={idleFingerClass(f)} d={idleFingerPath(f)} />
        </g>
      ))}
      <path d={IDLE_PALM} />
    </g>
  );
}

/**
 * Écran d'attente : une main qui joue Do-Mi-Sol (plaqué puis arpégé) sur un petit
 * clavier. SVG animé en CSS (variable --press par doigt, partagée par le doigt et sa touche).
 */
function IdleHandIcon() {
  return (
    <svg className="idle-icon" viewBox="0 0 120 134" aria-hidden="true">
      {IDLE_WHITE_KEYS.map((i) => (
        <rect key={i} className="idle-icon__white" x={4.5 + i * IDLE_KEY_WIDTH} y="6" width="15" height="84" rx="2" />
      ))}
      {IDLE_LIT_KEYS.map(([press, i]) => (
        <rect key={press} className={`idle-icon__lit idle-press--${press}`} x={4.5 + i * IDLE_KEY_WIDTH} y="6" width="15" height="84" rx="2" />
      ))}
      {IDLE_BLACK_KEYS.map((i) => (
        <rect key={i} className="idle-icon__black" x={15 + i * IDLE_KEY_WIDTH} y="6.5" width="10" height="41.5" rx="1.5" />
      ))}
      {/* Rebord du fond du clavier : relie toutes les touches (sinon Do–Mi et Fa–Si semblent deux blocs) */}
      <rect className="idle-icon__rail" x="3.5" y="4.5" width="113" height="2.5" rx="1" />
      <IdleHandShape className="idle-icon__outline" />
      <IdleHandShape className="idle-icon__skin" />
      {IDLE_FINGERS.map((f, i) => {
        const r = f.tip / 2;
        return (
          <g key={i} transform={`translate(${f.x} ${f.y}) rotate(${f.angle})`}>
            <g className={idleFingerClass(f)}>
              <rect className="idle-icon__nail" x={-r * 0.62} y={1.2 - f.length} width={r * 1.24} height={r * 1.5} rx={r * 0.55} />
              {!f.thumb && <path className="idle-icon__crease" d={`M${-r * 0.55} ${-f.length * 0.55} q${r * 0.55} 1.2 ${r * 1.1} 0`} />}
            </g>
          </g>
        );
      })}
    </svg>
  );
}

/** Petit clavier dessiné (une octave), pour le bouton « Piano virtuel ». */
/** Gomme : bouton « Effacer » (touches de l'écran et historique). */
function ClearIcon() {
  return (
    <svg className="virtual-kb__clear-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m7 21-4.3-4.3a1 1 0 0 1 0-1.4l10-10a1 1 0 0 1 1.4 0l5.6 5.6a1 1 0 0 1 0 1.4L11 21z" />
      <path d="M22 21H7" />
      <path d="m5 11 9 9" />
    </svg>
  );
}

function MiniKeysIcon({ className }) {
  const whites = 7;
  const w = 20;
  // Touches noires après Do, Ré, Fa, Sol, La
  const blacks = [0, 1, 3, 4, 5];
  // Accord de Do allumé (Do, Mi, Sol), comme sur le logo
  const lit = new Set([0, 2, 4]);
  // Touches blanches de y = −3 à 61,5 : leur contour (thème clair) est coupé en haut,
  // comme sur un vrai clavier, mais reste entier en bas, à plus d'un pixel du bord du dessin
  return (
    <svg className={className} viewBox={`0 0 ${whites * w} 64`} preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: whites }, (_, i) => (
        <rect key={i} className={`mini-keys__white${lit.has(i) ? " mini-keys__white--lit" : ""}`} x={i * w + 0.75} y="-3" width={w - 1.5} height="64.5" rx="2.5" />
      ))}
      {blacks.map((i) => (
        <rect key={`b${i}`} className="mini-keys__black" x={(i + 1) * w - 6.5} y="0" width="13" height="38" rx="2" />
      ))}
    </svg>
  );
}

/**
 * Rond « Écran » de l'accueil : un petit clavier dans le
 * rond, qui fait monter le clavier à l'écran.
 */
function ScreenRoundButton({ onClick }) {
  const { t } = useI18n();
  return (
    <button type="button" className="usb-btn screen-btn" onClick={onClick} aria-label={t("fallback.keyboard")}>
      <span className="screen-btn__icon"><MiniKeysIcon className="screen-btn__keys" /></span>
      <span className="usb-btn__label">{t("welcome.screen")}</span>
    </button>
  );
}

/** Micro (capsule sur pied). */
function MicIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="2.5" width="6" height="11.5" rx="3" fill="currentColor" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
      <line x1="12" y1="17.5" x2="12" y2="21.5" />
      <line x1="8.5" y1="21.5" x2="15.5" y2="21.5" />
    </svg>
  );
}

/**
 * Rond « Micro » de l'écran d'accueil (« BÊTA » dessous). Il démarre l'écoute avec le
 * moteur par défaut (la demande d'autorisation du navigateur arrive sur ce geste) ; un ⓘ
 * explique les limites du mode. Indisponible : grisé, un toucher explique pourquoi
 * (`onExplain`).
 */
function MicButton({ mic, state, onStart, onUsePiano, onExplain, noticeId }) {
  const { t } = useI18n();
  const label = t("mic.title");
  const starting = mic.micStatus === "starting";
  // Déjà à l'écoute (retour à l'accueil) : rond allumé, qui ramène à l'écran Piano
  const listening = mic.micStatus === "listening";
  const onClick = state.unavailable ? () => onExplain(state.unavailable, state.retry)
    : listening ? onUsePiano : onStart;
  return (
    <div className="bt-connect-btn-wrap" style={{ viewTransitionName: "vt-src-mic" }}>
      <button
        type="button"
        className={`usb-btn mic-btn${starting ? " mic-btn--starting" : ""}${listening ? " usb-btn--ready" : ""}${state.unavailable ? " round--unavailable" : ""}`}
        onClick={onClick}
        disabled={starting}
        aria-label={starting ? undefined
          : `${label} : ${state.sub ? t(state.sub) : t(listening ? "connect.resume" : "mic.aria")}`}
        aria-disabled={state.unavailable ? true : undefined}
        aria-controls={state.unavailable ? noticeId : undefined}
      >
        <MicIcon className="usb-btn__icon" />
        <span className="usb-btn__label">
          {starting ? t("mic.starting") : label}
          {!starting && (state.sub ? <RoundSub state>{t(state.sub)}</RoundSub> : <RoundSub>{t("mic.beta.sub")}</RoundSub>)}
        </span>
      </button>
      <span className="bt-connect-hint">
        <PopupInfoButton title={t("mic.beta")}>{t("mic.beta.help")}</PopupInfoButton>
      </span>
    </div>
  );
}

/**
 * Vumètre du micro, mis à jour hors de React (20 fois par seconde), suivi (avec
 * npm run dev seulement) de la durée de la dernière analyse, pour comparer les moteurs.
 */
function MicLevel({ subscribe }) {
  const { t } = useI18n();
  const barRef = useRef(null);
  const timeRef = useRef(null);
  useEffect(() => subscribe((db, ms) => {
    // −70 dB (silence d'une pièce) à −10 dB (piano fort tout près)
    const level = Number.isFinite(db) ? Math.min(1, Math.max(0, (db + 70) / 60)) : 0;
    barRef.current?.style.setProperty("--mic-level", level.toFixed(3));
    if (timeRef.current) timeRef.current.textContent = ms == null ? "" : `${Math.round(ms)} ms`;
  }), [subscribe]);
  return (
    <>
      <span className="mic-level" role="img" aria-label={t("mic.level")}>
        <span className="mic-level__bar" ref={barRef} />
      </span>
      {DEV_TOOLS && <span className="mic-time" ref={timeRef} title={t("mic.computeTime")} />}
    </>
  );
}

/**
 * Bouton USB : ouvre ou ferme l'explication du branchement par câble. Le câble est
 * détecté tout seul par Web MIDI une fois l'accès accordé ; tant qu'il n'est pas demandé,
 * l'explication propose « Autoriser le câble USB », qui ouvre la demande du navigateur.
 */
function UsbButton({ midi, open, onToggle, detailsId, onUsePiano }) {
  const { t } = useI18n();
  // Navigateur sans Web MIDI (iPhone, Firefox…) ou accès refusé : grisé, l'explication
  // dit pourquoi
  const state = usbState(midi);
  // Câble déjà détecté (au lancement) : rond allumé (son nom est déjà dans la ligne
  // d'état), qui mène à l'écran Piano
  if (midi.status === "connected") {
    return (
      <button type="button" className="usb-btn usb-btn--ready" onClick={onUsePiano}
        style={{ viewTransitionName: "vt-src-usb" }}
        aria-label={`${t("usb.title")} : ${midi.devices.join(", ")}`}>
        <UsbIcon className="usb-btn__icon" />
        <span className="usb-btn__label">{t("usb.label")}<RoundSub /></span>
      </button>
    );
  }
  return (
    <button
      type="button"
      className={`usb-btn${open ? " usb-btn--open" : ""}${state.unavailable ? " round--unavailable" : ""}`}
      style={{ viewTransitionName: "vt-src-usb" }}
      aria-expanded={open}
      aria-controls={detailsId}
      aria-disabled={state.unavailable ? true : undefined}
      aria-label={state.sub ? `${t("usb.title")} : ${t(state.sub)}` : t("usb.title")}
      onClick={onToggle}
    >
      <UsbIcon className="usb-btn__icon" />
      <span className="usb-btn__label">
        {t("usb.label")}
        {state.sub ? <RoundSub state>{t(state.sub)}</RoundSub> : <RoundSub />}
      </span>
    </button>
  );
}

/**
 * Explication du câble USB (accueil et ligne d'état) : selon l'accès Web MIDI, avec
 * « Autoriser le câble USB » tant qu'il n'est pas demandé ; piano branché : son nom,
 * et comment l'arrêter (débrancher le câble, l'appli ne peut pas le déconnecter).
 */
function UsbPopup({ id, midi }) {
  const { t } = useI18n();
  const warn = midi.status === "denied" || midi.status === "unsupported";
  if (midi.status === "connected") {
    return (
      <Popup id={id} title={t("usb.title")}>
        <p className="popup__text popup__text--strong">{midi.devices.join(", ")}</p>
        <p className="popup__text">{t("usb.unplug")}</p>
      </Popup>
    );
  }
  return (
    <Popup id={id} tone={warn ? "warn" : undefined} title={t("usb.title")}>
      <p className="popup__text">{t(USB_TEXT_KEYS[midi.status] ?? "usb.hint")}</p>
      {midi.status === "prompt" && (
        <button className="usb-allow" onClick={midi.requestAccess}>{t("usb.allow")}</button>
      )}
    </Popup>
  );
}

// Nom de l'appli, en anglais dans toutes les langues (c'est un nom propre)
const APP_NAME = "Piano Chord Finder";
// Police du titre (--font-display), attendue avant l'apparition de l'accueil
const APP_TITLE_FONT = "Oswald";

// Tracés de public/logo.svg (sans son fond carré),
// pour que le titre de l'accueil montre exactement le logo de l'appli.
const LOGO_KEY = (x) => `M${x} 246h55.2v134q0 10 -10 10h-35.2q-10 0 -10 -10z`;
const LOGO_BLACK_KEY = (x) => `M${x} 246h33v82q0 6 -6 6h-21q-6 0 -6 -6z`;
const LOGO_WHITE_X = [108, 167.2, 226.4, 285.6, 344.8];
const LOGO_LIT_X = [108, 226.4, 344.8]; // Do, Mi, Sol
const LOGO_BLACK_X = [148.7, 207.9, 326.3];
// Animation du logo, en secondes. Do, Mi et Sol s'allument à LOGO_KEY_STEP d'écart ;
// au même instant un trait part de la touche, et tous les traits vont à la même
// vitesse. Chaque trait part de sous le haut de sa touche (y = 252, la touche, dessinée
// par-dessus, en cache le début), pour qu'aucun jour ne reste entre le trait et la touche.
// Le trait du Do (monte de 70, puis 120 vers la droite) et celui du Mi (monte de 70)
// s'arrêtent au croisement au-dessus du Mi (256, 182) ; celui du Sol (70 vers le haut,
// 120 vers la gauche) y continue et monte de 40 jusqu'au point, qui apparaît à son
// arrivée. La vitesse est choisie pour que le Do et le Mi arrivent ensemble au
// croisement : 190 / v = LOGO_KEY_STEP + 70 / v, d'où v = 120 / LOGO_KEY_STEP
// (≈ 706 unités par seconde). Ils y arrivent à 1,58 pas, avant que le Sol ne s'allume
// (2 pas) ; le Sol arrive au point à 3,92 pas, soit environ 0,67 s de la première
// touche au point.
// Le Do s'allume dès que les touches blanches sont apparues (fondu de 0,2 s) : le
// clavier éteint ne reste qu'un instant à l'écran.
const LOGO_LIT_AT = 0.25;
const LOGO_KEY_STEP = 0.17;
const LOGO_SPEED = 120 / LOGO_KEY_STEP;
const logoLitAt = (k) => LOGO_LIT_AT + k * LOGO_KEY_STEP;
// La barre du logo (M136 252V182H376V252M256 252V142) en trois traits, un par touche
const LOGO_LINES = [
  { d: "M136 252V182H256", length: 190, at: logoLitAt(0) },
  { d: "M256 252V182", length: 70, at: logoLitAt(1) },
  { d: "M376 252V182H256V142", length: 230, at: logoLitAt(2) },
].map((line) => ({ ...line, duration: line.length / LOGO_SPEED }));
const LOGO_DOT_AT = LOGO_LINES[2].at + LOGO_LINES[2].duration;

/**
 * Titre de l'accueil : le logo et le nom de l'appli. Le logo reprend le dessin de
 * public/logo.svg, dans la couleur d'accent choisie. À l'ouverture, les cinq touches
 * sont blanches, puis Do, Mi et Sol s'enfoncent et s'allument l'un après l'autre comme
 * un arpège, un trait partant de chacun (voir LOGO_LINES), le dernier montant au point.
 */
function AppTitle() {
  return (
    <h1 className="app-title" aria-label={APP_NAME}>
      <svg className="app-title__logo" viewBox="96 82 316 320" aria-hidden="true">
        <defs>
          <linearGradient id="app-title-lit" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="app-title__lit-top" />
            <stop offset="1" className="app-title__lit-bottom" />
          </linearGradient>
          {/* La barre en morceaux droits : un trait sans hauteur ou sans largeur n'a pas de
              boîte pour un dégradé relatif, d'où ce dégradé sur la hauteur de toute la barre */}
          <linearGradient id="app-title-bar" gradientUnits="userSpaceOnUse" x1="0" y1="137" x2="0" y2="246">
            <stop offset="0" className="app-title__lit-top" />
            <stop offset="1" className="app-title__lit-bottom" />
          </linearGradient>
        </defs>
        <g className="app-title__board">
          {LOGO_WHITE_X.filter((x) => !LOGO_LIT_X.includes(x)).map((x) => (
            <path key={x} className="app-title__white" d={LOGO_KEY(x)} />
          ))}
        </g>
        {/* Les traits et le point, sous les touches : chaque trait part de sous la sienne */}
        <g className="app-title__glow">
          {LOGO_LINES.map(({ d, at, duration }) => (
            <path key={d} className="app-title__bar" pathLength="1" d={d}
              style={{ "--at": at, "--duration": duration }} />
          ))}
          <circle className="app-title__dot" cx="256" cy="120" r="26" style={{ "--at": LOGO_DOT_AT }} />
        </g>
        {/* Do, Mi, Sol : une touche blanche qui s'enfonce et s'allume */}
        {LOGO_LIT_X.map((x, k) => (
          <g key={x} className="app-title__press" style={{ "--at": logoLitAt(k) }}>
            <path className="app-title__white" d={LOGO_KEY(x)} />
            <path className="app-title__key" d={LOGO_KEY(x)} />
          </g>
        ))}
        <g className="app-title__board">
          {LOGO_BLACK_X.map((x) => <path key={x} className="app-title__black" d={LOGO_BLACK_KEY(x)} />)}
        </g>
      </svg>
      {/* Le nom en trois mots, chacun avec son style, et qui apparaît avec sa touche :
          Piano avec le Do, Chord (couleur des touches du logo) avec le Mi, Finder avec le Sol */}
      <span className="app-title__name" aria-hidden="true">
        <span className="app-title__piano" style={{ "--at": logoLitAt(0) }}>Piano</span>
        <span className="app-title__line">
          <span className="app-title__chord" style={{ "--at": logoLitAt(1) }}>Chord</span>
          <span className="app-title__finder" style={{ "--at": logoLitAt(2) }}>Finder</span>
        </span>
      </span>
    </h1>
  );
}

// Fin de l'écran de démarrage : le logo a fini de s'animer
// (point apparu, LOGO_DOT_AT, puis son rebond de 0,4 s)
const SPLASH_END_MS = Math.round((LOGO_DOT_AT + 0.4) * 1000);

let viewTransitionCount = 0;

/**
 * Rayon du rond « Écran », point de départ (ou d'arrivée) de son contour quand il
 * devient le cadre du clavier (keyframes vt-morph-radius). Posé en variable CSS sur
 * <html>, dont héritent les pseudo-éléments de la transition. Rien si le rond n'est
 * pas affiché.
 */
function measureScreenRound(root) {
  const width = document.querySelector(".screen-btn")?.getBoundingClientRect().width;
  if (width) root.style.setProperty("--vt-round-r", `${width / 2}px`);
}

/**
 * Applique `update` (des changements d'état React) dans une transition de vue du
 * navigateur : les éléments qui portent le même view-transition-name avant et après
 * (les ronds des sources, le clavier, le titre) glissent d'une place à l'autre au lieu
 * de sauter. Sans l'API, ou avec « animations réduites », le changement est immédiat.
 * `kind` est posé sur <html data-vt> le temps de la transition, pour les règles CSS
 * propres à ces transitions (le rond « Écran » qui devient le cadre du clavier).
 */
function withViewTransition(update, kind) {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || reduce) {
    update();
    return;
  }
  const root = document.documentElement;
  const id = ++viewTransitionCount;
  if (kind) root.dataset.vt = kind;
  else delete root.dataset.vt;
  // Le rond « Écran » est mesuré avant (il part) ou après (il revient) le changement
  measureScreenRound(root);
  const transition = document.startViewTransition(() => {
    flushSync(update);
    measureScreenRound(root);
  });
  transition.finished.finally(() => {
    if (id === viewTransitionCount) delete root.dataset.vt;
  });
}

/**
 * Apparition de l'accueil, une seule fois par lancement : `intro` tant qu'elle se joue
 * (classes CSS des délais), `waiting` tant que la police du titre n'est pas là (tout
 * reste à sa première image), `splash` tant que le titre est seul au centre (écran de
 * démarrage, puis il glisse en haut pour laisser la place aux ronds). `skip` montre
 * tout de suite l'écran entier.
 */
function useWelcomeIntro() {
  const [intro, setIntro] = useState(true);
  const [splash, setSplash] = useState(true);
  // L'apparition attend la police du titre (Oswald, chargée de Google Fonts) : sans
  // elle, le titre change de largeur en cours de route et le logo saute de place.
  // Au plus 1,5 s, pour ne pas laisser l'écran vide hors ligne ou sur un réseau lent.
  const [fontsReady, setFontsReady] = useState(() => document.fonts?.status === "loaded");
  useEffect(() => {
    if (fontsReady) return undefined;
    let done = false;
    const ready = () => { if (!done) { done = true; setFontsReady(true); } };
    const timer = setTimeout(ready, 1500);
    (document.fonts?.load(`400 1rem ${APP_TITLE_FONT}`) ?? Promise.resolve()).then(ready, ready);
    return () => { done = true; clearTimeout(timer); };
  }, [fontsReady]);

  // Fin de l'écran de démarrage : le titre glisse en haut, à sa place
  useEffect(() => {
    if (!splash || !fontsReady) return undefined;
    const timer = setTimeout(() => withViewTransition(() => setSplash(false)), SPLASH_END_MS);
    return () => clearTimeout(timer);
  }, [splash, fontsReady]);

  const skip = useCallback(() => {
    setIntro(false);
    setSplash(false);
  }, []);
  return { intro, waiting: intro && !fontsReady, splash: intro && splash, skip };
}

/**
 * Accueil de l'onglet « Notes → Accord » : pas un écran à part, mais l'écran Piano
 * avant le choix d'une source. Le logo et le nom de l'appli, puis « Choisissez votre
 * piano » et quatre ronds (Bluetooth, USB, Micro, Écran). Quand une source est
 * choisie, les ronds se rangent dans la ligne d'état (même view-transition-name que les
 * petits ronds), le titre s'efface et le clavier monte.
 * Chaque rond porte un seul mot, remplacé par l'état pendant une action (recherche,
 * démarrage) ; un appareil connu ajoute son nom dessous. Les explications (ⓘ, USB)
 * s'ouvrent dans une zone fixe en haut de l'accueil, par-dessus, sans rien décaler.
 */
function Welcome({ btProps, midi, mic, onStartMic, onUseKeyboard, intro }) {
  const { t } = useI18n();
  const { popup, slotRef } = usePopupZone();
  const usbId = useId();
  const usbOpen = popup.openId === usbId;

  // Écran de démarrage : le titre au milieu de la hauteur totale de l'appli (onglets
  // compris), pas seulement de la place de l'accueil. Décalé par translate, que la
  // transition de fin d'écran de démarrage fait glisser jusqu'à sa place. Mesuré de
  // nouveau quand la police du titre arrive et quand la fenêtre change de taille.
  const rootRef = useRef(null);
  const { splash, waiting } = intro;
  useLayoutEffect(() => {
    const root = rootRef.current;
    const title = root?.querySelector(".app-title");
    if (!title) return undefined;
    title.style.translate = "";
    if (!splash) return undefined;
    const place = () => {
      title.style.translate = "";
      const app = root.closest(".app")?.getBoundingClientRect();
      const box = title.getBoundingClientRect();
      if (!app) return;
      const shift = app.top + app.height / 2 - (box.top + box.height / 2);
      title.style.translate = `0 ${Math.round(shift)}px`;
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [splash, waiting]);

  // Problèmes des sources : dans la petite ligne de leur rond, et dans une fenêtre
  // (au toucher d'un rond indisponible, ou d'elle-même pour un échec qui vient d'arriver)
  const notice = useSourceNotice(popup, {
    btStatus: btProps.btStatus, btError: btProps.btError, mic,
    onRetryBt: btProps.onConnect, onRetryMic: onStartMic,
  });

  return (
    <PopupContext.Provider value={popup}>
      <div
        ref={rootRef}
        className={`welcome${intro.intro ? " welcome--intro" : ""}${intro.waiting ? " welcome--waiting" : ""}${intro.splash ? " welcome--splash" : ""}`}
      >
        <div className="popup-zone" ref={slotRef} />

        <AppTitle />
        {/* Autant de place au-dessus du titre qu'entre lui et les choix (::before) */}
        <div className="welcome__spacer" aria-hidden="true" />

        <section className="welcome__choices" style={{ "--block": 0 }}>
          <h2 className="welcome__prompt">{t("welcome.choose")}</h2>
          <BluetoothMIDIButton
            {...btProps}
            onUsePiano={onUseKeyboard}
            onExplain={notice.explain}
            noticeId={notice.noticeId}
            aside={
              <>
                <UsbButton
                  midi={midi}
                  open={usbOpen}
                  onToggle={() => popup.toggle(usbId)}
                  detailsId={usbId}
                  onUsePiano={onUseKeyboard}
                />
                <MicButton
                  mic={mic}
                  state={microphoneState(mic, midi.status === "connected")}
                  onStart={onStartMic}
                  onUsePiano={onUseKeyboard}
                  onExplain={notice.explain}
                  noticeId={notice.noticeId}
                />
                <ScreenRoundButton onClick={onUseKeyboard} />
              </>
            }
          />
          {usbOpen && popup.render(<UsbPopup id={usbId} midi={midi} />)}
          {notice.node}
        </section>
      </div>
    </PopupContext.Provider>
  );
}

/** Onglet « Notes → Accord » : trois notes empilées (un accord sur une portée). */
function ChordTabIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M2 6h20M2 10h20M2 14h20M2 18h20" opacity="0.35" />
      <ellipse cx="10" cy="18" rx="3" ry="2" fill="currentColor" stroke="none" />
      <ellipse cx="10" cy="14" rx="3" ry="2" fill="currentColor" stroke="none" />
      <ellipse cx="10" cy="10" rx="3" ry="2" fill="currentColor" stroke="none" />
      <path d="M13 10V2.5" />
    </svg>
  );
}

/** Onglet « Accord → Notes » : trois touches de piano allumées. */
function KeysTabIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="M7 4v16M12 4v16M17 4v16" />
      <rect x="2.8" y="12.5" width="3.4" height="6.7" fill="currentColor" stroke="none" />
      <rect x="12.8" y="12.5" width="3.4" height="6.7" fill="currentColor" stroke="none" />
      <rect x="17.8" y="12.5" width="3.4" height="6.7" fill="currentColor" stroke="none" opacity="0.4" />
    </svg>
  );
}

/** Rond d'une source dans la ligne d'état : allumé quand elle est active. */
function SourceButton({ icon, label, active, pending, warn, unavailable, onClick, popupId, vtName }) {
  return (
    <button
      type="button"
      // Même nom de transition que le gros rond de l'accueil : il s'y range en rapetissant
      style={{ viewTransitionName: vtName }}
      className={`source-btn${active ? " source-btn--active" : ""}${pending ? " source-btn--pending" : ""}${warn ? " source-btn--warn" : ""}${unavailable ? " source-btn--unavailable" : ""}`}
      aria-pressed={active}
      aria-disabled={unavailable || undefined}
      aria-label={label}
      aria-controls={popupId}
      title={label}
      onClick={onClick}
    >
      {icon}
    </button>
  );
}

/** Quatre petits ronds en carré : les ronds de l'accueil, en grand. */
function WelcomeRoundsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="7" cy="7" r="4" />
      <circle cx="17" cy="7" r="4" />
      <circle cx="7" cy="17" r="4" />
      <circle cx="17" cy="17" r="4" />
    </svg>
  );
}

const BT_BUSY = ["connected", "reconnecting", "connecting", "scanning"];

// Micro et piano MIDI s'excluent (le micro entendrait le piano et fausserait l'accord) :
// allumer le micro coupe le Bluetooth, un piano connecté coupe le micro, et un câble USB
// branché bloque le micro. Sauf avec npm run debug, où la simulation a besoin des deux.
const MIC_EXCLUSIVE = !DEV_TOOLS;

/**
 * Trois ronds Bluetooth, USB et Micro, à droite de la ligne d'état : chacun allume ou
 * éteint sa source, sans repasser par l'accueil (les sources sont indépendantes).
 * USB n'a rien à lancer (le câble est détecté tout seul, et on ne peut pas le
 * déconnecter) : son rond ouvre l'explication. Une erreur Bluetooth ou micro s'ouvre
 * d'elle-même en fenêtre, sous la ligne.
 */
function SourceButtons({
  btStatus, btError, btKnownDevice, midi, mic, onConnect, onReconnect, onDisconnect, onShowWelcome,
}) {
  const { t } = useI18n();
  const { popup, slotRef } = usePopupZone();
  const usbId = useId();

  const startMic = () => {
    if (MIC_EXCLUSIVE && BT_BUSY.includes(btStatus)) onDisconnect();
    mic.startMic(MIC_DEFAULT_ENGINE);
  };
  // Problème d'une source : rond grisé (indisponible) ou orange (échec, liaison perdue),
  // et sa fenêtre, ouverte au toucher ou d'elle-même à l'apparition d'un échec
  const notice = useSourceNotice(popup, { btStatus, btError, mic, onRetryBt: onConnect, onRetryMic: startMic });

  const bt = bluetoothState(btStatus, btError);
  const usb = usbState(midi);
  const micState = microphoneState(mic, midi.status === "connected");
  const withSub = (label, state) => (state.sub ? `${label} : ${t(state.sub)}` : label);

  const btActive = btStatus === "connected";
  const onBluetooth = () => {
    if (bt.unavailable) notice.explain(bt.unavailable, bt.retry);
    else if (BT_BUSY.includes(btStatus)) onDisconnect();
    // Liaison perdue : on retente le même piano, sans sélecteur
    else if (btStatus === "lost" && btKnownDevice) onReconnect();
    else onConnect();
  };

  const micOn = mic.micStatus === "listening" || mic.micStatus === "starting";
  const onMic = () => {
    if (micState.unavailable) notice.explain(micState.unavailable, micState.retry);
    else if (micOn) mic.stopMic();
    else startMic();
  };

  return (
    <PopupContext.Provider value={popup}>
      <span className="source-btns">
        <SourceButton
          icon={<BluetoothIcon />}
          label={withSub(t("bt.connect"), bt)}
          active={btActive}
          pending={BT_BUSY.includes(btStatus) && !btActive}
          warn={Boolean(bt.sub) && !bt.unavailable}
          unavailable={Boolean(bt.unavailable)}
          onClick={onBluetooth}
          popupId={notice.noticeId}
          vtName="vt-src-bt"
        />
        <SourceButton
          icon={<UsbIcon />}
          label={withSub(t("usb.title"), usb)}
          active={midi.status === "connected"}
          unavailable={Boolean(usb.unavailable)}
          onClick={() => popup.toggle(usbId)}
          popupId={usbId}
          vtName="vt-src-usb"
        />
        <SourceButton
          icon={<MicIcon />}
          label={withSub(t("mic.title"), micState)}
          active={mic.micStatus === "listening"}
          pending={mic.micStatus === "starting"}
          warn={Boolean(micState.sub) && !micState.unavailable}
          unavailable={Boolean(micState.unavailable)}
          onClick={onMic}
          popupId={notice.noticeId}
          vtName="vt-src-mic"
        />
        {/* Revenir aux grands ronds de l'accueil (comme le bouton retour) ; les sources
            restent connectées */}
        <button
          type="button"
          className="source-btn source-btn--welcome"
          onClick={onShowWelcome}
          aria-label={t("sources.showWelcome")}
          title={t("sources.showWelcome")}
        >
          <WelcomeRoundsIcon />
        </button>
      </span>
      <div className="popup-zone popup-zone--status" ref={slotRef} />
      {popup.openId === usbId && popup.render(<UsbPopup id={usbId} midi={midi} />)}
      {notice.node}
    </PopupContext.Provider>
  );
}

/**
 * Ligne d'état sous les onglets (écran Piano) : la source active (piano Bluetooth ou
 * USB, micro, piano virtuel), puis, dès que le clavier est affiché (sources), les ronds
 * qui allument ou éteignent chaque source.
 */
function ConnectionStatus({ btStatus, btKnownDevice, midi, mic, sources, sim }) {
  const { t } = useI18n();
  let status;
  let label;
  let icon = null;

  if (mic.micStatus === "listening") {
    // Micro à l'écoute : choisi exprès, il passe en premier, avec son vumètre
    status = "connected";
    icon = <MicIcon className="midi-status__icon" />;
    label = t("mic.title");
  } else if (btStatus === "connected") {
    status = "connected";
    icon = <BluetoothIcon className="midi-status__icon" />;
    label = btKnownDevice?.name || t("bt.piano");
  } else if (btStatus === "reconnecting") {
    status = "pending";
    icon = <BluetoothIcon className="midi-status__icon" />;
    label = t("bt.statusReconnecting");
  } else if (btStatus === "scanning" || btStatus === "connecting") {
    status = "pending";
    label = t("midi.pending");
  } else if (midi.status === "connected") {
    // Web MIDI ne dit pas si l'instrument est en USB ou jumelé en Bluetooth : icône neutre
    status = "connected";
    label = `🎹 ${midi.devices.join(", ")}`;
  } else if (sources) {
    // Clavier virtuel sans piano : état neutre (l'absence de MIDI n'est pas une erreur ici)
    status = "virtual";
    label = t("status.virtual");
  } else if (midi.status === "prompt") {
    status = "disconnected";
    label = t("midi.disconnected");
  } else {
    status = midi.status === "unsupported" ? "denied" : midi.status;
    label = t(`midi.${midi.status}`);
  }

  return (
    <div className={`midi-status midi-status--${status}`}>
      <span className="midi-dot" />
      {icon}
      <span className="midi-label">{label}</span>
      {mic.micStatus === "listening" && <MicLevel subscribe={mic.subscribeLevel} />}
      {/* Essais : simulation (micro + piano MIDI), enregistrement dans logs/ */}
      {sim && (
        <span className="sim-controls">
          {sim.active && <span className="sim-badge">SIM</span>}
          {sim.active && !sim.recording && (
            <button type="button" className="midi-status__action sim-rec" onClick={sim.onStart}>● Enregistrer</button>
          )}
          {sim.recording && (
            <button type="button" className="midi-status__action sim-stop" onClick={sim.onStop}>■ Stop</button>
          )}
          {sim.message && <span className="sim-message" title={sim.message}>{sim.message}</span>}
        </span>
      )}
      {sources && (
        <SourceButtons btStatus={btStatus} btKnownDevice={btKnownDevice} midi={midi} mic={mic} {...sources} />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// VIRTUAL KEYBOARD COMPONENT (écran Piano et explorateur d'accords)
// ─────────────────────────────────────────────

// Clavier de piano complet (88 touches, La0 à Do8 en convention anglaise),
// dont 2 octaves visibles sur écran étroit, le reste par défilement horizontal.
const VIRTUAL_KB_FIRST_NOTE = 21;
const VIRTUAL_KB_KEY_COUNT = 88;
// Touche placée à gauche à l'ouverture : Do2 en convention française (C3 en anglais)
const VIRTUAL_KB_START_NOTE = 48;

// Disposition statique du clavier, calculée une seule fois
const VK_NOTES = Array.from(
  { length: VIRTUAL_KB_KEY_COUNT },
  (_, i) => VIRTUAL_KB_FIRST_NOTE + i
);
const VK_WHITE_NOTES = VK_NOTES.filter((n) => !BLACK_KEY_PCS.has(n % 12));
const VK_WHITE_WIDTH = 100 / VK_WHITE_NOTES.length;
const VK_BLACK_WIDTH = VK_WHITE_WIDTH * 0.6;

// Position horizontale de chaque touche, en % de la largeur totale du clavier.
// Une touche noire est centrée sur la frontière entre deux touches blanches.
const VK_KEY_SPANS = (() => {
  const spans = new Map();
  let whiteIndex = 0;
  for (const n of VK_NOTES) {
    if (BLACK_KEY_PCS.has(n % 12)) {
      const center = whiteIndex * VK_WHITE_WIDTH;
      spans.set(n, { left: center - VK_BLACK_WIDTH / 2, right: center + VK_BLACK_WIDTH / 2 });
    } else {
      spans.set(n, { left: whiteIndex * VK_WHITE_WIDTH, right: (whiteIndex + 1) * VK_WHITE_WIDTH });
      whiteIndex++;
    }
  }
  return spans;
})();
const VK_BLACK_NOTES = VK_NOTES.filter((n) => BLACK_KEY_PCS.has(n % 12));

/**
 * Fait défiler le clavier pour que [lowNote, highNote] soit visible :
 * si une des deux extrémités est masquée, la note grave est amenée à gauche.
 * Sinon, le clavier ne bouge pas.
 */
function useScrollIntoView(scrollerRef, lowNote, highNote) {
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || lowNote == null || highNote == null) return;

    const total = el.scrollWidth;
    const view = el.clientWidth;
    if (total <= view) return; // tout le clavier est visible

    const left = (VK_KEY_SPANS.get(lowNote).left / 100) * total;
    const right = (VK_KEY_SPANS.get(highNote).right / 100) * total;
    if (left >= el.scrollLeft && right <= el.scrollLeft + view) return;

    const margin = (VK_WHITE_WIDTH / 100) * total * 0.5;
    const target = Math.max(0, Math.min(left - margin, total - view));
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: target, behavior: reduceMotion ? "auto" : "smooth" });
  }, [scrollerRef, lowNote, highNote]);
}

/**
 * Clavier de 88 touches défilant horizontalement.
 * - activeNotes : touches allumées (couleur pleine)
 * - onKeyClick  : absent → clavier en lecture seule
 * - scrollToNotes : notes à garder visibles (défilement automatique ; si l'accord
 *   est trop large, les notes aiguës peuvent rester masquées)
 * - noteLabels : Map classe de hauteur → note orthographiée (noms des touches
 *   enfoncées selon l'accord : Si♯ et non Do dans Mi augmenté)
 */
function VirtualKeyboard({ activeNotes, onKeyClick, scrollToNotes, noteLabels, toolbar, scaleKey, className }) {
  const { keyLabel, noteName, pcName } = useI18n();
  // Touches de la gamme de la tonalité choisie (pc → degré), tonique à part
  const degrees = useMemo(() => (scaleKey ? scaleDegrees(scaleKey) : null), [scaleKey]);
  const scrollerRef = useRef(null);
  const interactive = Boolean(onKeyClick);
  const KeyTag = interactive ? "button" : "div";

  // À l'ouverture, le clavier montre la zone centrale (Do2 à gauche), sans animation.
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollLeft = (VK_KEY_SPANS.get(VIRTUAL_KB_START_NOTE).left / 100) * el.scrollWidth;
  }, []);

  // Bref éclat de la touche quand sa note sonne (synchronisé avec l'arpège).
  useEffect(() => subscribePianoNotes((midi, delay) => {
    const key = scrollerRef.current?.querySelector(`[data-midi="${midi}"]`);
    key?.animate(
      // Couleur de l'éclat : dérivée de la couleur d'accent (variable CSS --vk-flash)
      [{
        filter: "brightness(1.7)",
        boxShadow: `0 0 22px ${getComputedStyle(document.documentElement).getPropertyValue("--vk-flash").trim()}`,
      }, {}],
      { duration: 450, delay: delay * 1000, easing: "ease-out" }
    );
  }), []);

  // Un clavier MIDI transposé peut envoyer des notes hors des 88 touches : ignorées.
  const scrollNotes = scrollToNotes?.filter((n) => VK_KEY_SPANS.has(n)) ?? [];
  useScrollIntoView(
    scrollerRef,
    scrollNotes.length ? Math.min(...scrollNotes) : null,
    scrollNotes.length ? Math.max(...scrollNotes) : null
  );

  // Touche blanche : les Do portent leur octave (« Do3 »), les touches enfoncées
  // leur nom dans l'accord (un Do enfoncé peut s'appeler Si♯).
  const whiteKeyLabel = (n, isDown) => {
    const spelled = isDown ? noteLabels?.get(n % 12) : undefined;
    if (spelled && (spelled.letter !== 0 || spelled.alter !== 0)) return noteName(spelled);
    return n % 12 === 0 ? keyLabel(n) : pcName(n);
  };

  const keyProps = (n, color) => {
    const isDown = activeNotes.has(n);
    const degree = degrees?.get(n % 12);
    const scaleClass = degree ? ` vk-key--scale${degree === 1 ? " vk-key--tonic" : ""}` : "";
    return {
      isDown,
      props: {
        "data-midi": n,
        ...(degree ? { "data-degree": degree } : {}),
        className: `vk-key vk-key--${color}${isDown ? " vk-key--down" : ""}${interactive ? "" : " vk-key--static"}${scaleClass}`,
        ...(interactive
          ? { onClick: () => onKeyClick(n), "aria-pressed": isDown, "aria-label": keyLabel(n) }
          : {}),
      },
    };
  };

  return (
    <div className={`virtual-kb${className ? ` ${className}` : ""}`}>
      <div className="virtual-kb__toolbar">{toolbar}</div>
      <div className="virtual-kb__keys-zone">
        {/* Cible du rond « Écran » dans les transitions de vue (vide, invisible) */}
        <span className="vk-morph" aria-hidden="true" />
        {/* data-popup-keep : jouer la tonique ne referme pas le choix de la tonalité */}
        <div className="virtual-kb__scroller" ref={scrollerRef} data-popup-keep="">
          <div
            className="virtual-kb__keys"
            aria-hidden={interactive ? undefined : true}
            style={{ "--vk-white-keys": VK_WHITE_NOTES.length }}
          >
            {VK_WHITE_NOTES.map((n) => {
              const { isDown, props } = keyProps(n, "white");
              return (
                <KeyTag key={n} {...props} style={{ width: `${VK_WHITE_WIDTH}%` }}>
                  {(n % 12 === 0 || isDown) && (
                    <span className="vk-key__label">
                      {whiteKeyLabel(n, isDown)}
                    </span>
                  )}
                </KeyTag>
              );
            })}
            {VK_BLACK_NOTES.map((n) => {
              const { props } = keyProps(n, "black");
              return (
                <KeyTag
                  key={n}
                  {...props}
                  style={{ left: `${VK_KEY_SPANS.get(n).left}%`, width: `${VK_BLACK_WIDTH}%` }}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// TONALITÉ : bouton de la barre du clavier (écran Piano), fenêtre de choix,
// historique des degrés et cadences
// ─────────────────────────────────────────────

const ROOT_PCS = Array.from({ length: 12 }, (_, pc) => pc);

const KEY_PICKER_ID = "key-picker";
const KEY_BUTTON_ID = "key-button";
const KEY_CHIP_ID = "key-chip";

/** Armure en clair : « 2♯ », « 3♭ », « 0 ». */
// Sans altération : « 0♯/♭ », un « 0 » seul ne dit pas ce qu'il compte
const signatureText = (s) => (s > 0 ? `${s}♯` : s < 0 ? `${-s}♭` : "0♯/♭");

/** VexFlow, chargé à la première portée affichée (null d'ici là). */
function useVexFlow() {
  const [vexFlow, setVexFlow] = useState(null);
  useEffect(() => {
    let alive = true;
    loadVexFlow().then((module) => alive && setVexFlow(module), () => {});
    return () => { alive = false; };
  }, []);
  return vexFlow;
}

/** Portée en clé de sol avec l'armure seule (fenêtre de choix de la tonalité). */
function KeySignatureStaff({ signature, label }) {
  const ref = useRef(null);
  const theme = useContext(ThemeContext); // couleurs relues à chaque changement de thème
  const vexFlow = useVexFlow();
  useLayoutEffect(() => {
    const element = ref.current;
    if (!vexFlow || !element) return;
    const style = getComputedStyle(element);
    const color = (name) => style.getPropertyValue(name).trim();
    const size = drawKeySignature(vexFlow, element, signature, {
      line: color("--score-line"),
      note: color("--score-note"),
    });
    element.style.setProperty("--score-w", size.width);
    element.style.setProperty("--score-h", size.height);
  }, [vexFlow, signature, theme]);
  return <div className="chord-score key-staff" ref={ref} role="img" aria-label={label} />;
}

/**
 * Fenêtre de choix de la tonalité. Trois façons de choisir, qui aboutissent au
 * même état (tonique, mode, armure) : toucher une tonique, régler l'armure, ou
 * jouer la tonique au piano (géré par ChordIdentifier, fenêtre ouverte).
 */
function KeyPicker({ picker, onTonic, onMode, onSignature, onValidate, onCancel }) {
  const { t, noteName, keyName } = useI18n();
  const helpId = useId();
  const [helpOpen, setHelpOpen] = useState(false);
  useBackClose(helpOpen, () => setHelpOpen(false));
  const rootRef = useRef(null);
  const tonality = pickerKey(picker);
  const { mode, signature } = picker;

  // À l'ouverture, le focus passe sur la première tonique (navigation au clavier,
  // lecteurs d'écran) ; ChordIdentifier le rend au bouton Tonalité à la fermeture.
  useEffect(() => {
    rootRef.current?.querySelector(".key-picker__tonics button")?.focus({ preventScroll: true });
  }, []);

  // La bulle d'aide se ferme au toucher ailleurs (son bouton excepté) ou sur Échap ;
  // Échap est intercepté en capture pour ne pas fermer aussi la fenêtre de tonalité.
  useEffect(() => {
    if (!helpOpen) return;
    const onPointerDown = (e) => {
      if (e.target.closest?.(`#${CSS.escape(helpId)}, [aria-controls="${CSS.escape(helpId)}"]`)) return;
      setHelpOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setHelpOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [helpOpen, helpId]);

  return (
    <div id={KEY_PICKER_ID} ref={rootRef} className="popup key-picker" role="group" aria-label={t("key.title")}>
      <div className="key-picker__header">
        {/* Même titre que celui des paramètres */}
        <p className="settings__title">{t("key.title")}</p>
        <InfoButton open={helpOpen} onToggle={() => setHelpOpen((o) => !o)} bubbleId={helpId} />
      </div>
      {helpOpen && (
        <div id={helpId} className="key-picker__help">
          <PopupClose onClose={() => setHelpOpen(false)} />
          <HelpText text={t("key.help")} />
        </div>
      )}

      <div className="key-picker__body">
        <div className="key-picker__choose">
          {/* 12 toniques, nommées selon le mode (en mineur : Do♯, Mi♭, Fa♯, Sol♯, Si♭) */}
          <PillSwitch
            variant="notes"
            columns={6}
            className="key-picker__tonics"
            label={t("key.tonics")}
            options={ROOT_PCS.map((pc) => {
              const selected = tonality?.tonicPc === pc;
              const tonic = selected ? tonality.tonic : makeKey(defaultSignature(pc, mode), mode).tonic;
              return { value: pc, content: withAccidentals(noteName(tonic)) };
            })}
            value={tonality?.tonicPc}
            onChange={onTonic}
          />
          {/* Majeur / Mineur : interrupteur à deux positions, la pilule glisse
              sous le mot choisi */}
          <PillSwitch
            className="key-picker__modes"
            options={["major", "minor"].map((m) => ({ value: m, content: t(`key.${m}`) }))}
            value={mode}
            onChange={onMode}
          />
        </div>

        {/* Armure : ‹ › de 7♭ à 7♯, dessinée sur une portée */}
        <div className="key-picker__signature" role="group" aria-label={t("key.signature")}>
          <button
            type="button"
            className="key-picker__arrow"
            onClick={() => onSignature(-1)}
            disabled={signature <= -MAX_SIGNATURE}
            aria-label={t("key.signatureDown")}
          >
            ‹
          </button>
          <KeySignatureStaff signature={signature} label={`${t("key.signature")} ${signatureText(signature)}`} />
          <button
            type="button"
            className="key-picker__arrow"
            onClick={() => onSignature(1)}
            disabled={signature >= MAX_SIGNATURE}
            aria-label={t("key.signatureUp")}
          >
            ›
          </button>
          <span className="key-picker__count" aria-hidden="true">{withAccidentals(signatureText(signature))}</span>
        </div>
      </div>

      <p className="key-picker__play">{t("key.play")}</p>

      {/* « Annuler » toujours (sans tonalité), et une fois une tonique choisie,
          « ✓ Fa♯ majeur » de l'autre côté (valide) */}
      <div className="key-picker__actions">
        <button type="button" className="key-picker__validate key-picker__validate--cancel" onClick={onCancel}>
          {t("key.cancel")}
        </button>
        {tonality && (
          <button
            // Nouvelle clé à chaque tonalité : l'animation d'apparition repart
            key={`${tonality.signature}${tonality.mode}`}
            type="button"
            className="key-picker__validate key-picker__validate--go"
            onClick={onValidate}
            aria-label={`${t("key.validate")} : ${keyName(tonality)}`}
          >
            ✓ {withAccidentals(keyName(tonality))}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Bouton « Tonalité », sans tonalité active : un toucher ouvre la fenêtre de
 * choix (vide) ; fenêtre ouverte (contour d'accent), un toucher la referme.
 * Dès qu'une tonique est choisie, KeyChip prend sa place.
 */
function KeyButton({ on, onClick }) {
  const { t } = useI18n();
  return (
    <button
      id={KEY_BUTTON_ID}
      type="button"
      className={`key-btn${on ? " key-btn--on" : ""}`}
      aria-pressed={on}
      aria-controls={KEY_PICKER_ID}
      aria-label={on ? t("key.turnOff") : t("key.choose")}
      onClick={onClick}
    >
      {t("key.title")}
    </button>
  );
}

/**
 * Tonalité active, un seul bouton en deux parties « Do M | ✕ » (style
 * sélectionné) : « Do M » rouvre la fenêtre sur cette tonalité pour en changer
 * sans la désactiver (fenêtre ouverte, il valide le choix) ; ✕ désactive tout
 * (tonalité, historique).
 */
function KeyChip({ tonality, open, onChange, onTurnOff }) {
  const { t, keyName } = useI18n();
  return (
    <span className={`key-chip${open ? " key-chip--open" : ""}`} role="group" aria-label={t("key.title")}>
      <button
        id={KEY_CHIP_ID}
        type="button"
        className="key-chip__main"
        aria-expanded={open}
        aria-controls={KEY_PICKER_ID}
        aria-label={
          open
            ? `${t("key.validate")} : ${keyName(tonality)}`
            : t("key.change").replace("{key}", keyName(tonality))
        }
        onClick={onChange}
      >
        {withAccidentals(keyName(tonality, true))}
      </button>
      <button
        type="button"
        className="key-chip__close"
        aria-controls={KEY_PICKER_ID}
        aria-label={t("key.turnOff")}
        title={t("key.turnOff")}
        onClick={onTurnOff}
      >
        ✕
      </button>
    </span>
  );
}

/** Degré d'un accord (« V7 », « ♭VII »), en ambre s'il a des notes hors de la gamme. */
function Degree({ degree, className }) {
  const { t } = useI18n();
  return (
    <span
      className={`${className}${degree.inKey ? "" : ` ${className}--out`}`}
      title={degree.inKey ? undefined : t("key.outOfKey")}
    >
      {withAccidentals(romanText(degree))}
    </span>
  );
}

/**
 * Historique des derniers degrés (les plus récents à droite ; ceux qui ne
 * tiennent pas sont coupés à gauche) et nom de la dernière cadence reconnue.
 */
function Progression({ history, tonality, notation, cadence }) {
  const { t } = useI18n();
  return (
    <div className="progression">
      {tonality && (
        // Le plus récent en premier : la liste s'affiche de droite à gauche, et les
        // plus anciens qui ne tiennent pas passent sur une ligne masquée (jamais
        // un degré à moitié coupé)
        <ol className="progression__list" aria-label={t("history.aria")} reversed>
          {[...history].reverse().map((entry, i) => (
            <li key={history.length - i} className="progression__item">
              <Degree degree={romanNumeral(entry, tonality, notation)} className="progression__degree" />
            </li>
          ))}
        </ol>
      )}
      {/* Zone live toujours présente, vide au repos : un lecteur d'écran ne lit
          une zone live que si elle existait avant le changement */}
      <span className="progression__status" role="status">
        {tonality && cadence && (
          <span
            key={cadence.seq}
            className="cadence-badge"
            style={{ "--len": [...t(`cadence.${cadence.type}`)].length }}
          >
            {t(`cadence.${cadence.type}`)}
          </span>
        )}
      </span>
    </div>
  );
}

/**
 * Tonalité choisie (jamais gardée en mémoire : une ouverture par le bouton
 * Tonalité repart de EMPTY_KEY_PICKER, une par « Do M » de KeyChip garde la tonalité
 * active) et sa fenêtre de choix, dans sa propre zone de fenêtres ;
 * un toucher sur le clavier à l'écran ne la referme pas (on peut y jouer la
 * tonique). Fenêtre ouverte, ce qu'on joue (piano, clavier à l'écran, micro)
 * règle la tonique (seeNotes, tonicFromPlayed), d'après une lecture des notes
 * qui ne dépend pas de la tonalité déjà choisie. À la fermeture, les touches de
 * l'écran se relèvent et le focus revient à KeyChip (KEY_CHIP_ID) ou au
 * bouton Tonalité (KEY_BUTTON_ID) s'il était dans la fenêtre. « Annuler »
 * (`cancel`) remet le choix d'avant l'ouverture.
 */
function useKeyPicker({ midiArray, virtualNotes, pressedNotes, allowIncomplete, clearVirtualNotes }) {
  const [picker, setPicker] = useState(EMPTY_KEY_PICKER);
  const tonality = useMemo(() => pickerKey(picker), [picker]);
  const zone = usePopupZone("[data-popup-keep]");
  const popup = zone.popup;
  const isOpen = popup.openId === KEY_PICKER_ID;
  const close = popup.close;

  // Notes jouées, fenêtre ouverte (ajusté pendant le rendu plutôt que dans un effet)
  const [seen, setSeen] = useState(EMPTY_SEEN);
  // Fenêtre ouverte : quelque chose a été joué ou changé depuis l'ouverture
  // (l'historique des accords n'a alors plus de sens)
  const [touched, setTouched] = useState(false);
  const virtualKey = useMemo(() => notesKey(virtualNotes), [virtualNotes]);
  if (isOpen) {
    const next = seeNotes(seen, { pcs: pcsKey(midiArray), virtual: virtualKey });
    if (next.seen !== seen) {
      setSeen(next.seen);
      if (next.choose) {
        setTouched(true);
        // Lecture sans tonalité : le choix ne dépend pas de la tonique déjà choisie
        const chord = identifyChords(midiArray, DEFAULT_ACCIDENTALS, { allowIncomplete })[0] ?? null;
        setPicker((p) => tonicFromPlayed(p, midiArray, chord));
      }
    }
  }

  // Choix d'avant l'ouverture, que « Annuler » remet
  const beforeRef = useRef(EMPTY_KEY_PICKER);

  // Ouverture : vide depuis le bouton Tonalité, sur la tonalité active depuis
  // « Do M » de KeyChip (`keep`) ; les touches de l'écran sont relâchées (elles ne
  // choisiraient rien), et celles déjà enfoncées au piano ne choisissent rien non plus
  const openPicker = (keep = false) => {
    clearVirtualNotes();
    beforeRef.current = keep ? picker : EMPTY_KEY_PICKER;
    if (!keep) setPicker(EMPTY_KEY_PICKER);
    setSeen({ pcs: pcsKey([...pressedNotes]), virtual: "" });
    setTouched(false);
    popup.open(KEY_PICKER_ID);
  };

  /** Plus de tonalité, fenêtre fermée. */
  const reset = () => {
    setPicker(EMPTY_KEY_PICKER);
    close();
  };

  /** Fenêtre fermée, choix d'avant l'ouverture remis ; rend la tonalité remise. */
  const cancel = () => {
    setPicker(beforeRef.current);
    close();
    return pickerKey(beforeRef.current);
  };

  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      return;
    }
    if (!wasOpenRef.current) return;
    wasOpenRef.current = false;
    clearVirtualNotes();
    // Le focus était dans la fenêtre disparue : il est alors sur <body> ; il va à
    // KeyChip s'il y a une tonalité, sinon au bouton Tonalité
    const active = document.activeElement;
    if (!active || active === document.body) {
      (document.getElementById(KEY_CHIP_ID) ?? document.getElementById(KEY_BUTTON_ID))?.focus({ preventScroll: true });
    }
  }, [isOpen, clearVirtualNotes]);

  /** Changement fait dans la fenêtre (tonique, mode, armure). */
  const update = (change) => {
    setTouched(true);
    setPicker(change);
  };

  // `attachSlot` : à poser en `ref` sur l'élément `.popup-zone` de la fenêtre
  return { picker, update, touched: isOpen && touched, tonality, isOpen, openPicker, close, reset, cancel, popup, attachSlot: zone.slotRef };
}

/**
 * Suite des accords joués dans la tonalité : { history, cadence }.
 * - L'accord joué (`chord`, la lecture en direct, sans le maintien d'affichage)
 *   entre dans l'historique quand il reste HISTORY_MIN_MS (les accords de
 *   passage sont ignorés), seulement pendant le suivi (`tracking`), et
 *   seulement s'il a été atteint en enfonçant une touche (`played`, seeNotes) :
 *   en relâchant un accord, les touches ne se relèvent pas toutes au même
 *   instant (V relâché tierce en premier passerait par V5). Un changement de
 *   renversement seul ne relance pas le délai ; c'est le renversement au
 *   moment où il entre qui compte pour la cadence.
 * - Un accord complété (notes ajoutées sans en relâcher aucune) moins de
 *   BUILD_UP_MS après l'entrée précédente la remplace (buildsOn) : l'accord
 *   était encore en train de se poser.
 * - L'accord joué à la fermeture de la fenêtre de choix (pour choisir la
 *   tonique) n'y entre pas tant qu'il reste joué (releaseBlocked).
 * - Silence (`silent`) pendant REST_MS : demi-cadence si le dernier accord est V.
 * - Le nom d'une cadence s'efface après CADENCE_SHOW_MS.
 */
function useProgression({ tonality, tracking, pickerOpen, chord, played, silent }) {
  const [progression, setProgression] = useState(EMPTY_PROGRESSION);

  // (ajusté pendant le rendu plutôt que dans un effet)
  const [pickerWasOpen, setPickerWasOpen] = useState(false);
  const [blocked, setBlocked] = useState(null);
  if (pickerOpen !== pickerWasOpen) {
    setPickerWasOpen(pickerOpen);
    if (!pickerOpen) setBlocked(chord ? chordKey(chord) : null);
  }
  const unblocked = releaseBlocked(blocked, chord);
  if (unblocked !== blocked) setBlocked(unblocked);

  // Dernier changement des notes : une touche enfoncée (true) ou relâchée
  // (false) ; `released` : une touche relâchée depuis la dernière entrée
  const [seen, setSeen] = useState(EMPTY_SEEN);
  const [pressed, setPressed] = useState(false);
  const [released, setReleased] = useState(false);
  const next = seeNotes(seen, played);
  if (next.seen !== seen) {
    setSeen(next.seen);
    setPressed(next.choose);
    if (!next.choose && !released) setReleased(true);
  }

  const tracked = tracking && pressed && chord && chordKey(chord) !== blocked ? historyEntry(chord) : null;
  // Le délai ne repart que si l'accord ou ses notes changent, pas son renversement
  const trackedId = tracked ? `${chordKey(tracked)}|${tracked.pcs.join(",")}` : null;
  const trackedRef = useRef(tracked);
  const releasedRef = useRef(released);
  const lastEntryAt = useRef(-Infinity);
  useEffect(() => {
    trackedRef.current = tracked;
    releasedRef.current = released;
  });
  useEffect(() => {
    if (trackedId === null) return;
    const startedAt = performance.now();
    const id = setTimeout(() => {
      const entry = trackedRef.current;
      if (!entry) return;
      // Accord complété (notes ajoutées, aucune relâchée) moins de BUILD_UP_MS
      // après l'entrée précédente : il était encore en train de se poser, il la
      // remplace (G5 → G → G7 posé lentement : V7 seul). Plus tard, c'est un
      // enrichissement voulu (V → V7) : il s'ajoute.
      const buildingUp = !releasedRef.current && startedAt - lastEntryAt.current < BUILD_UP_MS;
      setProgression((p) =>
        addToProgression(p, entry, tonality, { replaceLast: buildingUp && buildsOn(p.history.at(-1), entry) })
      );
      lastEntryAt.current = performance.now();
      setReleased(false);
    }, HISTORY_MIN_MS);
    return () => clearTimeout(id);
  }, [trackedId, tonality]);

  const atRest = tracking && silent;
  useEffect(() => {
    if (!atRest) return;
    const id = setTimeout(() => setProgression((p) => restProgression(p, tonality)), REST_MS);
    return () => clearTimeout(id);
  }, [atRest, tonality]);

  const cadence = progression.cadence;
  useEffect(() => {
    if (!cadence) return;
    const id = setTimeout(
      () => setProgression((p) => (p.cadence === cadence ? { ...p, cadence: null } : p)),
      CADENCE_SHOW_MS
    );
    return () => clearTimeout(id);
  }, [cadence]);

  const clearProgression = useCallback(() => setProgression(EMPTY_PROGRESSION), []);
  return { progression, clearProgression };
}

// ─────────────────────────────────────────────
// CHORD EXPLORER (sens inverse : choisir un accord → voir ses touches)
// ─────────────────────────────────────────────

/**
 * Zone de boutons dont le choix (le bouton aria-pressed="true") est surligné
 * par un seul rectangle qui glisse de case en case, cases vides comprises, et
 * d'une grille à l'autre si la zone en contient plusieurs (types d'accords :
 * classiques et altérés). Il est placé derrière les boutons d'après la position
 * du bouton choisi, mesurée par rapport à la zone (défilement compris : il
 * défile avec les boutons), et replacé sans glisser quand la zone ou une de ses
 * grilles (`[data-selection-part]`) change de taille, ou qu'un <details> de la
 * zone s'ouvre ou se ferme. Bouton choisi caché (grille repliée) : il s'efface
 * sur place ; quand il réapparaît, il se pose directement sur le choix.
 */
function SelectionGrid({ className, selected, children, ...rest }) {
  const boxRef = useRef(null);
  const thumbRef = useRef(null);
  const shownRef = useRef(false);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const thumb = thumbRef.current;
    if (!box || !thumb) return;
    const place = (slide) => {
      const button = box.querySelector('[aria-pressed="true"]');
      // Contenu d'un <details> replié : les navigateurs récents le cachent sans
      // lui retirer sa taille, d'où checkVisibility (offsetWidth sinon)
      // Pendant le pliage ou le dépliage en accordéon, le contenu est encore
      // affiché mais rogné : caché dès le pliage, montré au bout du dépliage
      const details = button?.closest("details");
      const visible = button && (button.checkVisibility ? button.checkVisibility() : button.offsetWidth > 0)
        && (!details || (details.open
          && details.getBoundingClientRect().bottom >= button.getBoundingClientRect().bottom - 1));
      if (!visible) {
        thumb.classList.remove("selection-grid__thumb--on");
        shownRef.current = false;
        return;
      }
      const boxRect = box.getBoundingClientRect();
      const rect = button.getBoundingClientRect();
      const jump = !slide || !shownRef.current;
      if (jump) thumb.style.transition = "opacity 0.18s"; // pas de glissement
      thumb.style.setProperty("--thumb-x", `${rect.left - boxRect.left - box.clientLeft + box.scrollLeft}px`);
      thumb.style.setProperty("--thumb-y", `${rect.top - boxRect.top - box.clientTop + box.scrollTop}px`);
      thumb.style.setProperty("--thumb-w", `${rect.width}px`);
      thumb.style.setProperty("--thumb-h", `${rect.height}px`);
      thumb.classList.add("selection-grid__thumb--on");
      if (jump) {
        void thumb.offsetWidth; // applique la position avant de rendre la transition
        thumb.style.transition = "";
      }
      shownRef.current = true;
    };
    place(true);
    // Taille changée (fenêtre, police chargée, grille dépliée ou repliée) :
    // replacer sans glisser ; les premiers appels de l'observateur sont ignorés
    const parts = [box, ...box.querySelectorAll("[data-selection-part]")];
    const sizeOf = (el) => `${el.offsetWidth}x${el.offsetHeight}`;
    const sizes = new Map(parts.map((el) => [el, sizeOf(el)]));
    const observer = new ResizeObserver((entries) => {
      let changed = false;
      for (const { target } of entries) {
        const next = sizeOf(target);
        if (next !== sizes.get(target)) {
          sizes.set(target, next);
          changed = true;
        }
      }
      if (changed) place(false);
    });
    parts.forEach((el) => observer.observe(el));
    // <details> ouvert ou fermé (toggle ne remonte pas : écouté en capture)
    const onToggle = () => place(false);
    box.addEventListener("toggle", onToggle, true);
    // Fin du dépliage en accordéon (transition du ::details-content)
    const onTransitionEnd = (e) => { if (e.target.tagName === "DETAILS") place(false); };
    box.addEventListener("transitionend", onTransitionEnd);
    return () => {
      observer.disconnect();
      box.removeEventListener("toggle", onToggle, true);
      box.removeEventListener("transitionend", onTransitionEnd);
    };
  }, [selected]);

  return (
    <div ref={boxRef} className={`selection-grid ${className}`} {...rest}>
      <span ref={thumbRef} className="selection-grid__thumb" aria-hidden="true" />
      {children}
    </div>
  );
}

const ALTERED_SUFFIXES = new Set(ALTERED_ROWS.flatMap((row) => row.cells).filter((cell) => cell !== null));

// Fait défiler la zone des types juste assez pour montrer la grille des altérés
// dépliée : son bas si elle tient entière, sinon son titre en haut de la zone.
// La grille se déplie en accordéon (CSS) : la zone la suit image par image,
// le bas de la grille restant collé au bas de l'écran pendant qu'elle grandit.
const ALTERED_UNFOLD_MS = 450; // un peu plus que la transition CSS (0.3 s)

function revealAltered(details) {
  const box = details.closest(".explorer__scroll");
  if (!box) return;
  const margin = 8;
  // Position dans le contenu de la zone, indépendante du défilement
  const offset = (y) => y - box.getBoundingClientRect().top - box.clientTop + box.scrollTop;
  // Bas final : le contenu replié garde sa taille, seul son conteneur est rogné
  const last = details.lastElementChild;
  const top = offset(details.getBoundingClientRect().top) - margin;
  const bottom = offset((last ?? details).getBoundingClientRect().bottom) + margin;
  const start = box.scrollTop;
  const target = bottom - top <= box.clientHeight
    ? Math.max(start, bottom - box.clientHeight)
    : Math.max(start, top);
  if (target - start < 1) return;
  const startedAt = performance.now();
  const step = (now) => {
    // Le navigateur borne scrollTop à la hauteur déjà dépliée
    box.scrollTop = target;
    if (box.scrollTop < target - 1 && now - startedAt < ALTERED_UNFOLD_MS) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function ChordExplorer({ rootPc, template, onRootChange, onSuffixChange }) {
  const { t, rootName, chordTypeName, pcNote } = useI18n();
  const suffix = template.suffix;
  // Ouvert d'emblée seulement si l'accord choisi est un altéré (retour sur l'écran)
  const [alteredOpen, setAlteredOpen] = useState(() => ALTERED_SUFFIXES.has(suffix));
  // Sur ordinateur, la grille des altérés est toujours dépliée, à droite de l'autre
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  // Dépliage venu d'un clic sur le titre (pas de l'ouverture d'emblée)
  const alteredClickedRef = useRef(false);

  const typeButton = (tplSuffix) => (
    <button
      key={tplSuffix}
      className={`explorer-chip explorer-chip--type${tplSuffix === suffix ? " explorer-chip--active" : ""}`}
      onClick={() => onSuffixChange(tplSuffix)}
      aria-pressed={tplSuffix === suffix}
      title={chordTypeName(tplSuffix)}
      aria-label={chordTypeName(tplSuffix)}
    >
      {/* Suffixe seul : la fondamentale est déjà dans la carte et les puces du haut.
          --len (nombre de caractères) règle la taille du texte sur la largeur de la case */}
      <span className="explorer-chip__text" style={{ "--len": [...(tplSuffix || "M")].length }}>
        {tplSuffix || "M"}
      </span>
    </button>
  );

  // Grille : en-têtes de colonnes, puis une ligne par qualité (cases vides en point)
  const matrix = (columns, rows, ariaLabel) => (
    <div className="explorer-matrix" role="group" aria-label={ariaLabel} data-selection-part="">
      <div className="explorer-matrix__corner" aria-hidden="true" />
      {columns.map((col) => (
        <div key={col} className="explorer-matrix__col" aria-hidden="true">
          <span className="explorer-matrix__col-text" style={{ "--len": [...col].length }}>{col}</span>
        </div>
      ))}
      {rows.map((row) => (
        <div key={row.label} className="explorer-matrix__row" role="group" aria-label={row.label}>
          <div className="explorer-matrix__label" aria-hidden="true">
            <span className="explorer-matrix__label-text" style={{ "--len": [...row.label].length }}>{row.label}</span>
          </div>
          {row.cells.map((cell, i) =>
            cell === null
              ? <div key={`empty-${i}`} className="explorer-matrix__empty" aria-hidden="true" />
              : typeButton(cell)
          )}
        </div>
      ))}
    </div>
  );

  const columnLabel = (col) => (col === "triad" ? t("explorer.triad") : t("explorer.nth").replace("{n}", col));

  return (
    <div className="explorer">
      {/* Fondamentales hors de la zone qui défile : toujours visibles, sans titre */}
      {/* Touches noires en dièses ou en bémols selon le réglage */}
      <PillSwitch
        variant="notes"
        columns={6}
        className="explorer__roots"
        label={t("explorer.root")}
        options={ROOT_PCS.map((pc) => ({ value: pc, content: rootName(pcNote(pc)) }))}
        value={rootPc}
        onChange={onRootChange}
      />
      {/* Un seul rectangle de sélection pour les deux grilles : il glisse aussi de l'une à l'autre */}
      <SelectionGrid className="explorer__scroll" selected={suffix}>
        {/* Titres des deux grilles : seulement sur ordinateur, où elles sont côte à côte
            et où la grille des altérés n'a plus son titre à déplier */}
        <div className="explorer-main">
          <div className="explorer-grid-title" aria-hidden="true">{t("explorer.main")}</div>
          {matrix(MATRIX_COLUMNS.map(columnLabel), MATRIX_ROWS, t("explorer.main"))}
        </div>
        <details
          className="explorer-altered"
          open={isDesktop || alteredOpen}
          onToggle={(e) => {
            if (isDesktop) return;
            const details = e.currentTarget;
            setAlteredOpen(details.open);
            // Dépliée par l'utilisateur : la faire défiler en vue, sinon elle
            // apparaît sous le bord de l'écran sans qu'on s'en rende compte
            if (details.open && alteredClickedRef.current) revealAltered(details);
            alteredClickedRef.current = false;
          }}
        >
          <summary
            className="explorer-altered__summary"
            onClick={() => { alteredClickedRef.current = true; }}
          >
            {t("explorer.altered")}
          </summary>
          <div className="explorer-grid-title" aria-hidden="true">{t("explorer.altered")}</div>
          {matrix(ALTERED_COLUMNS, ALTERED_ROWS, t("explorer.altered"))}
        </details>
      </SelectionGrid>
    </div>
  );
}

// ─────────────────────────────────────────────
// TOP BAR : onglets d'écran + paramètres
// ─────────────────────────────────────────────

const MODE_TABS = [
  { mode: "midi",    labelKey: "tabs.notesToChord", Icon: KeysTabIcon },
  { mode: "explore", labelKey: "tabs.chordToNotes", Icon: ChordTabIcon },
];

function TopBar({ mode, onModeChange, onOpenSettings, settingsOpen }) {
  const { t } = useI18n();
  const activeIndex = Math.max(0, MODE_TABS.findIndex((tab) => tab.mode === mode));
  return (
    <header className="top-bar">
      <nav
        className="mode-tabs"
        role="tablist"
        aria-label={t("tabs.aria")}
        style={{ "--tab-index": activeIndex }}
      >
        {/* Sélection : glisse sous l'onglet actif */}
        <span className="mode-tabs__thumb" aria-hidden="true" />
        {MODE_TABS.map((tab) => (
          <button
            key={tab.mode}
            role="tab"
            aria-selected={mode === tab.mode}
            aria-label={t(`${tab.labelKey}.aria`)}
            className={`mode-tab${mode === tab.mode ? " mode-tab--active" : ""}`}
            onClick={() => onModeChange(tab.mode)}
          >
            <tab.Icon className="mode-tab__icon" />
            <span className="mode-tab__label">{t(tab.labelKey)}</span>
          </button>
        ))}
      </nav>
      {/* Paramètres ouverts : roue marquée comme l'onglet actif */}
      <button
        className={`settings-btn${settingsOpen ? " settings-btn--active" : ""}`}
        onClick={onOpenSettings}
        aria-label={t("settings.open")}
        aria-expanded={settingsOpen}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </button>
    </header>
  );
}

// ─────────────────────────────────────────────
// SETTINGS DIALOG
// ─────────────────────────────────────────────

const APP_VERSION = import.meta.env.VITE_APP_VERSION;
const ACCIDENTALS_STORAGE_KEY = "pianochordfinder.accidentals";
const LANGUAGE_STORAGE_KEY = "pianochordfinder.language";
const SOUND_STORAGE_KEY = "pianochordfinder.sound";
const INCOMPLETE_STORAGE_KEY = "pianochordfinder.incomplete";
const ROMAN_NOTATION_STORAGE_KEY = "pianochordfinder.romanNotation";

const ROMAN_NOTATION_OPTIONS = [
  { value: "classical", labelKey: "settings.romanClassical" },
  { value: "jazz", labelKey: "settings.romanJazz" },
];

const ACCIDENTAL_OPTIONS = [
  { value: "auto",  symbol: "♭/♯", labelKey: "settings.accidentalsAuto", wide: true },
  { value: "sharp", symbol: "♯", labelKey: "settings.sharps" },
  { value: "flat",  symbol: "♭", labelKey: "settings.flats" },
];

/** Thème affiché (« dark » ou « light ») : les composants qui dessinent avec les
 *  couleurs du thème (portée) se redessinent quand il change. */
const ThemeContext = createContext("dark");

/**
 * Pose le thème affiché (<html data-theme>) et la couleur d'accent (variables CSS
 * sur <html>), puis la couleur de la barre du navigateur. Rendu en premier dans
 * l'arbre : les effets de mise en page s'exécutent dans l'ordre de l'arbre, donc
 * le sien passe avant celui de ChordScore, qui lit ces couleurs.
 */
function Appearance({ theme, accentHue }) {
  useLayoutEffect(() => {
    applyAppearance(document.documentElement, theme, accentHue);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", META_THEME_COLORS[theme]);
  }, [theme, accentHue]);
  return null;
}

/** Teinte mémorisée valide : un entier de 0 à 359, écrit tel quel. */
const isStoredHue = (value) => typeof value === "string" && /^\d{1,3}$/.test(value) && Number(value) < 360;

// Couleur de la barre du navigateur (<meta name="theme-color">) pour chaque thème.
// Foncé : celle du manifeste PWA ; clair : --bg-surface du thème clair.
const META_THEME_COLORS = { dark: "#1a1a2e", light: "#ffffff" };

/** Lune : thème foncé. */
function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z" />
    </svg>
  );
}

/** Soleil : thème clair. */
function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  );
}

/** Écran à moitié clair, à moitié foncé : thème du système. */
function SystemThemeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M12 4h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7z" fill="currentColor" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  );
}

/** Haut-parleur barré : son coupé. */
function SpeakerOffIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H2v6h4l5 4z" />
      <path d="m23 9-6 6M17 9l6 6" />
    </svg>
  );
}

/** Haut-parleur avec ondes : son activé. */
function SpeakerOnIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 5 6 9H2v6h4l5 4z" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );
}

const SOUND_OPTIONS = [
  { value: "off", icon: <SpeakerOffIcon />, labelKey: "settings.soundOff" },
  { value: "on", icon: <SpeakerOnIcon />, labelKey: "settings.soundOn" },
];

const THEME_OPTIONS = [
  { value: "dark", icon: <MoonIcon />, labelKey: "settings.themeDark" },
  { value: "light", icon: <SunIcon />, labelKey: "settings.themeLight" },
  { value: "system", icon: <SystemThemeIcon />, labelKey: "settings.themeSystem" },
];

// Anneau des couleurs : la teinte se lit comme un angle, 0° en haut, dans le sens
// des aiguilles d'une montre (comme conic-gradient).
const HUE_RING_STEP = 10; // une couleur calculée tous les 10° pour le dégradé
const HUE_KEY_STEP = 5; // flèches du clavier
const HUE_PAGE_STEP = 30; // Page précédente / suivante

/**
 * Sélecteur de teinte en anneau (role="slider") : glisser le point, toucher
 * l'anneau, ou flèches du clavier. L'anneau montre la version vive de chaque
 * teinte (--accent-bright), celle des surfaces dans les deux thèmes.
 */
function HueRing({ hue, onChange, label }) {
  const ringRef = useRef(null);
  const draggingRef = useRef(false);

  const gradient = useMemo(() => {
    const stops = [];
    for (let h = 0; h <= 360; h += HUE_RING_STEP) stops.push(`${accentColor(h % 360, "dark")} ${h}deg`);
    return `conic-gradient(${stops.join(", ")})`;
  }, []);

  const hueAt = (event) => {
    const box = ringRef.current.getBoundingClientRect();
    const dx = event.clientX - (box.left + box.width / 2);
    const dy = event.clientY - (box.top + box.height / 2);
    return normalizeHue((Math.atan2(dx, -dy) * 180) / Math.PI);
  };

  const onPointerDown = (event) => {
    if (event.button !== 0) return;
    draggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
    onChange(hueAt(event));
  };
  const onPointerMove = (event) => {
    if (draggingRef.current) onChange(hueAt(event));
  };
  const endDrag = () => { draggingRef.current = false; };

  const onKeyDown = (event) => {
    const steps = {
      ArrowRight: HUE_KEY_STEP, ArrowUp: HUE_KEY_STEP,
      ArrowLeft: -HUE_KEY_STEP, ArrowDown: -HUE_KEY_STEP,
      PageUp: HUE_PAGE_STEP, PageDown: -HUE_PAGE_STEP,
    };
    if (event.key in steps) onChange(normalizeHue(hue + steps[event.key]));
    else if (event.key === "Home") onChange(0);
    else if (event.key === "End") onChange(359);
    else return;
    event.preventDefault();
  };

  const angle = (hue * Math.PI) / 180;
  return (
    <div
      ref={ringRef}
      className="hue-ring"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={359}
      aria-valuenow={hue}
      aria-valuetext={`${hue}°`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onKeyDown={onKeyDown}
      // Position du point : sur le milieu de l'anneau, à l'angle de la teinte
      style={{ "--hue-x": Math.sin(angle).toFixed(4), "--hue-y": (-Math.cos(angle)).toFixed(4) }}
    >
      <span className="hue-ring__track" style={{ backgroundImage: gradient }} />
      <span className="hue-ring__preview" />
      <span className="hue-ring__thumb" />
    </div>
  );
}

// Auteur et dépôt (licence MIT, voir le fichier LICENSE)
const APP_AUTHOR = "cestymour";
const APP_REPOSITORY = "https://github.com/cestymour/piano-chord-finder";
// Échantillons du son de piano (public/piano/), cités dans l'ⓘ du réglage « Son »
const PIANO_SAMPLES_URL = "https://archive.org/details/SalamanderGrandPianoV3";
// Lien de don PayPal (pied des paramètres)
const DONATE_URL = "https://www.paypal.com/donate/?hosted_button_id=R48PFXAXXDVAJ";

function HeartIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 21s-7.5-4.6-10-9.3C.4 8.4 2.3 4.5 6 4.1c2.1-.2 3.9.9 6 3.1 2.1-2.2 3.9-3.3 6-3.1 3.7.4 5.6 4.3 4 7.6C19.5 16.4 12 21 12 21z" />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

// Écran d'ordinateur : assez large, et plus haut qu'un téléphone couché.
// Doit rester identique à la media query « ORDINATEUR » de App.css.
const DESKTOP_QUERY = "(min-width: 900px) and (min-height: 561px)";
// Téléphone couché : même media query que les blocs « paysage bas » de App.css.
const SHORT_LANDSCAPE_QUERY = "(orientation: landscape) and (max-height: 560px)";

/** Vrai tant que la media query correspond (suit les changements de taille). */
function useMediaQuery(query) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
  );
}

/** Réglage mémorisé dans le navigateur (valeur par défaut si absent ou invalide).
 *  `allowedValues` : la liste des valeurs permises, ou une fonction qui valide. */
function usePersistentSetting(storageKey, allowedValues, defaultValue) {
  const [value, setValue] = useState(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      const allowed = typeof allowedValues === "function" ? allowedValues(stored) : allowedValues.includes(stored);
      return allowed ? stored : defaultValue;
    } catch {
      return defaultValue;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, value);
    } catch {
      // stockage indisponible (navigation privée…) : le choix vaut pour la session
    }
  }, [storageKey, value]);

  return [value, setValue];
}

// Drapeaux en SVG : les emoji drapeaux ne s'affichent pas sous Windows
// (le système affiche les lettres « FR », « DE »… à la place).
// Affichés en 3:2 ; le drapeau britannique (2:1) est recadré au centre.
const FLAGS = {
  fr: (
    <svg viewBox="0 0 3 2" preserveAspectRatio="xMidYMid slice">
      <rect width="1" height="2" fill="#002654" />
      <rect x="1" width="1" height="2" fill="#fff" />
      <rect x="2" width="1" height="2" fill="#ce1126" />
    </svg>
  ),
  en: (
    <svg viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice">
      <clipPath id="flag-uk-diagonals">
        <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
      </clipPath>
      <rect width="60" height="30" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#c8102e" strokeWidth="4" clipPath="url(#flag-uk-diagonals)" />
      <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
      <path d="M30,0 v30 M0,15 h60" stroke="#c8102e" strokeWidth="6" />
    </svg>
  ),
  de: (
    <svg viewBox="0 0 5 3" preserveAspectRatio="xMidYMid slice">
      <rect width="5" height="1" fill="#000" />
      <rect y="1" width="5" height="1" fill="#dd0000" />
      <rect y="2" width="5" height="1" fill="#ffce00" />
    </svg>
  ),
  // Espagne : bandes 1/4, 1/2, 1/4 ; armoiries simplifiées (colonnes, couronne,
  // écu écartelé), centrées au tiers de la largeur côté hampe
  es: (
    <svg viewBox="0 0 30 20" preserveAspectRatio="xMidYMid slice">
      <rect width="30" height="20" fill="#aa151b" />
      <rect y="5" width="30" height="10" fill="#f1bf00" />
      {/* Colonnes d'Hercule */}
      <rect x="6.3" y="7.6" width="1" height="5.2" fill="#d8d8d8" />
      <rect x="12.7" y="7.6" width="1" height="5.2" fill="#d8d8d8" />
      <rect x="6" y="7.1" width="1.6" height="0.6" fill="#aa151b" />
      <rect x="12.4" y="7.1" width="1.6" height="0.6" fill="#aa151b" />
      <rect x="6" y="12.7" width="1.6" height="0.6" fill="#8a6a00" />
      <rect x="12.4" y="12.7" width="1.6" height="0.6" fill="#8a6a00" />
      {/* Couronne */}
      <path d="M8.2,7 L8.2,5.6 L9.1,6.3 L10,5.3 L10.9,6.3 L11.8,5.6 L11.8,7 Z" fill="#c8102e" stroke="#8a6a00" strokeWidth="0.3" />
      {/* Écu : Castille, León, Aragon, Navarre */}
      <clipPath id="flag-es-shield">
        <path d="M8.2,7.4 h3.6 v3.6 a1.8,1.8 0 0 1 -3.6,0 z" />
      </clipPath>
      <g clipPath="url(#flag-es-shield)">
        <rect x="8.2" y="7.4" width="1.8" height="2.6" fill="#c8102e" />
        <rect x="10" y="7.4" width="1.8" height="2.6" fill="#f4f4f4" />
        <rect x="8.2" y="10" width="1.8" height="3" fill="#f1bf00" />
        <rect x="8.8" y="10" width="0.6" height="3" fill="#c8102e" />
        <rect x="10" y="10" width="1.8" height="3" fill="#c8102e" />
      </g>
      <path d="M8.2,7.4 h3.6 v3.6 a1.8,1.8 0 0 1 -3.6,0 z" fill="none" stroke="#8a6a00" strokeWidth="0.3" />
    </svg>
  ),
  // Portugal simplifié : sphère armillaire réduite à un anneau et à l'écu
  pt: (
    <svg viewBox="0 0 30 20" preserveAspectRatio="xMidYMid slice">
      <rect width="30" height="20" fill="#da291c" />
      <rect width="12" height="20" fill="#046a38" />
      <circle cx="12" cy="10" r="4.2" fill="none" stroke="#ffe900" strokeWidth="1" />
      <path d="M9.6,7.6 h4.8 v3.4 a2.4,2.4 0 0 1 -4.8,0 z" fill="#da291c" />
      <path d="M10.6,8.6 h2.8 v2.3 a1.4,1.4 0 0 1 -2.8,0 z" fill="#fff" />
    </svg>
  ),
  zh: (
    <svg viewBox="0 0 30 20" preserveAspectRatio="xMidYMid slice">
      <rect width="30" height="20" fill="#ee1c25" />
      <polygon points={starPoints(5, 5, 3, 5, 0)} fill="#ffff00" />
      {[[10, 2], [12, 4], [12, 7], [10, 9]].map(([x, y]) => (
        <polygon key={`${x},${y}`} points={starPoints(x, y, 1, 5, 5)} fill="#ffff00" />
      ))}
    </svg>
  ),
  ja: (
    <svg viewBox="0 0 3 2" preserveAspectRatio="xMidYMid slice">
      <rect width="3" height="2" fill="#fff" />
      <circle cx="1.5" cy="1" r="0.6" fill="#bc002d" />
    </svg>
  ),
  // Corée du Sud : taegeuk incliné et quatre trigrammes sur les diagonales
  ko: (
    <svg viewBox="0 0 36 24" preserveAspectRatio="xMidYMid slice">
      <rect width="36" height="24" fill="#fff" />
      <g transform="translate(18 12) rotate(33.69)">
        <circle r="6" fill="#0047a0" />
        <path d="M-6,0 A6,6 0 0 1 6,0 A3,3 0 0 0 0,0 A3,3 0 0 1 -6,0 Z" fill="#cd2e3a" />
      </g>
      {[
        [-56.31, [1, 1, 1]], // ☰ geon, en haut à gauche
        [56.31, [0, 1, 0]], // ☵ gam, en haut à droite
        [123.69, [0, 0, 0]], // ☷ gon, en bas à droite
        [-123.69, [1, 0, 1]], // ☲ ri, en bas à gauche
      ].map(([angle, bars]) => (
        <g key={angle} transform={`translate(18 12) rotate(${angle})`} fill="#000">
          {bars.map((solid, i) => {
            const y = -13 + i * 1.5;
            return solid
              ? <rect key={i} x="-3" y={y} width="6" height="1" />
              : (
                <g key={i}>
                  <rect x="-3" y={y} width="2.75" height="1" />
                  <rect x="0.25" y={y} width="2.75" height="1" />
                </g>
              );
          })}
        </g>
      ))}
    </svg>
  ),
};

/** Sommets d'une étoile à 5 branches de centre (cx, cy) et de rayon r, une
 *  pointe tournée vers le point (tx, ty) (vers le haut si c'est le centre). */
function starPoints(cx, cy, r, tx, ty) {
  const aim = tx === cx && ty === cy ? -Math.PI / 2 : Math.atan2(ty - cy, tx - cx);
  const inner = r * 0.382;
  const points = [];
  for (let i = 0; i < 10; i++) {
    const a = aim + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? r : inner;
    points.push(`${(cx + radius * Math.cos(a)).toFixed(3)},${(cy + radius * Math.sin(a)).toFixed(3)}`);
  }
  return points.join(" ");
}

function SettingsDialog({
  open, onClose, onLanguageChange, onAccidentalsChange, romanNotation, onRomanNotationChange,
  sound, onSoundChange, incomplete, onIncompleteChange,
  theme, onThemeChange, accentHue, onAccentHueChange,
}) {
  const { t, language, accidentals } = useI18n();
  const dialogRef = useRef(null);
  // Explications ⓘ : fenêtres flottantes en haut des paramètres, comme sur l'écran de connexion
  const { popup, slotRef } = usePopupZone();
  const closePopup = popup.close;
  // Retour : ferme les paramètres (après l'explication ouverte dedans, s'il y en a une)
  useBackClose(open, onClose);

  // <dialog> natif : fond assombri, Échap pour fermer, focus gardé dans la fenêtre
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    if (!open) closePopup(); // rouverts plus tard sans explication ouverte
  }, [open, closePopup]);

  return (
    <dialog
      ref={dialogRef}
      className="settings"
      onClose={onClose}
      // Échap avec une explication ouverte : seule l'explication se ferme
      onCancel={(e) => { if (popup.openId) e.preventDefault(); }}
      // Un clic sur le fond (hors du contenu) ferme la fenêtre
      onClick={(e) => { if (e.target === dialogRef.current) onClose(); }}
    >
      <PopupContext.Provider value={popup}>
      <div className="popup-zone" ref={slotRef} />
      <div className="settings__content">
        <div className="settings__header">
          <h2 className="settings__title">{t("settings.title")}</h2>
          <button className="settings__close" onClick={onClose} aria-label={t("settings.close")}>✕</button>
        </div>

        {/* Deux groupes : l’un sous l’autre, côte à côte sur un téléphone couché */}
        <div className="settings__group settings__group--general">
          <div className="settings__row">
            {/* Pas de libellé visible : les drapeaux suffisent (nom lu par les lecteurs d'écran) */}
            <PillSwitch
              variant="flags"
              columns={4}
              label={t("settings.language")}
              options={LANGUAGES.map((lang) => ({
                value: lang.code,
                lang: lang.code,
                label: lang.name,
                content: <span className="settings__flag" aria-hidden="true">{FLAGS[lang.code]}</span>,
              }))}
              value={language}
              onChange={onLanguageChange}
            />
          </div>

          {/* Son et thème sur une ligne, sans libellé : leurs icônes suffisent */}
          <div className="settings__row settings__row--inline">
            <span className="settings__label-group">
              {/* Son coupé / activé : haut-parleur barré ou haut-parleur qui sonne */}
              <PillSwitch
                variant="icons"
                label={t("settings.sound")}
                options={SOUND_OPTIONS.map(({ value, icon, labelKey }) => ({ value, content: icon, label: t(labelKey) }))}
                value={sound}
                onChange={onSoundChange}
              />
              {/* Crédit des échantillons de piano (licence CC-BY) */}
              <PopupInfoButton title={t("settings.sound")}>
                {t("settings.soundHint")}{" "}
                <a href={PIANO_SAMPLES_URL} target="_blank" rel="noopener noreferrer">
                  Salamander Grand Piano V3
                </a>
              </PopupInfoButton>
            </span>
            <PillSwitch
              variant="icons"
              label={t("settings.theme")}
              options={THEME_OPTIONS.map(({ value, icon, labelKey }) => ({ value, content: icon, label: t(labelKey) }))}
              value={theme}
              onChange={onThemeChange}
            />
          </div>

          <div className="settings__row settings__row--inline">
            <div className="settings__accent-side">
              <span className="settings__label" id="settings-accent">{t("settings.accent")}</span>
              {/* Retour au turquoise d'origine (couleur du logo) */}
              <button
                type="button"
                className="settings__reset"
                onClick={() => onAccentHueChange(DEFAULT_ACCENT_HUE)}
                disabled={accentHue === DEFAULT_ACCENT_HUE}
              >
                <span
                  className="settings__reset-swatch"
                  style={{ background: accentColor(DEFAULT_ACCENT_HUE, "dark") }}
                  aria-hidden="true"
                />
                {t("settings.accentReset")}
              </button>
            </div>
            <HueRing hue={accentHue} onChange={onAccentHueChange} label={t("settings.accent")} />
          </div>
        </div>

        <div className="settings__group settings__group--music">
          <div className="settings__row">
            <div className="settings__row--inline">
              <span className="settings__label-group">
                <span className="settings__label" id="settings-accidentals">{t("settings.accidentals")}</span>
                {/* ♭/♯ : noms fixes et notes simplifiées ; ♯ / ♭ : orthographe théorique */}
                <PopupInfoButton title={t("settings.accidentals")}>{t("settings.accidentalsHint")}</PopupInfoButton>
              </span>
              <PillSwitch
                variant="symbols"
                labelledBy="settings-accidentals"
                options={ACCIDENTAL_OPTIONS.map((opt) => ({
                  value: opt.value,
                  label: t(opt.labelKey),
                  content: (
                    <span className={`settings__symbol${opt.wide ? " settings__symbol--small" : ""}`} aria-hidden="true">
                      {/* Le ♭ de la police de secours est dessiné plus petit que le ♯ : agrandi */}
                      {opt.symbol.split(/(♭)/).map((part, i) =>
                        part === "♭" ? <span key={i} className="settings__flat">♭</span> : part
                      )}
                    </span>
                  ),
                }))}
                value={accidentals}
                onChange={onAccidentalsChange}
              />
            </div>
          </div>

          <div className="settings__row">
            <div className="settings__row--inline">
              <span className="settings__label-group">
                <span className="settings__label" id="settings-roman">{t("settings.romanNotation")}</span>
                <PopupInfoButton title={t("settings.romanNotation")}>{t("settings.romanNotationHint")}</PopupInfoButton>
              </span>
              <PillSwitch
                labelledBy="settings-roman"
                options={ROMAN_NOTATION_OPTIONS.map(({ value, labelKey }) => ({ value, content: t(labelKey) }))}
                value={romanNotation}
                onChange={onRomanNotationChange}
              />
            </div>
          </div>

          <div className="settings__row">
            <div className="settings__row--inline">
              <span className="settings__label-group">
                <span className="settings__label" id="settings-incomplete">{t("settings.incomplete")}</span>
                <PopupInfoButton title={t("settings.incomplete")}>{t("settings.incompleteHint")}</PopupInfoButton>
              </span>
              <Switch
                checked={incomplete === "on"}
                onChange={(on) => onIncompleteChange(on ? "on" : "off")}
                labelledBy="settings-incomplete"
              />
            </div>
          </div>
        </div>

        <footer className="settings__footer">
          <a
            className="settings__donate"
            href={DONATE_URL}
            target="_blank"
            rel="noopener noreferrer"
            title={t("settings.donateHint")}
          >
            <HeartIcon />
            {t("settings.donate")}
          </a>
          <div className="settings__about">
            <div className="settings__app">
              Piano Chord Finder <span className="settings__version">{t("settings.version")} {APP_VERSION}</span>
            </div>
            <div className="settings__credits">
              <a
                className="settings__author"
                href={APP_REPOSITORY}
                target="_blank"
                rel="noopener noreferrer"
                title={t("settings.source")}
              >
                <GitHubIcon />
                {APP_AUTHOR}
              </a>
              <span aria-hidden="true">·</span>
              <a href={`${APP_REPOSITORY}/blob/main/LICENSE`} target="_blank" rel="noopener noreferrer">
                {t("settings.license")}
              </a>
            </div>
          </div>
        </footer>
      </div>
      </PopupContext.Provider>
    </dialog>
  );
}

// ─────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────

const EMPTY_SOURCE_NOTES = { held: new Set(), sustained: new Set(), pedal: false };
const BLUETOOTH_SOURCE = "bt";
const MIC_SOURCE = "mic";

export default function ChordIdentifier() {
  // Notes des pianos physiques, par source ("bt" ou "midi:<id du port>") :
  // - held : touches enfoncées
  // - sustained : touches relâchées pendant que la pédale de sustain de ce piano est enfoncée
  //   (elles sonnent encore, donc elles comptent pour l'accord)
  // Chaque source a sa pédale, et une source coupée ne relâche que ses propres notes.
  const [pianoSources, setPianoSources] = useState(() => new Map());

  // Écran toujours allumé tant que l'appli est affichée.
  useWakeLock();

  const updateSource = useCallback((source, update) => {
    setPianoSources(prev => {
      const current = prev.get(source) ?? EMPTY_SOURCE_NOTES;
      const next = update(current);
      if (next === current) return prev;
      return new Map(prev).set(source, next);
    });
  }, []);

  // Source coupée (piano déconnecté, câble débranché) : ses touches ne recevront plus
  // de note off, on les relâche pour qu'elles ne restent pas bloquées.
  const releaseSource = useCallback((source) => {
    setPianoSources(prev => {
      if (!prev.has(source)) return prev;
      const next = new Map(prev);
      next.delete(source);
      return next;
    });
  }, []);

  // Touches cliquées sur le clavier virtuel : ensemble séparé des notes du piano,
  // pour qu'un note-off MIDI ne relâche pas une touche cliquée à l'écran.
  // La ref est la valeur à jour (modifiée en même temps que l'état, à chaque changement) :
  // deux touchers rapides, avant le rendu, partent bien chacun du résultat du précédent.
  const [virtualNotes, setVirtualNotes] = useState(() => new Set());
  const virtualNotesRef = useRef(virtualNotes);

  const clearVirtualNotes = useCallback(() => {
    stopAllPianoNotes();
    if (virtualNotesRef.current.size === 0) return; // déjà vide : pas de rendu inutile
    virtualNotesRef.current = new Set();
    setVirtualNotes(virtualNotesRef.current);
  }, []);

  // Accueil quitté (voir pianoShown plus bas)
  const [keyboardChosen, setKeyboardChosen] = useState(false);

  const handleNoteOn = useCallback((source, note) => {
    // Jouer sur le piano (USB, ou Bluetooth après un retour à l'accueil) depuis
    // l'accueil y mène directement
    if (source !== MIC_SOURCE) setKeyboardChosen(true);
    // Jouer sur le vrai piano efface les touches cliquées : pas de mélange des deux sources.
    if (virtualNotesRef.current.size > 0) clearVirtualNotes();
    updateSource(source, prev => {
      const held = new Set(prev.held).add(note);
      const sustained = new Set(prev.sustained);
      sustained.delete(note);
      return { ...prev, held, sustained };
    });
  }, [clearVirtualNotes, updateSource]);

  const handleNoteOff = useCallback((source, note) => {
    updateSource(source, prev => {
      if (!prev.held.has(note)) return prev;
      const held = new Set(prev.held);
      held.delete(note);
      const sustained = prev.pedal ? new Set(prev.sustained).add(note) : prev.sustained;
      return { ...prev, held, sustained };
    });
  }, [updateSource]);

  const handleSustain = useCallback((source, down) => {
    updateSource(source, prev => {
      if (down === prev.pedal) return prev;
      // Pédale relâchée : les notes qu'elle tenait s'arrêtent
      return down ? { ...prev, pedal: true } : { ...prev, pedal: false, sustained: new Set() };
    });
  }, [updateSource]);

  // Essais : enregistrement de simulation en cours (simRecorder.js), ou null.
  // Chaque événement MIDI et micro y est noté avec son instant.
  const simRef = useRef(null);

  const bluetoothCallbacks = useMemo(() => ({
    onNoteOn: (note, velocity) => {
      simRef.current?.log("midiOn", { note, velocity, source: BLUETOOTH_SOURCE });
      handleNoteOn(BLUETOOTH_SOURCE, note);
    },
    onNoteOff: (note) => {
      simRef.current?.log("midiOff", { note, source: BLUETOOTH_SOURCE });
      handleNoteOff(BLUETOOTH_SOURCE, note);
    },
    onSustain: (down) => {
      simRef.current?.log("pedal", { down, source: BLUETOOTH_SOURCE });
      handleSustain(BLUETOOTH_SOURCE, down);
    },
    onRelease: () => releaseSource(BLUETOOTH_SOURCE),
  }), [handleNoteOn, handleNoteOff, handleSustain, releaseSource]);

  const {
    btStatus,
    btError,
    btKnownDevice,
    requestBluetoothMIDI,
    reconnectBluetooth,
    disconnectBluetooth,
  } = useBluetoothMIDI(bluetoothCallbacks);

  const midiCallbacks = useMemo(() => ({
    onNoteOn: (source, note, velocity) => {
      simRef.current?.log("midiOn", { note, velocity, source });
      handleNoteOn(source, note);
    },
    onNoteOff: (source, note) => {
      simRef.current?.log("midiOff", { note, source });
      handleNoteOff(source, note);
    },
    onSustain: (source, down) => {
      simRef.current?.log("pedal", { down, source });
      handleSustain(source, down);
    },
    onRelease: releaseSource,
  }), [handleNoteOn, handleNoteOff, handleSustain, releaseSource]);

  const midi = useMIDI(midiCallbacks);

  // Micro : piano acoustique écouté, une source de plus (sans pédale : le micro
  // ne la voit pas, une note tient tant qu'elle sonne)
  const micCallbacks = useMemo(() => ({
    onNoteOn: (note) => {
      simRef.current?.log("micOn", { note });
      handleNoteOn(MIC_SOURCE, note);
    },
    onNoteOff: (note) => {
      simRef.current?.log("micOff", { note });
      handleNoteOff(MIC_SOURCE, note);
    },
    onRelease: () => releaseSource(MIC_SOURCE),
    // Sortie du moteur à chaque analyse (avant le suivi)
    onFrame: ({ notes, level }) => simRef.current?.log("frame", {
      level: Number.isFinite(level) ? Math.round(level * 10) / 10 : null,
      notes: notes.map(({ midi, salience }) => [midi, Math.round(salience * 1000) / 1000]),
    }),
  }), [handleNoteOn, handleNoteOff, releaseSource]);

  const mic = useMicrophone(micCallbacks);
  const micListening = mic.micStatus === "listening";

  const pianoConnected = btStatus === "connected" || midi.status === "connected";
  // Coupure Bluetooth en cours de reconnexion automatique : l'écran Piano reste affiché
  // (seule la ligne d'état change), au lieu de basculer sur l'écran de connexion.
  const pianoLinked = pianoConnected || btStatus === "reconnecting" || micListening;

  // Essais, serveur de développement seulement : simulation = micro à l'écoute et
  // piano MIDI branché. Seules les notes du micro s'affichent ; celles du piano
  // servent de référence dans les enregistrements.
  const simActive = DEV_TOOLS && micListening && pianoConnected;

  // Micro à l'écoute : seules ses notes comptent (en simulation, celles du piano
  // servent de référence ; ailleurs, micro et piano ne sont jamais actifs ensemble)
  const pressedNotes = useMemo(() => {
    const notes = new Set();
    pianoSources.forEach(({ held, sustained }, source) => {
      if (micListening && source !== MIC_SOURCE) return;
      held.forEach(n => notes.add(n));
      sustained.forEach(n => notes.add(n));
    });
    return notes;
  }, [pianoSources, micListening]);

  // Hors simulation, un piano qui se connecte (Bluetooth, câble USB) coupe le micro
  const stopMic = mic.stopMic;
  const micActive = micListening || mic.micStatus === "starting";
  useEffect(() => {
    if (MIC_EXCLUSIVE && pianoConnected && micActive) stopMic();
  }, [pianoConnected, micActive, stopMic]);

  // Enregistrement de simulation : { recording, message } pour la ligne d'état
  const [simState, setSimState] = useState({ recording: false, message: "" });
  const simAudioRef = useRef(null); // abonnement au son du micro

  const stopSimRecording = useCallback(async () => {
    const recording = simRef.current;
    if (!recording) return;
    simRef.current = null;
    simAudioRef.current?.stop();
    simAudioRef.current = null;
    const base = simFileBase(recording.startedAt, recording.engine);
    setSimState({ recording: false, message: "Enregistrement…" });
    try {
      const { wav, journal } = recording.finish();
      await saveSimFile(`${base}.wav`, wav);
      await saveSimFile(`${base}.json`, JSON.stringify({ ...journal, audioFile: `${base}.wav` }));
      setSimState({ recording: false, message: `Enregistré : ${base}` });
    } catch (error) {
      setSimState({ recording: false, message: `Échec : ${error.message}` });
    }
  }, []);

  const startSimRecording = () => {
    if (simRef.current) return;
    let recording = null;
    const audio = mic.listenAudio((block) => {
      if (block) recording?.addAudio(block);
      else void stopSimRecording(); // micro arrêté ou moteur changé : on garde ce qui est pris
    });
    if (!audio) return;
    recording = createSimRecording({ engine: mic.micEngine, sampleRate: audio.sampleRate });
    // État du piano au départ (touches déjà enfoncées, pédale)
    pianoSources.forEach(({ held, sustained, pedal }, source) => {
      if (source === MIC_SOURCE) return;
      recording.log("midiState", { source, held: [...held], sustained: [...sustained], pedal });
    });
    recording.log("micState", { notes: [...(pianoSources.get(MIC_SOURCE)?.held ?? [])] });
    simRef.current = recording;
    simAudioRef.current = audio;
    setSimState({ recording: true, message: "" });
  };


  // Écran affiché : "midi" (onglet Piano : vrai piano et/ou clavier virtuel)
  // ou "explore" (dictionnaire : choisir un accord pour voir ses touches)
  const [mode, setMode] = useState("midi");
  const exploreMode = mode === "explore";
  // Portée dans la carte de l'accord joué : pas sur un téléphone couché (pas la
  // place) ; la carte du dictionnaire, plus petite, l'affiche toujours
  const scoreHidden = useMediaQuery(SHORT_LANDSCAPE_QUERY);

  // L'accueil s'affiche toujours au lancement, même avec un câble USB déjà branché
  // (son rond s'allume, et le toucher mène à l'écran Piano). On le quitte par un choix :
  // « Jouez sur l'écran », le rond USB d'un câble détecté, ou une connexion Bluetooth ou
  // un micro qui aboutit. L'écran Piano reste ensuite, quoi qu'il arrive aux sources
  // (une coupure Bluetooth ne ramène pas à l'accueil).
  // Seul le retour du téléphone y ramène, la connexion gardée : c'est l'arrivée d'une
  // source (pas sa présence) qui mène à l'écran Piano, et ses ronds allumés y retournent.
  // (ajusté pendant le rendu plutôt que dans un effet)
  const sourceChosen = btStatus === "connected" || btStatus === "reconnecting" || micListening;
  const [sourceWasChosen, setSourceWasChosen] = useState(sourceChosen);
  if (sourceChosen !== sourceWasChosen) {
    setSourceWasChosen(sourceChosen);
    if (sourceChosen) setKeyboardChosen(true);
  }

  // L'accueil n'est pas un écran à part : c'est l'écran Piano avant le choix d'une
  // source. pianoShown suit keyboardChosen dans une transition de vue (les ronds
  // glissent dans la ligne d'état, le clavier monte, le titre s'efface ; l'inverse au
  // retour). Sur le dictionnaire, rien à animer : il suit tout de suite.
  const [pianoShown, setPianoShown] = useState(keyboardChosen);
  if (mode !== "midi" && pianoShown !== keyboardChosen) setPianoShown(keyboardChosen);
  const transitionRef = useRef(null); // état visé par la transition en cours
  useEffect(() => {
    if (pianoShown === keyboardChosen || transitionRef.current === keyboardChosen) return;
    transitionRef.current = keyboardChosen;
    withViewTransition(() => {
      transitionRef.current = null;
      setPianoShown(keyboardChosen);
    }, keyboardChosen ? "to-piano" : "to-welcome");
  }, [keyboardChosen, pianoShown]);

  const welcome = mode === "midi" && !pianoShown;
  const showKeyboard = mode === "midi" && pianoShown;

  // Apparition de l'accueil au lancement ; quitté, il ne se rejoue plus
  const welcomeIntro = useWelcomeIntro();
  const { intro: introPlaying, skip: skipIntro } = welcomeIntro;
  if (introPlaying && keyboardChosen) skipIntro();

  // Clavier masqué (dictionnaire) ou retour à l'accueil : ses touches cliquées ne
  // doivent ni rester sonores ni compter pour l'accord
  const keepVirtualNotes = showKeyboard && keyboardChosen;
  useEffect(() => {
    if (!keepVirtualNotes && virtualNotesRef.current.size > 0) clearVirtualNotes();
  }, [keepVirtualNotes, clearVirtualNotes]);

  // Une touche enfoncée joue sa note ; relâchée, elle est étouffée.
  // (Le son est déclenché hors du updater de setState, que StrictMode exécute deux fois.)
  const suppressMic = mic.suppress;
  const toggleVirtualNote = useCallback((note) => {
    // Comme avec un piano : toucher l'écran éteint les notes entendues par le micro
    // (elles ne reviennent qu'avec un nouvel accord joué)
    suppressMic();
    const next = new Set(virtualNotesRef.current);
    if (next.has(note)) {
      next.delete(note);
      stopPianoNote(note);
    } else {
      next.add(note);
      playPianoNote(note);
    }
    virtualNotesRef.current = next;
    setVirtualNotes(next);
  }, [suppressMic]);

  // Ronds de la ligne d'état (chacun allume ou éteint sa source)
  const sourceActions = {
    btError,
    onConnect: requestBluetoothMIDI,
    onReconnect: reconnectBluetooth,
    onDisconnect: disconnectBluetooth,
    onShowWelcome: () => setKeyboardChosen(false),
  };

  // Paramètres (mémorisés pour les ouvertures suivantes)
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [language, setLanguage] = usePersistentSetting(LANGUAGE_STORAGE_KEY, LANGUAGE_CODES, DEFAULT_LANGUAGE);
  const [accidentals, setAccidentals] = usePersistentSetting(ACCIDENTALS_STORAGE_KEY, ACCIDENTALS, DEFAULT_ACCIDENTALS);
  const [sound, setSound] = usePersistentSetting(SOUND_STORAGE_KEY, ["on", "off"], "on");
  const [incomplete, setIncomplete] = usePersistentSetting(INCOMPLETE_STORAGE_KEY, ["on", "off"], "on");
  const [romanNotation, setRomanNotation] = usePersistentSetting(
    ROMAN_NOTATION_STORAGE_KEY, ROMAN_NOTATIONS, DEFAULT_ROMAN_NOTATION
  );
  const [theme, setTheme] = usePersistentSetting(THEME_STORAGE_KEY, THEMES, DEFAULT_THEME);
  const [storedHue, setStoredHue] = usePersistentSetting(ACCENT_STORAGE_KEY, isStoredHue, String(DEFAULT_ACCENT_HUE));
  const accentHue = normalizeHue(storedHue);
  const setAccentHue = useCallback((hue) => setStoredHue(String(normalizeHue(hue))), [setStoredHue]);
  // Thème « système » : suit le réglage clair/foncé de l'appareil, même en cours de route
  const systemPrefersLight = useMediaQuery("(prefers-color-scheme: light)");
  const resolvedTheme = resolveTheme(theme, systemPrefersLight);

  // Pendant l'écoute du micro, l'appli se tait sur l'écran Piano : son propre son
  // serait capté et pris pour des notes jouées.
  const micMutes = micListening && mode === "midi";
  useEffect(() => {
    setPianoSoundEnabled(sound === "on" && !micMutes);
  }, [sound, micMutes]);

  // Explorateur d'accords
  const [exploreRoot, setExploreRoot] = useState(0); // Do
  const [exploreSuffix, setExploreSuffix] = useState(""); // majeur
  const [exploreInversion, setExploreInversion] = useState(0);

  const exploreTemplate = CHORD_TEMPLATES.find(t => t.suffix === exploreSuffix);
  // Calculé seulement sur l'écran Dictionnaire, et pas à chaque note jouée sur le piano.
  const explore = useMemo(() => {
    if (!exploreMode) return null;
    const voicing = buildChordVoicing(exploreRoot, exploreTemplate, exploreInversion);
    const notes = voicing.map(n => n.midi);
    return {
      chord: describeVoicing(exploreRoot, exploreTemplate, voicing, accidentals),
      notes,
      active: new Set(notes),
    };
  }, [exploreMode, exploreRoot, exploreTemplate, exploreInversion, accidentals]);

  // Chaque choix dans le dictionnaire fait entendre l'accord en arpège. Retoucher le même
  // accord, plusieurs fois de suite, alterne : plaqué (2e, 4e… fois), puis arpégé de nouveau.
  const exploreRepeatRef = useRef({ key: null, count: 0 });
  const playExploreChord = (rootPc, template, inversion) => {
    const key = `${rootPc}|${template.suffix}|${inversion}`;
    const repeat = exploreRepeatRef.current;
    repeat.count = repeat.key === key ? repeat.count + 1 : 1;
    repeat.key = key;
    const notes = buildChordVoicing(rootPc, template, inversion).map(n => n.midi);
    if (repeat.count % 2 === 0) playPianoChord(notes);
    else playPianoArpeggio(notes);
  };

  const changeExploreRoot = (pc) => {
    setExploreRoot(pc);
    setExploreInversion(0);
    playExploreChord(pc, exploreTemplate, 0);
  };

  const changeExploreSuffix = (suffix) => {
    setExploreSuffix(suffix);
    setExploreInversion(0);
    playExploreChord(exploreRoot, CHORD_TEMPLATES.find(t => t.suffix === suffix), 0);
  };

  const nextInversion = () => {
    const inversion = (exploreInversion + 1) % inversionCount(exploreTemplate);
    setExploreInversion(inversion);
    playExploreChord(exploreRoot, exploreTemplate, inversion);
  };

  // Accord calculé sur les touches du piano et celles cliquées à l'écran
  const playedNotes = useMemo(
    () => new Set([...pressedNotes, ...virtualNotes]),
    [pressedNotes, virtualNotes]
  );
  const midiArray = useMemo(
    () => (exploreMode ? [] : [...playedNotes]),
    [exploreMode, playedNotes]
  );
  const allowIncomplete = incomplete === "on";

  // Tonalité (jamais gardée en mémoire) et sa fenêtre de choix, où ce qu'on joue
  // règle la tonique
  // (déstructuré : les règles de React refusent `objet.propriété` comme `ref` ou prop)
  const {
    tonality, isOpen: keyPickerOpen, picker: keyPicker, update: updateKeyPicker, popup: keyPopup,
    attachSlot: keySlotRef, openPicker: openKeyPicker, close: closeKeyPicker, reset: resetKeyPicker,
    cancel: cancelKeyPicker, touched: keyPickerTouched,
  } = useKeyPicker({ midiArray, virtualNotes, pressedNotes, allowIncomplete, clearVirtualNotes });

  const changeMode = (target) => {
    if (target === mode) return; // onglet déjà actif : garder les touches cliquées
    setMode(target);
    clearVirtualNotes();
    closeKeyPicker();
  };

  // Bouton retour du téléphone : écran précédent (onglet d'avant, puis l'accueil, où
  // un dernier retour quitte l'appli). Les sources restent connectées.
  const view = exploreMode ? "explore" : keyboardChosen ? "piano" : "home";
  useViewHistory(view, (target) => {
    if (target === "explore") {
      changeMode("explore");
      return;
    }
    changeMode("midi");
    setKeyboardChosen(target === "piano");
  });

  // Le dictionnaire ignore la tonalité (on n'y choisit pas de tonalité) : ni degré,
  // ni orthographe d'après l'armure
  const spellingKey = exploreMode ? null : tonality;
  const i18n = useMemo(() => createI18n(language, accidentals, spellingKey), [language, accidentals, spellingKey]);
  const { t, inversionLabel } = i18n;

  // Langue du document (lecteurs d'écran, césure, traduction automatique du navigateur)
  useEffect(() => {
    document.documentElement.lang = i18n.language;
  }, [i18n.language]);

  // Tonalité active : les lectures de la gamme passent en premier
  const chords = useMemo(
    () => rankForKey(identifyChords(midiArray, accidentals, { allowIncomplete, key: tonality }), tonality),
    [midiArray, accidentals, allowIncomplete, tonality]
  );

  const primaryChord = chords[0] ?? null;

  // Cartes d'accord et annonce masquées dans le dictionnaire et pendant le choix de
  // la tonalité (la reconnaissance tourne encore : elle donne la tonique et le mode)
  const chordsHidden = exploreMode || keyPickerOpen;

  /** Degré d'un accord dans la tonalité active (null sans tonalité). */
  const degreeOf = (chord) => (tonality && chord ? romanNumeral(chord, tonality, romanNotation) : null);

  // Pas d'accord reconnu : un point par touche enfoncée à la place du nom
  const pendingChordPlaceHolder = useMemo(
    () =>
      midiArray.length > 0 && !primaryChord
        ? {
            placeholder: ".".repeat(midiArray.length),
            suffix: "",
            isInversion: false,
            noteIntervalPairs: buildPendingNotePairs(midiArray, accidentals, tonality),
          }
        : null,
    [midiArray, primaryChord, accidentals, tonality]
  );

  // Affichage : seul le passage d'un accord reconnu à « pas d'accord » (notes
  // sans accord, ou plus aucune touche) est retardé : l'accord reste un instant,
  // le temps que les doigts se posent ou se lèvent tous. Tout le reste
  // (accord → accord, pas d'accord → accord ou → pas d'accord) est immédiat.
  const live = useMemo(
    () => ({ notes: midiArray, chords, placeholder: pendingChordPlaceHolder }),
    [midiArray, chords, pendingChordPlaceHolder]
  );
  const [held, setHeld] = useState(live);
  const showLive = chords.length > 0 || held.chords.length === 0;
  if (showLive && held !== live) setHeld(live);
  useEffect(() => {
    if (showLive) return;
    const id = setTimeout(() => setHeld(live), DISPLAY_HOLD_MS);
    return () => clearTimeout(id);
  }, [live, showLive]);
  const shown = showLive ? live : held;
  const shownChord = shown.chords[0] ?? null;
  const shownAlternatives = shown.chords.slice(1);

  // Suite des accords joués dans la tonalité (écran Piano, fenêtre de choix
  // fermée) : historique des degrés et dernière cadence
  const { progression, clearProgression } = useProgression({
    tonality,
    tracking: Boolean(tonality) && !keyPickerOpen && mode === "midi",
    pickerOpen: keyPickerOpen,
    chord: primaryChord,
    played: { pcs: pcsKey(midiArray), virtual: notesKey(virtualNotes) },
    silent: shown.notes.length === 0,
  });

  // Fenêtre de choix ouverte : l'historique reste affiché tant qu'on n'y touche
  // à rien, mais une touche jouée ou un changement (tonique, mode, armure) l'efface,
  // car il ne correspond plus à la tonalité (ajusté pendant le rendu)
  if (keyPickerTouched && progression !== EMPTY_PROGRESSION) clearProgression();

  // Sans tonalité : degrés et historique effacés, fenêtre fermée
  const turnKeyOff = () => {
    resetKeyPicker();
    clearProgression();
  };

  // Bouton Tonalité (sans tonalité active) : fenêtre ouverte, il la referme
  // sans tonalité ; sinon il l'ouvre, vide
  const onKeyButton = () => {
    if (keyPickerOpen) turnKeyOff();
    else openKeyPicker();
  };

  // « Do M » de KeyChip : fenêtre ouverte, il valide ; sinon il la rouvre sur la tonalité active
  const onKeyChip = () => {
    if (keyPickerOpen) closeKeyPicker();
    else openKeyPicker(true);
  };

  // « Annuler » remet la tonalité d'avant l'ouverture ; sans elle, l'historique part aussi
  const cancelKey = () => {
    if (!cancelKeyPicker()) clearProgression();
  };

  // « Effacer » vide d'un coup les touches du clavier à l'écran et l'historique
  // des accords (la cadence affichée part avec lui).
  const clearAll = () => {
    clearVirtualNotes();
    clearProgression();
  };

  // Noms des touches enfoncées du clavier virtuel, orthographiés selon l'accord affiché
  const virtualNoteLabels = useMemo(
    () => new Map(
      (primaryChord ?? pendingChordPlaceHolder)?.noteIntervalPairs.map((p) => [p.pc, p.note]) ?? []
    ),
    [primaryChord, pendingChordPlaceHolder]
  );

  const exploreNoteLabels = useMemo(
    () => new Map(explore?.chord.noteIntervalPairs.map((p) => [p.pc, p.note]) ?? []),
    [explore]
  );

  // ── Render ────────────────────────────────
  return (
    <I18nContext.Provider value={i18n}>
      <ThemeContext.Provider value={resolvedTheme}>
      {/* En premier : son effet pose le thème avant ceux des composants qui le lisent */}
      <Appearance theme={resolvedTheme} accentHue={accentHue} />
      <div
        className={`app${showKeyboard || exploreMode ? " app--keyboard" : ""}${welcome ? " app--welcome" : ""}${introPlaying ? " app--intro" : ""}${welcome && welcomeIntro.splash ? " app--splash" : ""}${welcomeIntro.waiting ? " app--intro-waiting" : ""}`}
        // Un toucher pendant l'apparition montre tout de suite l'écran entier (pour qui
        // connaît déjà l'appli), sans empêcher ce toucher d'agir.
        onPointerDownCapture={introPlaying ? skipIntro : undefined}
      >

        {/* En-tête : onglets puis ligne d'état ; en paysage peu haut, sur une seule ligne */}
        <div className="app-header">
          <TopBar
            mode={mode}
            onModeChange={changeMode}
            onOpenSettings={() => setSettingsOpen(true)}
            settingsOpen={settingsOpen}
          />

          {/* ── Ligne d'état (écran Piano, pas sur l'accueil : ses ronds y sont en grand) ── */}
          {showKeyboard && (
            <ConnectionStatus
              btStatus={btStatus}
              btKnownDevice={btKnownDevice}
              midi={midi}
              mic={mic}
              sources={sourceActions}
              sim={simActive || simState.recording || simState.message ? {
                active: simActive,
                ...simState,
                onStart: startSimRecording,
                onStop: stopSimRecording,
              } : undefined}
            />
          )}
        </div>

        {/* Choix de la tonalité : fenêtre flottante juste sous l'en-tête, au-dessus du clavier */}
        {showKeyboard && (
          <div className="popup-anchor">
            <div className="popup-zone popup-zone--key" ref={keySlotRef} />
          </div>
        )}
        {showKeyboard && keyPickerOpen && keyPopup.render(
          <KeyPicker
            picker={keyPicker}
            onTonic={(pc) => updateKeyPicker((p) => tapTonic(p, pc))}
            onMode={(m) => updateKeyPicker((p) => setKeyMode(p, m))}
            onSignature={(delta) => updateKeyPicker((p) => stepSignature(p, delta))}
            onValidate={closeKeyPicker}
            onCancel={cancelKey}
          />
        )}

        {/* Lecteurs d'écran : annonce de l'accord joué (zone toujours présente) */}
        <ChordAnnouncer
          chord={chordsHidden ? null : primaryChord}
          degree={chordsHidden ? null : degreeOf(primaryChord)}
          unknown={!chordsHidden && midiArray.length > 0}
        />

        {/* ── Main display area ── */}
        <div className={`display-area${exploreMode ? " display-area--explore" : ""}`}>

          {welcome && (
            <Welcome
              btProps={{
                btStatus,
                btError,
                knownDevice: btKnownDevice,
                onConnect: requestBluetoothMIDI,
                onReconnect: reconnectBluetooth,
              }}
              midi={midi}
              mic={mic}
              onStartMic={() => {
                // Comme le rond Micro de la ligne d'état : le micro coupe le Bluetooth
                if (MIC_EXCLUSIVE && BT_BUSY.includes(btStatus)) disconnectBluetooth();
                void mic.startMic(MIC_DEFAULT_ENGINE);
              }}
              onUseKeyboard={() => setKeyboardChosen(true)}
              intro={welcomeIntro}
            />
          )}

          {exploreMode ? (
            <>
              {/* Carte compacte : les sélecteurs doivent tenir sous elle sur mobile */}
              <ChordCard
                chord={explore.chord}
                size="secondary"
                className="chord-card--explore"
                scoreNotes={explore.notes}
              />
              <ChordExplorer
                rootPc={exploreRoot}
                template={exploreTemplate}
                onRootChange={changeExploreRoot}
                onSuffixChange={changeExploreSuffix}
              />
            </>
          ) : keyPickerOpen || welcome ? null : shown.notes.length === 0 ? (
            (
              <div className="idle-state">
                <IdleHandIcon />
                <span className="idle-text">
                  {pianoLinked ? t("idle.play") : t("idle.touch")}
                </span>
              </div>
            )
          ) : (
            <>
              {shownChord ? (
                <ChordCard
                  chord={shownChord}
                  size="primary"
                  scoreNotes={scoreHidden ? null : shown.notes}
                  degree={degreeOf(shownChord)}
                />
              ) : (
                shown.placeholder && (
                  <ChordCard
                    chord={shown.placeholder}
                    size="primary"
                    isPending
                    scoreNotes={scoreHidden ? null : shown.notes}
                  />
                )
              )}
              {shownChord && shownAlternatives.length > 0 && (
                <div className="secondary-chords">
                  <div className="secondary-label">{t("chord.alternatives")}</div>
                  <div className="secondary-list">
                    {shownAlternatives.map((c, i) => (
                      <ChordCard key={i} chord={c} size="secondary" degree={degreeOf(c)} />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {showKeyboard && (
          <VirtualKeyboard
            className="virtual-kb--piano"
            activeNotes={playedNotes}
            onKeyClick={toggleVirtualNote}
            scrollToNotes={[...pressedNotes]}
            noteLabels={virtualNoteLabels}
            scaleKey={tonality}
            toolbar={
              <>
                {/* Sans tonalité, le bouton « Tonalité » ; avec, « Do M | ✕ » */}
                {tonality ? (
                  <KeyChip tonality={tonality} open={keyPickerOpen} onChange={onKeyChip} onTurnOff={turnKeyOff} />
                ) : (
                  <KeyButton on={keyPickerOpen} onClick={onKeyButton} />
                )}
                <Progression
                  history={progression.history}
                  tonality={tonality}
                  notation={romanNotation}
                  cadence={progression.cadence}
                />
                <button
                  className="virtual-kb__clear"
                  onClick={clearAll}
                  disabled={virtualNotes.size === 0 && progression.history.length === 0}
                  aria-label={t("keyboard.clear")}
                  title={t("keyboard.clear")}
                >
                  <ClearIcon />
                  <span className="virtual-kb__clear-label">{t("keyboard.clear")}</span>
                </button>
              </>
            }
          />
        )}

        {exploreMode && (
          <VirtualKeyboard
            activeNotes={explore.active}
            scrollToNotes={explore.notes}
            noteLabels={exploreNoteLabels}
            toolbar={
              <>
                <span className="virtual-kb__hint">{inversionLabel(exploreInversion)}</span>
                <button className="virtual-kb__action" onClick={nextInversion}>
                  {t("keyboard.invert")}
                </button>
              </>
            }
          />
        )}


        <SettingsDialog
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          onLanguageChange={setLanguage}
          onAccidentalsChange={setAccidentals}
          romanNotation={romanNotation}
          onRomanNotationChange={setRomanNotation}
          sound={sound}
          onSoundChange={setSound}
          incomplete={incomplete}
          onIncompleteChange={setIncomplete}
          theme={theme}
          onThemeChange={setTheme}
          accentHue={accentHue}
          onAccentHueChange={setAccentHue}
        />

      </div>
      </ThemeContext.Provider>
    </I18nContext.Provider>
  );
}

// ─────────────────────────────────────────────
// ANNONCE POUR LES LECTEURS D'ÉCRAN
// ─────────────────────────────────────────────

// Durée pendant laquelle l'accord affiché reste quand les touches ne forment
// plus d'accord (voir `shown` dans ChordIdentifier).
const DISPLAY_HOLD_MS = 250;

// Délai avant d'annoncer : quand on pose les doigts un à un, seul l'accord final est lu.
const ANNOUNCE_DELAY_MS = 400;

// Historique des degrés : durée d'affichage minimale d'un accord pour y entrer
// (les accords de passage sont ignorés), silence qui marque une demi-cadence,
// délai sous lequel un accord complété remplace le précédent (voir useProgression),
// et durée d'affichage du nom d'une cadence.
const HISTORY_MIN_MS = 300;
const BUILD_UP_MS = 600;
const REST_MS = 400;
const CADENCE_SHOW_MS = 4000;

/**
 * Zone `role="status"` invisible qui annonce l'accord principal (ou « accord non
 * reconnu ») quand il change. Elle reste dans la page, vide au repos : un lecteur
 * d'écran ne lit une zone live que si elle existait avant le changement.
 */
function ChordAnnouncer({ chord, degree, unknown }) {
  const { t, rootName, chordTypeName } = useI18n();
  // Avec une tonalité : le degré (« V7 »), et « hors gamme » s'il y a lieu
  const degreeText = degree ? `, ${romanText(degree)}${degree.inKey ? "" : `, ${t("key.outOfKey")}`}` : "";
  const text = chord
    ? `${rootName(chord.root)}${chord.suffix}${chord.isInversion ? `/${rootName(chord.bass)}` : ""}, ${chordTypeName(chord.suffix)}${degreeText}`
    : unknown
      ? t("chord.unknown")
      : "";
  const [spoken, setSpoken] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setSpoken(text), ANNOUNCE_DELAY_MS);
    return () => clearTimeout(id);
  }, [text]);
  return (
    <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {spoken}
    </div>
  );
}

// ─────────────────────────────────────────────
// CHORD CARD SUB-COMPONENT
// ─────────────────────────────────────────────

/** Isole les altérations dans un <span class="chord-acc"> (voir App.css). */
function withAccidentals(text) {
  return text.split(/([♯♭𝄪𝄫])/u).map((part, i) =>
    i % 2 ? <span key={i} className="chord-acc">{part}</span> : part,
  );
}

/**
 * Carte d'un accord. `degree` (tonalité active) : son degré en chiffres romains,
 * sur la ligne du type d'accord, aligné à droite (encadré sur la carte
 * principale).
 */
function ChordCard({ chord, size, isPending = false, className = "", scoreNotes = null, degree = null }) {
  const { t, noteName, rootName, chordTypeName } = useI18n();
  // Split chord name into root + suffix + inversion for styled rendering.
  // Fondamentale et basse nommées selon la langue (H/B en allemand).
  const rootPart = isPending ? chord.placeholder : rootName(chord.root);
  const suffixPart = chord.suffix;
  const inversionPart = chord.isInversion ? `/${rootName(chord.bass)}` : "";

  return (
    <div
      className={`chord-card chord-card--${size}${isPending ? " chord-card--pending" : ""}${className ? ` ${className}` : ""}`}
    >

      {/* Chord name — very large, et à sa droite l'accord sur une portée */}
      <div className="chord-card__head">
        <div className="chord-name">
          <span className="chord-root">{withAccidentals(rootPart)}</span>
          {suffixPart && <span className="chord-suffix">{withAccidentals(suffixPart)}</span>}
          {inversionPart && <span className="chord-inversion">{withAccidentals(inversionPart)}</span>}
        </div>
        {scoreNotes && <ChordScore midiNotes={scoreNotes} chord={chord} />}
      </div>

      {/* Note / Interval table — 2 rows × N columns */}
      <div
        className="chord-table"
        style={{ gridTemplateColumns: `repeat(${chord.noteIntervalPairs.length}, 1fr)` }}
      >
        {/* Placement explicite (colonne i, ligne 1 ou 2) : les parenthèses d'une
            note non jouée se superposent à sa colonne sur les deux lignes. */}
        {chord.noteIntervalPairs.map((pair, i) => (
          <span
            key={`n${i}`}
            className={`chord-table__note${pair.missing ? " chord-table__note--missing" : ""}`}
            style={{ gridColumn: i + 1, gridRow: 1 }}
          >
            {withAccidentals(noteName(pair.note))}
          </span>
        ))}
        {chord.noteIntervalPairs.map((pair, i) => (
          <span
            key={`i${i}`}
            className={`chord-table__interval${pair.missing ? " chord-table__interval--missing" : ""}`}
            style={{ gridColumn: i + 1, gridRow: 2 }}
          >
            {withAccidentals(pair.interval)}
          </span>
        ))}
        {/* Note facultative non jouée : entre deux grandes parenthèses */}
        {chord.noteIntervalPairs.map((pair, i) => pair.missing && (
          <span
            key={`p${i}`}
            className="chord-table__brackets"
            style={{ gridColumn: i + 1, gridRow: "1 / 3" }}
            aria-hidden="true"
          >
            <span>(</span><span>)</span>
          </span>
        ))}
      </div>

      {/* Human-readable label */}
      {/* Libellé du type, et à droite le degré (loin du nom : « F VI » se lisait « F6 ») */}
      <div className="chord-type">
        <span className="chord-type__name">{isPending ? t("chord.unknown") : chordTypeName(chord.suffix)}</span>
        {degree && !isPending && (
          <Degree degree={degree} className={size === "primary" ? "chord-degree" : "chord-type__degree"} />
        )}
      </div>
    </div>
  );
}

/**
 * L'accord sur une portée (clé de sol, de fa, ou les deux) : une tête noire
 * sans hampe par touche jouée, les notes facultatives non jouées entre
 * parenthèses. VexFlow se charge à la première portée affichée ; d'ici là,
 * la zone reste vide.
 */
function ChordScore({ midiNotes, chord }) {
  const ref = useRef(null);
  const theme = useContext(ThemeContext); // couleurs relues à chaque changement de thème
  const vexFlow = useVexFlow();

  const staves = useMemo(
    () => chooseStaves(buildScoreNotes(midiNotes, chord.noteIntervalPairs)),
    [midiNotes, chord]
  );

  useLayoutEffect(() => {
    const element = ref.current;
    if (!vexFlow || !element) return;
    // Couleurs du thème (variables CSS de .chord-score)
    const style = getComputedStyle(element);
    const color = (name) => style.getPropertyValue(name).trim();
    const size = drawChordScore(vexFlow, element, staves, {
      line: color("--score-line"),
      note: color("--score-note"),
      dim: color("--score-dim"),
    });
    // Taille en interlignes : l'interligne reste le même d'un accord à l'autre
    element.style.setProperty("--score-w", size.width);
    element.style.setProperty("--score-h", size.height);
  }, [vexFlow, staves, theme]);

  return <div className="chord-score" ref={ref} aria-hidden="true" />;
}
